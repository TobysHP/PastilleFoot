"""Apprendre des avis du professeur (29 décembre 2026, avis_prof.py), en deux temps :
  1. un réseau apprend ce que vaut chaque option (pas laquelle choisir : apprendre directement le choix n'apprend rien de neuf sur des moments jamais vus) ;
  2. l'équipe garde ses choix, sauf là où une autre option vaut nettement mieux (SEUILS, en millièmes de but) ; elle l'apprend sur ses propres parties.
  python3 avis_apprend.py base-attaque.json base-defense.json sortie récolte1.npz récolte2.npz …      → sortie-s<seuil>-attaque.json, jugées en match contre la base
PASSES (4), LR (1e-3), LOT (4096) : la valeur des options ; LIGNES (4 millions d'avis au plus) ; SEUILS (« 5,10,15 ») ; COPIES (2400 parties de 30 s pour apprendre les choix), DEFS : défenses en plus pour ces parties ; QUI (3) : 1 ne change que les partenaires, 2 que le porteur, 3 les deux ; MATCHS (800) ; HASARD (0,8 ; 1 : tout en plein jeu, et les élèves jugés en parties de 30 s sans engagement). Une partie sur dix n'est jamais apprise."""
import os, sys, time, copy, numpy as np
for k, v in dict(LIBRE=1, DEUX=1, MARGES=1, FRAPPER=1, LANCER=1).items(): os.environ[k] = str(v)
import torch, torch.nn as nn; torch.set_flush_denormal(True)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from equipe_c import *; from jeu_c import Jeu
COL = KF + 1 + NK
def rng_(k): return np.random.default_rng(1000 + k)
def colonnes(X, *F):
    """les valeurs des options, de l'ordre du réseau (les passes, puis frapper et les lancers à la suite) à ses colonnes ; et quelles options existent"""
    por, nt = X[:, 0] > .5, X[:, FIXE].astype(int); V = np.zeros((len(X), COL), bool); W = [np.zeros((len(X), COL), np.float32) for _ in F]
    for t in (-1, *np.unique(nt[por])):
        z = np.nonzero(~por if t < 0 else por & (nt == t))[0]
        if not len(z): continue
        c = np.arange(10) if t < 0 else np.concatenate([np.arange(9 + 2 * t), np.arange(KF, COL)]); V[np.ix_(z, c)] = True
        for w, f in zip(W, F): w[np.ix_(z, c)] = f[np.ix_(z, np.arange(len(c)))]
    return (V, *W)
def centre(x, V): return (x - (x * V).sum(1, keepdim=True) / V.sum(1, keepdim=True)) * V
def main():
    base, fd, S, F = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:]; t0 = time.time(); H = []; d0 = 0; QUI = int(num('QUI', 3)); J = Jeu(); J.pas = 8; lj = lambda f: json.load(open(f))
    for f in F:
        try: q = np.load(f)['q']
        except Exception as e: print('illisible', f, e); continue
        q[:, 2] += d0; d0 = int(q[:, 2].max()) + 1; H.append((f, q))
    pt = min(1., num('LIGNES', 4e6) / sum(len(q) for _, q in H)); K = [np.nonzero(rng_(700 + i).random(len(q)) < pt)[0] for i, (_, q) in enumerate(H)]; n = sum(map(len, K)); X = np.empty((n, FIXE + 2 + NK * NC), np.float16); A, B = np.empty((n, 36), np.float16), np.empty((n, 36), np.float16); i = 0
    for (f, _), k in zip(H, K): z = np.load(f); e = i + len(k); X[i:e] = z['X'][k]; A[i:e] = z['A'][k]; B[i:e] = z['B'][k]; i = e
    q = np.concatenate([q[k] for (_, q), k in zip(H, K)]); te = (q[:, 2].astype(np.int64) * 2654435761 % 1000) < 100; tr, tt = np.nonzero(~te)[0], np.nonzero(te)[0][:150000]; print(f"{n} avis ({100 * pt:.0f} % des lignes), {100 * q[:, 1].mean():.0f} % du porteur, {len(tt)} jamais appris · {time.time() - t0:.0f} s", flush=True)
    def lot(j): a = np.zeros((len(j), FIXE + 7 + NK * NC), np.float32); a[:, :FIXE + 2] = X[j, :FIXE + 2]; a[:, FIXE + 7:] = X[j, FIXE + 2:]; return lit(torch.from_numpy(a))[0]
    def passe(P, j):
        with torch.no_grad(): return torch.cat([P(lot(j[i:i + 16384])) for i in range(0, len(j), 16384)])
    Vt, At, Bt = colonnes(X[tt], A[tt], B[tt]); VT = torch.from_numpy(Vt); P0 = Reseau(); charge(P0, base); k0 = passe(P0, tt).argmax(1).numpy(); por = X[tt, 0] > .5; ii = np.arange(len(tt)); Mt = (At + Bt) / 2; bo, b2 = np.where(Vt, At, -9).argmax(1), np.where(Vt, Bt, -9).argmax(1); mieux = ((Bt[ii, bo] - Bt[ii, k0]) + (At[ii, b2] - At[ii, k0])) / 2; Yt = centre(torch.from_numpy(Mt), VT).numpy()
    # 1. ce que vaut chaque option (en vingtièmes de but, écart à la moyenne des options du moment)
    torch.manual_seed(1); M = copy.deepcopy(P0); [nn.init.zeros_(p) for c in (M.port, M.sans, M.p2, M.l3) for p in c.parameters()]; op = torch.optim.Adam(M.parameters(), num('LR', 1e-3), eps=1e-5); NP, LOT = int(num('PASSES', 4)), int(num('LOT', 4096))
    for ep in range(NP):
        for g in op.param_groups: g['lr'] = num('LR', 1e-3) * (1 - ep / NP)
        for j in np.array_split(rng_(ep).permutation(tr), max(1, len(tr) // LOT)):
            V, a, b = (torch.from_numpy(x) for x in colonnes(X[j], A[j], B[j])); y = (centre((a + b) / 2, V) / .05).clamp(-8, 8); p = centre(M(lot(j)).masked_fill(~V, 0), V); l = (((p - y) ** 2).sum(1) / V.sum(1)).mean(); op.zero_grad(); l.backward(); nn.utils.clip_grad_norm_(M.parameters(), 1.); op.step()
        p = centre(passe(M, tt).masked_fill(~VT, 0), VT).numpy() * .05; k1 = np.where(Vt, p, -9).argmax(1); print(f"valeurs · passe {ep + 1} · {time.time() - t0:.0f} s · jamais appris : " + ' ; '.join(f"{nom} : {100 * (1 - ((p - Yt)[z] ** 2).sum() / (Yt[z] ** 2).sum()):.1f} % des écarts expliqués, son préféré {1000 * (Mt[ii, k1] - Mt[ii, k0])[z].mean():+.2f} ± {1000 * (Mt[ii, k1] - Mt[ii, k0])[z].std() / z.sum() ** .5:.2f} sur {1000 * mieux[z].mean():.1f} possibles" for nom, z in (('porteur', por), ('partenaires', ~por)) if z.sum() > 9), flush=True)
    # 2. garder ses choix, sauf là où une autre option vaut nettement mieux
    a0 = J.equipe(lj(base)); D = [J.defense(lj(f)) for f in [fd] + [z for z in E.get('DEFS', '').split(',') if z]]; L = []; nm = int(num('COPIES', 2400))
    for i in range(2 * len(D)): x, y = D[i % len(D)], D[(i + 1) % len(D)]; _, l = J.match((a0, x), (a0, y), J.reglages_match(3, 1800, entier=False, hasard=num('HASARD', .8), ouvert=.6, avance=True, tire=(i % 2, i % 2), garde=(1, 0)), 9100000000 + i * 100000, nm // len(D) // 2 + 1, garde=True); L += l
    C = np.concatenate(L); C = C[C[:, 0] < 1.5]; T = torch.from_numpy(C); d, _ = lit(T); m = len(C); V = torch.from_numpy(colonnes(C)[0]); pc = torch.from_numpy(C[:, 0] > .5)
    def tout(P):
        with torch.no_grad(): return torch.cat([P(prend(d, slice(k, k + 16384))) for k in range(0, m, 16384)])
    z0 = tout(P0); k0c = z0.argmax(1); v = tout(M).masked_fill(~V, -9) * 50; g = v - v.gather(1, k0c[:, None]); gm, k1c = g.max(1); r = J.reglages_match(3, 1800, entier=False, hasard=1, ouvert=.6, avance=True) if num('HASARD', .8) == 1 else J.reglages_match(3, 7200, avance=True); dep = (a0, D[0]); nj = int(num('MATCHS', 800))
    if QUI != 3: gm = torch.where(pc == (QUI == 2), gm, torch.tensor(-1.))
    for s in (E.get('SEUILS') or '5,10,15').split(','):
        ch = gm > float(s); cible = torch.where(ch, k1c, k0c); zc = z0.clone(); zc[ch, k1c[ch]] = z0[ch].max(1)[0] + 1; zc = torch.log_softmax(zc, 1); torch.manual_seed(1);   # ailleurs, exactement les mêmes préférences : rien ne pousse le réseau à bouger
        P = copy.deepcopy(P0); op = torch.optim.Adam(P.parameters(), 3e-4, eps=1e-5); NC_ = int(num('PASSESC', 5))
        for ep in range(NC_):
            for h in op.param_groups: h['lr'] = 3e-4 * (1 - ep / NC_)
            for j in torch.randperm(m).split(4096): f = (zc[j].exp() * (zc[j] - torch.log_softmax(P(prend(d, j)), 1)).clamp(-50, 50)).sum(1).mean(); op.zero_grad(); f.backward(); nn.utils.clip_grad_norm_(P.parameters(), 1.); op.step()
        k2 = tout(P).argmax(1); nom = f"{S}-s{s}-attaque.json"; sauve(P, nom); e = J.equipe(lj(nom)); t = []
        for i, x in enumerate(D[:3]): b, _ = J.match((e, x), (a0, x), r, 9300000 + i * 10000, nj); w = b['victoires']; mi = b['images'] / 3600; t.append(f"{100 * (w[0] + b['nuls'] / 2) / nj:.1f} % ({w[0]}-{b['nuls']}-{w[1]}, {b['buts'][0] / nj:.2f} à {b['buts'][1] / nj:.2f})")
        b, _ = J.match((e, D[0]), (e, D[0]), r, 9400000, nj // 2); print(f"seuil {s} · {time.time() - t0:.0f} s · {m} choix : {100 * float((cible != k0c).float().mean()):.0f} % à changer, {100 * float((k2 == cible).float().mean()):.0f} % appris, {100 * float((k2 != k0c).float().mean()):.0f} % changés, gain prévu {float(g.gather(1, k2[:, None]).mean()):+.2f} · contre la base, défense par défense : {' ; '.join(t)} · contre elle-même {sum(b['buts']) / (nj // 2):.2f} but par match", flush=True); J.libere(e)
if __name__ == '__main__': main()
