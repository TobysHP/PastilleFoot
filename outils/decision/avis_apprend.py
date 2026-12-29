"""Apprendre des avis du professeur (29 décembre 2026, avis_prof.py) : le réseau donne plus de poids aux options qui valent mieux, sans trop s'écarter de ce qu'il fait. Gain = Σ π(option) × valeur(option) / échelle − écart × distance au réseau de départ.
  python3 avis_apprend.py base-attaque.json sortie récolte1.npz récolte2.npz …      → sortie-<variante>-attaque.json
VARIANTES : « nom:écart:échelle;… » (« doux:1:0.03;vif:0.3:0.03 ») ; PASSES (4), LR (3e-4), LOT (8192), LIGNES (4 millions d'avis au plus) ; QUI (3) : 1 n'apprend que des partenaires, 2 que du porteur, 3 des deux. Une partie sur dix n'est jamais apprise : ce que le réseau y gagne par choix, en millièmes de but, dit s'il a compris ou s'il a appris par cœur."""
import os, sys, time, copy, numpy as np
for k, v in dict(LIBRE=1, DEUX=1, MARGES=1, FRAPPER=1, LANCER=1).items(): os.environ[k] = str(v)
import torch, torch.nn as nn; torch.set_flush_denormal(True)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from equipe_c import *
COL = KF + 1 + NK
def rng_(k): return np.random.default_rng(1000 + k)
def colonnes(X, n, *F):
    """les valeurs des options, de l'ordre du réseau (les passes puis frapper et les lancers à la suite) à ses colonnes ; et quelles options existent"""
    por, nt = X[:, 0] > .5, X[:, FIXE].astype(int); V = np.zeros((len(X), COL), bool); W = [np.zeros((len(X), COL), np.float32) for _ in F]
    for t in (-1, *np.unique(nt[por])):
        z = np.nonzero(~por if t < 0 else por & (nt == t))[0]
        if not len(z): continue
        c = np.arange(10) if t < 0 else np.concatenate([np.arange(9 + 2 * t), np.arange(KF, COL)]); V[np.ix_(z, c)] = True
        for w, f in zip(W, F): w[np.ix_(z, c)] = f[np.ix_(z, np.arange(len(c)))]
    return (V, *W)
def main():
    base, S, F = sys.argv[1], sys.argv[2], sys.argv[3:]; t0 = time.time(); H = []; d0 = 0; QUI = int(num('QUI', 3))
    for f in F:
        try: q = np.load(f)['q']
        except Exception as e: print('illisible', f, e); continue
        q[:, 2] += d0; d0 = int(q[:, 2].max()) + 1; H.append((f, q))
    pt = min(1., num('LIGNES', 4e6) / sum(len(q) for _, q in H)); K = [np.nonzero((rng_(700 + i).random(len(q)) < pt) & ((q[:, 1] < .5) if QUI == 1 else (q[:, 1] > .5) if QUI == 2 else True))[0] for i, (_, q) in enumerate(H)]; n = sum(map(len, K)); X = np.empty((n, FIXE + 2 + NK * NC), np.float16); A, B, N = np.empty((n, 36), np.float16), np.empty((n, 36), np.float16), np.empty(n, np.int16); i = 0
    for (f, _), k in zip(H, K): z = np.load(f); e = i + len(k); X[i:e] = z['X'][k]; A[i:e] = z['A'][k]; B[i:e] = z['B'][k]; N[i:e] = z['n'][k]; i = e
    q = np.concatenate([q[k] for (_, q), k in zip(H, K)]); te = (q[:, 2].astype(np.int64) * 2654435761 % 1000) < 100; tr, tt = np.nonzero(~te)[0], np.nonzero(te)[0][:200000]; print(f"{n} avis ({100 * pt:.0f} % des lignes), {100 * q[:, 1].mean():.0f} % du porteur, {len(tt)} jamais appris · {time.time() - t0:.0f} s", flush=True)
    def lot(j): a = np.zeros((len(j), FIXE + 7 + NK * NC), np.float32); a[:, :FIXE + 2] = X[j, :FIXE + 2]; a[:, FIXE + 7:] = X[j, FIXE + 2:]; return lit(torch.from_numpy(a))[0]
    def passe(P, j):
        with torch.no_grad(): return torch.cat([torch.log_softmax(P(lot(j[i:i + 16384])), 1) for i in range(0, len(j), 16384)])
    Vt, At, Bt = colonnes(X[tt], N[tt], A[tt], B[tt]); P0 = Reseau(); charge(P0, base); l0t = passe(P0, tt); k0 = l0t.argmax(1).numpy(); por = X[tt, 0] > .5; ii = np.arange(len(tt)); Mt = (At + Bt) / 2; bo, b2 = np.where(Vt, At, -9).argmax(1), np.where(Vt, Bt, -9).argmax(1); mieux = ((Bt[ii, bo] - Bt[ii, k0]) + (At[ii, b2] - At[ii, k0])) / 2
    def juge(P): l = passe(P, tt); k1 = l.argmax(1).numpy(); g = Mt[ii, k1] - Mt[ii, k0]; kl = float((l.exp() * (l - l0t).masked_fill(~torch.from_numpy(Vt), 0)).sum(1).mean()); return ' ; '.join(f"{nom} {1000 * g[z].mean():+.2f} ± {1000 * g[z].std() / z.sum() ** .5:.2f} sur {1000 * mieux[z].mean():.1f} possibles, {100 * (k1 != k0)[z].mean():.0f} % de choix changés" for nom, z in (('porteur', por), ('partenaires', ~por)) if z.sum() > 9) + f" ; écart {kl:.3f}"
    for v in (E.get('VARIANTES') or 'doux:1:0.03;vif:0.3:0.03').split(';'):
        nom, be, sg = v.split(':')[:3]; be, sg = float(be), float(sg); torch.manual_seed(1); P = copy.deepcopy(P0); op = torch.optim.Adam(P.parameters(), num('LR', 3e-4), eps=1e-5); NP, LOT = int(num('PASSES', 4)), int(num('LOT', 8192))
        for ep in range(NP):
            for g in op.param_groups: g['lr'] = num('LR', 3e-4) * (1 - ep / NP)
            for j in np.array_split(rng_(ep).permutation(tr), max(1, len(tr) // LOT)):
                d = lot(j); V, a, b = (torch.from_numpy(x) for x in colonnes(X[j], N[j], A[j], B[j])); u = (a + b) / 2; u = ((u - (u * V).sum(1, keepdim=True) / V.sum(1, keepdim=True)) / sg).clamp(-5, 5) * V
                with torch.no_grad(): l0 = torch.log_softmax(P0(d), 1)
                l = torch.log_softmax(P(d), 1); p = l.exp(); f = -(p * u).sum(1).mean() + be * (p * (l - l0).masked_fill(~V, 0)).sum(1).mean(); op.zero_grad(); f.backward(); nn.utils.clip_grad_norm_(P.parameters(), .5); op.step()
            print(f"{nom} · passe {ep + 1} · {time.time() - t0:.0f} s · jamais appris : {juge(P)}", flush=True)
        sauve(P, f"{S}-{nom}-attaque.json")
if __name__ == '__main__': main()
