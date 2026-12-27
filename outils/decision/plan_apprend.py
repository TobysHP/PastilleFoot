"""Apprendre des plans d'équipe (27 décembre 2026) : un réseau d'attaque part de celui qui a servi à la récolte (plan_c.py) et apprend
  a) de tous les plans essayés : à chaque moment, chaque choix d'un joueur vaut la moyenne des plans où il le faisait, moins la moyenne du moment (V : poids de cette partie) ;
  b) des plans gardés après la recherche complète : refaire le même choix (I : poids) ;
  en restant près du réseau de départ (L : poids de l'écart).
  python3 plan_apprend.py attaque.json sortie récolte1.npz récolte2.npz …     → sortie-<variante>-attaque.json, une par réglage de VARIANTES (« nom:V:I:L:D;… » ; D : les préférences de départ, multipliées par D avant d'apprendre, 0,3 : le réseau est très sûr de lui, il faut qu'il puisse changer d'avis)
PASSES (4), LR (3e-4), LOT (4096). La part TEST des parties (0,1) n'est jamais apprise : gain attendu par choix (milliers de la valeur d'un but), écart au départ, part des choix préférés qui changent."""
import os, sys, time, json, numpy as np
for k, v in dict(LIBRE=1, DEUX=1, MARGES=1, FRAPPER=1, LANCER=1).items(): os.environ[k] = str(v)
import torch, torch.nn as nn
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from equipe_c import Reseau, charge, sauve, lit, prend, num, E, FIXE, KF, NK
M_ = KF + 1 + NK   # nombre de colonnes de choix
# la probabilité de chaque choix dans les plans tirés au hasard (tire_plan dans jeu.c) ; porteur : avec n partenaires
def proposition(porteur, n):
    p = np.zeros(M_)
    if porteur: p[0] = .75 * .1; p[1:9] = .75 * .3 / 8; p[9:9 + 2 * n] = .75 * .25 / (2 * n); p[KF] = .75 * .1; p[KF + 1:] = .75 * .25 / NK
    else: p[9] = .10; p[1:9] = .62 / 8; p[0] = .03
    return p
def charge_recoltes(F):
    X, U, d = [], [], 0
    for i, f in enumerate(F):
        try: z = np.load(f)
        except Exception as e: print('illisible', f, e); continue
        x, m, u = z['X'].astype(np.float32), z['meta'], z['U']; x[:, FIXE:FIXE + 7] = m; x[:, FIXE + 6] += d; u = u.copy(); u[:, 0] += d; d += int(max(x[:, FIXE + 6].max(), u[:, 0].max())) + 1; X.append(x); U.append(u)
    w = max(u.shape[1] for u in U); return np.concatenate(X), np.concatenate([np.pad(u, ((0, 0), (0, w - u.shape[1]))) for u in U])
def avantages(X, U):
    """pour la première ligne de chaque joueur à chaque moment : ce que vaut chaque choix (somme pondérée, colonnes de choix), le choix du réseau compris"""
    n = len(X); cle = lambda p, t: p.astype(np.int64) * 100000 + t.astype(np.int64); kx = cle(X[:, FIXE + 6], X[:, FIXE + 5]); ku = cle(U[:, 0], U[:, 1]); o = np.argsort(ku); rang = np.searchsorted(ku[o], kx); ok = (rang < len(o)); ok[ok] &= ku[o][rang[ok]] == kx[ok]; mom = np.full(n, -1); mom[ok] = o[rang[ok]]
    K = U[:, 3].astype(int); N = K.max(); T = U[:, 4:4 + 5 * N].reshape(len(U), N, 5); vivant = np.arange(N)[None] < K[:, None]; V = np.where(vivant, T[..., 4], 0); moy = (V.sum(1) + U[:, 2]) / (K + 1); V = np.where(vivant, V - moy[:, None], 0); v0 = U[:, 2] - moy
    slot = (X[:, FIXE + 4].astype(int)) % 4; A = np.zeros((n, M_), np.float32); i = np.nonzero(mom >= 0)[0]; m = mom[i]; ch = T[m, :, :4][np.arange(len(i)), :, slot[i]].astype(int); viv = vivant[m]; vv = V[m]; Kp = K[m] + 1; port = X[i, 0] > .5; nt = X[i, FIXE].astype(int); k0 = X[i, 1].astype(int); P = {(a, b): proposition(a, b) for a in (0, 1) for b in range(1, 6)}
    pr = np.stack([P[(int(a), int(b))] for a, b in zip(port, nt)]); rien = np.where(port, .25, .25)
    for j in range(N):
        c = ch[:, j]; w = viv[:, j]; f = w & (c >= 0); r = np.nonzero(f)[0]; A[i[r], c[r]] += vv[r, j] / (Kp[r] * np.maximum(pr[r, c[r]], 1e-3))
        f = w & (c < 0); r = np.nonzero(f)[0]; g = X[i[r], FIXE + 3] < 2; r = r[g]; A[i[r], k0[r]] += vv[r, j] / (Kp[r] * rien[r])
    return A, mom >= 0
def main():
    base, S, F = sys.argv[1], sys.argv[2], sys.argv[3:]; t0 = time.time(); X, U = charge_recoltes(F); A, ok = avantages(X, U); partie = X[:, FIXE + 6].astype(int); test = (partie * 2654435761 % 1000) < 1000 * num('TEST', .1); print(f"{len(X)} lignes, {len(U)} moments, {partie.max() + 1} parties · {time.time() - t0:.0f} s", flush=True)
    A = np.clip(A, -1, 1); T = torch.from_numpy(X); d, K = lit(T); A = torch.from_numpy(A); ok = torch.from_numpy(ok); plan = T[:, FIXE + 3] > .5; gain = T[:, FIXE + 2].clamp(0, .2); P0 = Reseau(); charge(P0, base); n = len(K)
    with torch.no_grad(): l0 = torch.cat([torch.log_softmax(P0(prend(d, slice(i, i + 32768))), 1) for i in range(0, n, 32768)])
    tr, te = torch.from_numpy(np.nonzero(~test)[0]), torch.from_numpy(np.nonzero(test)[0]); p0 = l0.exp(); mx = lambda l: l.argmax(1)
    def bilan(P):
        with torch.no_grad(): l = torch.cat([torch.log_softmax(P(prend(d, te[i:i + 32768])), 1) for i in range(0, len(te), 32768)])
        j = ok[te]; a = A[te][j]; q = (l[j].exp() * a).sum(1) - (p0[te][j] * a).sum(1); g = a.gather(1, mx(l[j])[:, None])[:, 0] - a.gather(1, mx(l0[te][j])[:, None])[:, 0]; w = plan[te] & (T[te, FIXE + 3] > 1.5); ce = -l[w].gather(1, K[te][w][:, None]).mean(); ce0 = -l0[te][w].gather(1, K[te][w][:, None]).mean(); e = (p0[te] * (l0[te] - l).clamp(-50, 50)).sum(1).mean(); r = d[5][te][j]
        s = lambda z: f"{1000 * z.mean():+.2f} ± {1000 * z.std() / max(1, len(z)) ** .5:.2f}"; return f"gain par choix (jamais vu), au hasard selon le réseau : {s(q)} (porteur {s(q[r])}, partenaires {s(q[~r])}) ; choix préféré : {s(g)} ; plans gardés, surprise {ce0:.2f} → {ce:.2f} ; écart {e:.3f} ; préférés changés {100 * (mx(l) != mx(l0[te])).float().mean():.0f} %"
    LOT = int(num('LOT', 4096))
    for z in E.get('VARIANTES', 'tous:1:0:1:0.3').split(';'):
        nom, *c_ = z.split(':'); cv, ci, cl, D_ = map(float, c_); torch.manual_seed(1); P = Reseau(); charge(P, base); l1 = torch.log_softmax(l0 * D_, 1)
        with torch.no_grad():
            for c in (P.port, P.sans, P.p2, P.l3): c.weight *= D_; c.bias *= D_
        print(f'{nom} · départ · {bilan(P)}', flush=True); op = torch.optim.Adam(P.parameters(), num('LR', 3e-4), eps=1e-5); t1 = time.time()
        for ep in range(int(num('PASSES', 4))):
            for g in op.param_groups: g['lr'] = num('LR', 3e-4) * (1 - ep / num('PASSES', 4))
            for j in tr[torch.randperm(len(tr))].split(LOT):
                l = torch.log_softmax(P(prend(d, j)), 1); p = l.exp(); w = ok[j].float(); perte = cl * (p * (l - l1[j]).clamp(-50, 50)).sum(1).mean()
                if cv: perte = perte - cv * 30 * ((p * A[j]).sum(1) * w).mean()
                if ci: b = plan[j].float() * (T[j, FIXE + 3] > 1.5).float() * (gain[j] / .05).clamp(max=2); perte = perte - ci * (l.gather(1, K[j][:, None])[:, 0] * b).mean()
                op.zero_grad(); perte.backward(); nn.utils.clip_grad_norm_(P.parameters(), 1.); op.step()
            print(f"{nom} · passe {ep + 1} · {time.time() - t1:.0f} s · {bilan(P)}", flush=True)
        sauve(P, f"{S}-{nom}-attaque.json")
if __name__ == '__main__': main()
