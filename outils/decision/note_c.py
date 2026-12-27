"""Le réseau qui note les plans d'équipe (27 décembre 2026) : il lit la situation une fois, puis donne une note à chaque plan (ce que fera chaque joueur pendant TIENT images). Il apprend des essais en masse (essais_c.py).
  python3 note_c.py sortie essais1.npz essais2.npz …      → sortie.pt
MINUTES ; LR (2e-3) ; LOT (256 moments) ; D, P, COUCHES : tailles ; CLIP (0,4) : un but ne compte que cela, pour que le hasard ne noie pas le reste ; DEPART : un réseau déjà appris ; TEST (0,06) : part des parties jamais apprises ; GRAINE.
Jugement sur les parties jamais apprises : ce que rapporterait, en millièmes de but, le plan qu'il préfère parmi les 48, contre le réseau seul."""
import sys, os, time, numpy as np, torch, torch.nn as nn
E = os.environ; num = lambda k, d: float(E.get(k) or d); NK, NC, KF = 16, 11, 19; F = nn.functional.silu
def charge_essais(L):
    M, X, d = [], [], 0
    for f in L:
        try: z = np.load(f); m, x = z['m'].copy(), z['x']
        except Exception as e: print('illisible', f, e); continue
        m[:, 0] += d; d = int(m[:, 0].max()) + 1; M.append(m); X.append(x)
    return np.concatenate(M), np.concatenate(X)
class Situation:
    """les entrées du réseau, à partir des lignes de match_essais (m : 9 nombres ; x : le reste) ; les plans : choix de chaque joueur (n, plans, 4), −1 : celui du réseau d'attaque"""
    def __init__(s, m, x):
        x = torch.as_tensor(np.asarray(x[:, :9 + 27 + 8 + 56 + NK * NC], np.float32)); n = len(x); s.n = n; s.c = torch.as_tensor(np.asarray(m[:, 2])).long(); at = torch.as_tensor(np.asarray(m[:, 3], np.float32)); P = x[:, :36].view(n, 9, 4); B = P[:, 8]; V = x[:, 36:44]; s.marges = x[:, 44:100].view(n, 4, 14); s.C = x[:, 100:].view(n, NK, NC); s.pos = P[:, :4, :2]
        d = P[:, :8, :2] - B[:, None, :2]; j = torch.cat([P[:, :8, :1] / 760, P[:, :8, 1:2] / 340, P[:, :8, 2:] / 3, d / 300, d.norm(dim=2, keepdim=True) / 300, V[..., None]], 2); gk = torch.zeros(n, 8, 1); gk[:, 3] = gk[:, 4] = 1; por = (torch.arange(4)[None] == s.c[:, None]).float()[..., None]; s.a = torch.cat([j[:, :4], gk[:, :4], por, por * at[:, None, None], s.marges / 3], 2); s.q = torch.cat([j[:, 4:], gk[:, 4:]], 2); s.b = torch.cat([B[:, :1] / 760, B[:, 1:2] / 340, B[:, 2:] / 3, (s.c < 0).float()[:, None], at[:, None]], 1)
    def prend(s, i): z = object.__new__(Situation); z.n = len(i); [setattr(z, k, getattr(s, k)[i]) for k in ('c', 'marges', 'C', 'pos', 'a', 'q', 'b')]; return z
    def code(s, k):
        """k : (n, plans, 4) entiers → (n, plans, 4, 26)"""
        n, m, _ = k.shape; k = k.long(); por = (torch.arange(4)[None] == s.c[:, None])[:, None].expand(n, m, 4); pa = ~por; r = (k >= 0); dir8 = r & (k > 0) & (k < 9); pas = por & (k >= 9) & (k < KF); lan = por & (k > KF); g = torch.stack([~r, pa & (k == 0), pa & dir8, pa & (k == 9), por & (k == 0), por & dir8, pas & ((k - 9) % 2 == 0), pas & ((k - 9) % 2 == 1), por & (k == KF), lan], 3).float()
        an = torch.where(dir8, (k - 1) * (np.pi / 4), torch.where(lan, (k - KF - 1) * (np.pi / 8), torch.zeros(()))); av = (dir8 | lan).float(); c = s.c.clamp(min=0)[:, None, None]; t = ((k - 9) // 2).clamp(0, 2); t = (t + (t >= c).long()).clamp(max=3); cib = s.pos[:, None].expand(n, m, 4, 2).gather(2, t[..., None].expand(n, m, 4, 2)) - s.pos[:, None]; cib = cib / 300 * pas[..., None]
        M = s.marges[:, None].expand(n, m, 4, 14); aide = torch.where(pa & dir8, M.gather(3, k.clamp(1, 8)[..., None])[..., 0], torch.zeros(())) + torch.where(pas, s.marges[:, :, 0][:, None].expand(n, m, 4).gather(2, t), torch.zeros(())) + torch.where(por & (k == KF), M[..., 13], torch.zeros(())); C = s.C[:, None].expand(n, m, NK, NC).gather(2, (k.gather(2, c.expand(n, m, 1)) - KF - 1).clamp(0, 15)[..., None].expand(n, m, 1, NC)) * lan[..., None]
        return torch.cat([g, (torch.cos(an) * av)[..., None], (torch.sin(an) * av)[..., None], cib, aide[..., None] / 3, C], 3)
class Note(nn.Module):
    def __init__(s, D=128, P=96, L=2, H=4):
        super().__init__(); s.tailles = (D, P, L, H); s.a, s.q, s.b = nn.Linear(25, D), nn.Linear(9, D), nn.Linear(6, D); s.t = nn.TransformerEncoder(nn.TransformerEncoderLayer(D, H, 2 * D, 0., batch_first=True, norm_first=True), L, enable_nested_tensor=False); s.n = nn.LayerNorm(D); s.c, s.h, s.k, s.u1 = nn.Linear(26, P), nn.Linear(D, P), nn.Linear(D, P), nn.Linear(P, P); s.m1, s.m2, s.u2, s.u3 = nn.Linear(P, P), nn.Linear(P, P), nn.Linear(P, P), nn.Linear(P, P); s.g, s.f, s.v, s.v0 = nn.Linear(2 * D, P), nn.Linear(P, P), nn.Linear(P, 1), nn.Linear(2 * D, 1)
        for w in (s.v, s.v0): nn.init.zeros_(w.weight); nn.init.zeros_(w.bias)
    def lis(s, z): h = s.n(s.t(torch.cat([s.b(z.b)[:, None], s.a(z.a), s.q(z.q)], 1))); return torch.cat([h[:, 0], h.mean(1)], 1), h[:, 1:5]
    def note(s, l, e):
        g, o = l; u = F(s.c(e) * (1 + s.k(o)[:, None]) + s.h(o)[:, None]); u = u + F(s.u1(u)); r = s.m1(u); u = u + F(s.u2(F(r.sum(2, keepdim=True) - r) * s.m2(u))); r = u.sum(2); u = u + F(s.u3(u)) * F(r)[:, :, None]   # chacun regarde ce que font les autres
        return s.v(F(s.f(F(u.sum(2) / 2 + s.g(g)[:, None]))))[..., 0] + s.v0(g)
    def forward(s, z, k): return s.note(s.lis(z), z.code(k))
def main():
    S, L = sys.argv[1], sys.argv[2:]; t0 = time.time(); torch.manual_seed(int(num('GRAINE', 1))); rng = np.random.default_rng(int(num('GRAINE', 1))); m, x = charge_essais(L); K = (x.shape[1] - 276) // 5; n = len(m); z = Situation(m, x); p = np.asarray(x[:, 276:], np.float32).reshape(n, K, 5); ch = torch.from_numpy(p[..., :4].astype(np.int8)); v = torch.from_numpy(p[..., 4].copy()); v0 = torch.from_numpy(m[:, 5:9].copy()); del x, p; c_ = num('CLIP', .4); cl, cl0 = v.clamp(-c_, c_), v0.clamp(-c_, c_)
    te = (m[:, 0].astype(np.int64) * 2654435761 % 10000) < 10000 * num('TEST', .06); tr, te = np.nonzero(~te)[0], np.nonzero(te)[0]; R = Note(int(num('D', 128)), int(num('P', 96)), int(num('COUCHES', 2))); E.get('DEPART') and R.load_state_dict(torch.load(E['DEPART'])['poids']); op = torch.optim.AdamW(R.parameters(), num('LR', 2e-3), weight_decay=num('WD', 1e-3)); print(f"{n} moments, {K} plans chacun, {len(te)} jamais appris · {sum(q.numel() for q in R.parameters())} poids · {time.time() - t0:.0f} s", flush=True); rien = -torch.ones(1, 1, 4, dtype=torch.int8)
    def juge():
        R.eval(); P = []
        with torch.no_grad():
            for i in range(0, len(te), 1024): j = torch.from_numpy(te[i:i + 1024]); P.append(R(z.prend(j), torch.cat([rien.expand(len(j), 1, 4), ch[j]], 1)))
        R.train(); P = torch.cat(P); w = v[te]; b = v0[te].mean(1); cen = lambda y: (y - y.mean(1, keepdim=True)).flatten().numpy(); r = np.corrcoef(cen(P[:, 1:]), cen(cl[te]))[0, 1]; pc = z.c[te] >= 0; s = lambda y: f'{1000 * y.mean():+.1f} ± {1000 * y.std() / len(y) ** .5:.1f}'; T = []
        for mg in (0, .005, .01, .02): W = P.clone(); W[:, 0] += mg; k = W.argmax(1); g = torch.where(k > 0, w.gather(1, (k - 1).clamp(min=0)[:, None])[:, 0] - b, torch.zeros(())); T.append(f"marge {1000 * mg:.0f} : {s(g)} (avec le ballon {s(g[pc])}, libre {s(g[~pc])}, plan {100 * (k > 0).float().mean():.0f} %)")
        return f"corrélation {r:.3f} ; un plan au hasard {s(w.mean(1) - b)} ; " + ' ; '.join(T)
    DUR = 60 * num('MINUTES', 5); T0 = time.time(); FIN = T0 + DUR; pas, som, vu, B = 0, 0., time.time(), int(num('LOT', 256)); ordre = rng.permutation(tr); o = 0
    while time.time() < FIN:
        if o + B > len(ordre): ordre = rng.permutation(tr); o = 0
        j = torch.from_numpy(np.sort(ordre[o:o + B])); o += B; q = R(z.prend(j), torch.cat([rien.expand(len(j), 1, 4), ch[j]], 1)); l = (((q[:, 1:] - cl[j]) ** 2).sum() + ((q[:, :1] - cl0[j]) ** 2).sum()) / (len(j) * (K + 4)); op.zero_grad(); l.backward(); nn.utils.clip_grad_norm_(R.parameters(), 1.); op.step(); pas += 1; som += float(l.detach()); f = (FIN - time.time()) / DUR
        for g in op.param_groups: g['lr'] = num('LR', 2e-3) * max(.01, min(1, pas / 300) * f)
        if time.time() - vu > min(600, DUR / 4): vu = time.time(); print(f"{(vu - T0) / 60:.0f} min · pas {pas} ({pas * B / len(tr):.1f} passes) · erreur {som / pas:.5f} · {juge()}", flush=True); torch.save({'poids': R.state_dict(), 'tailles': R.tailles}, S + '.pt')
    torch.save({'poids': R.state_dict(), 'tailles': R.tailles}, S + '.pt'); print(f"fin · pas {pas} ({pas * B / len(tr):.1f} passes) · {juge()}", flush=True)
if __name__ == '__main__': main()
