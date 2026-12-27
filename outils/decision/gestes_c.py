"""Les quatre gestes (conduite, passe, passe sous pression, finition) continuent d'apprendre dans les situations du jeu, avec le jeu en C (jeu_gestes dans jeu.c). 26 décembre 2026. Utilisé par match_c.py (GESTES=nombre de parties par tour).
À chaque image, le geste tire ses cinq touches autour de sa préférence ; récompenses : voir jeu.c. PPO par geste ; les réseaux gardent la forme de ceux du labo (tailles, theta)."""
import ctypes as ct, json, numpy as np, torch, torch.nn as nn
from jeu_c import NOMSG
class Reseau(nn.Module):
    def __init__(s, tailles, theta=None, ls=-1.2):
        super().__init__(); s.tailles = list(tailles); s.c = nn.ModuleList([nn.Linear(a, b) for a, b in zip(tailles, tailles[1:])]); s.ls = nn.Parameter(torch.full((tailles[-1],), float(ls)))
        if theta is not None:
            th = torch.tensor(np.asarray(theta, np.float64)); i = 0
            with torch.no_grad():
                for c in s.c: n, k = c.weight.shape; m = th[i:i + n * (k + 1)].view(n, k + 1); c.weight.copy_(m[:, :k]); c.bias.copy_(m[:, k]); i += n * (k + 1)
            assert i == len(th)
    def forward(s, x):
        for c in s.c[:-1]: x = torch.tanh(c(x))
        return s.c[-1](x)
    def theta(s): return np.concatenate([torch.cat([c.weight, c.bias[:, None]], 1).detach().double().numpy().ravel() for c in s.c])
class Gestes:
    def __init__(s, J, lr=1e-4, kl=0.01, gam=0.99, lam=0.95, epoques=4, lot=8192, chauffe=5, sigma=-1.2):
        s.J, s.kl, s.gam, s.lam, s.EP, s.LOT, s.chauffe, s.tour = J, kl, gam, lam, epoques, lot, chauffe, 0; s.noms = [k for k in NOMSG if k in J.gestes]; s.P = [Reseau(J.gestes[k]['tailles'], J.gestes[k]['theta'], sigma) for k in s.noms]; s.V = [Reseau([p.tailles[0], 128, 128, 1]) for p in s.P]; s.op = [torch.optim.Adam(p.parameters(), lr, eps=1e-5) for p in s.P]; s.ov = [torch.optim.Adam(v.parameters(), 5e-4) for v in s.V]
    def sigmas(s): return [p.ls.detach().clamp(-2.5, 0).exp().tolist() for p in s.P]
    def enC(s):
        for q, p in enumerate(s.P): s.J.geste(q, p.tailles, p.theta())
    def sauve(s, f): json.dump({k: {'tailles': p.tailles, 'theta': [round(float(x), 6) for x in p.theta()], 'sigma': [round(x, 3) for x in p.ls.detach().tolist()]} for k, p in zip(s.noms, s.P)}, open(f, 'w'))
    def charge(s, f):
        W = json.load(open(f))
        for q, k in enumerate(s.noms):
            if k not in W: continue
            s.P[q] = Reseau(W[k]['tailles'], W[k]['theta']); s.op[q] = torch.optim.Adam(s.P[q].parameters(), s.op[q].param_groups[0]['lr'], eps=1e-5); s.V[q] = Reseau([W[k]['tailles'][0], 128, 128, 1]); s.ov[q] = torch.optim.Adam(s.V[q].parameters(), 5e-4)
        s.enC()
    def apprend(s, L):
        """L : lignes de jeu_gestes, dans l'ordre ; chaque essai se termine par une ligne marquée"""
        s.tour += 1; n = len(L); T = torch.from_numpy(L); q_ = T[:, 0].long(); v = torch.zeros(n); lp = lambda p, x, a: (-0.5 * ((a - p(x)) / p.ls.clamp(-2.5, 0).exp()) ** 2 - p.ls.clamp(-2.5, 0)).sum(1); I = [(q_ == q).nonzero()[:, 0] for q in range(len(s.P))]; X = [T[i, 2:2 + p.tailles[0]] for i, p in zip(I, s.P)]; A = [T[i, 34:39] for i in I]
        with torch.no_grad(): L0 = [lp(p, x, a) if len(x) else torch.zeros(0) for p, x, a in zip(s.P, X, A)]; [v.__setitem__(i, w(x)[:, 0]) for i, w, x in zip(I, s.V, X) if len(i)]
        r, z, t = (L[:, k].copy() for k in (39, 40, 42)); adv = np.empty(n, np.float32); p_ = lambda x: ct.c_void_p(x.ctypes.data); s.J.L.jeu_gae2(p_(v.numpy()), p_(r), p_(z), p_(t), ct.c_int64(n), ct.c_float(s.gam ** 15), ct.c_float(s.lam), p_(adv)); adv = torch.from_numpy(adv); ret = adv + v
        for q in range(len(s.P)):
            i, x, a, l0, p, w = I[q], X[q], A[q], L0[q], s.P[q], s.V[q]; m = len(i)
            if m < 2000: continue
            ad = adv[i]; ad = (ad - ad.mean()) / (ad.std() + 1e-6); re = ret[i]; stop = s.tour <= s.chauffe; ch = stop
            for ep in range(s.EP):
                for j in torch.randperm(m).split(s.LOT):
                    lv = ((w(x[j])[:, 0] - re[j]) ** 2).mean(); s.ov[q].zero_grad(); lv.backward(); s.ov[q].step()
                    if stop: continue
                    d = lp(p, x[j], a[j]) - l0[j]; ra = d.exp(); pe = -torch.min(ra * ad[j], ra.clamp(0.8, 1.2) * ad[j]).mean(); s.op[q].zero_grad(); pe.backward(); nn.utils.clip_grad_norm_(p.parameters(), 0.5); s.op[q].step()
                    if float((ra - 1 - d).mean().detach()) > 1.5 * s.kl: stop = True
                if stop and not ch: break
        s.enC()
def phrase_gestes(b): f = lambda q: f"{100 * b['reussis'][q] / max(1, b['reussis'][q] + b['rates'][q]):.0f} %"; return f"conduite perdue {100 * b['rates'][0] / max(1, b['essais'][0]):.1f} %, passe {f(1)}, sous pression {f(2)}, finition {f(3)}"
