"""Fondre plusieurs attaques en une seule (31 décembre 2026, contre la boucle pierre-feuille-ciseaux) : chacune est la meilleure contre certaines défenses ; le nouveau réseau joue, et à chaque situation on lui montre ce qu'aurait choisi la spécialiste de la défense qu'il a en face. Aucune règle : il copie des préférences, l'entraînement continue ensuite.
  python3 fusion.py élève-attaque.json sortie-attaque.json
MINUTES (10) ; MAITRES : « attaque.json=défense.json+défense.json;attaque.json=… » ; LRA (3e-4) ; N (1500) : départs par tour et par défense tirée ; les autres variables sont celles de l'entraînement (manche.js)"""
import os, sys, json, time, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import torch; from equipe_c import *; from jeu_c import Jeu
E = os.environ; num = lambda k, d: float(E.get(k) or d); J = Jeu(); J.pas = 8; lj = lambda f: json.load(open(f)); rng = np.random.default_rng(int(num('GRAINE', 1))); torch.manual_seed(int(num('GRAINE', 1)))
A = Reseau(); charge(A, sys.argv[1]); M = []; V = []
for z in E['MAITRES'].split(';'):
    q, D = z.split('='); T = Reseau(); charge(T, q); T.eval(); M.append(T); V += [(len(M) - 1, J.defense(lj(x)), x) for x in D.split('+')]
op = torch.optim.Adam(A.parameters(), num('LRA', 3e-4)); RP = J.reglages_match(3, 1800, entier=False, hasard=1, ouvert=.6, avance=True); cout = dict(hasard=.8, avance=True); g = 5_500_000_000 + int(num('GRAINE', 1)) * 10**7; t0 = time.time(); FIN = t0 + 60 * num('MINUTES', 10); N = int(num('N', 1500)); LOT = 2048; tour = 0; e = 0.; BQ = {}
while time.time() < FIN:
    tour += 1; a = J.equipe(poids(A)); L = []
    for i in rng.choice(len(V), 3, replace=False):
        m, x, _ = V[i]
        if i not in BQ or rng.random() < .2: BQ[i] = J.banque((a, x), (a, x), RP, g, 500, xa=-1e9, xd=1e9, dmax=1e9); g += 500
        o, X = J.sortie((a, x), (a, x), J.reglages_match(3, 1800, tire=(1, 0), **cout), BQ[i][rng.choice(len(BQ[i]), N)], g, N, garde=True, ordre=True, xs=1e9, duree=360); g += N; L.append((m, np.concatenate(X)))
    d, _ = lit(torch.from_numpy(np.concatenate([x for _, x in L]))); n = len(d[0]); q = np.concatenate([np.full(len(x), m) for m, x in L]); but = torch.empty(0)
    with torch.no_grad():
        P = None
        for m in set(q):
            j = torch.from_numpy(np.flatnonzero(q == m))
            for s in j.split(16384): l = torch.log_softmax(M[m](prend(d, s)), 1); P = torch.empty(n, l.shape[1]) if P is None else P; P[s] = l
    for ep in range(2):
        for j in torch.randperm(n).split(LOT): l = torch.log_softmax(A(prend(d, j)), 1); p = P[j]; k = (p.exp() * (p - l).clamp(-50, 50)).sum(1).mean(); op.zero_grad(); k.backward(); nn.utils.clip_grad_norm_(A.parameters(), .5); op.step(); e = .99 * e + .01 * float(k.detach()) if tour > 1 else float(k.detach())
    J.libere(a)
    if tour % 5 == 0: print(f"{(time.time() - t0) / 60:.1f} min · tour {tour} · {n} choix · écart aux spécialistes {e:.4f}", flush=True)
sauve(A, sys.argv[2]); print('fini', tour, 'tours')
