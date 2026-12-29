"""Agrandir un réseau d'attaque sans rien changer à ce qu'il joue (29 décembre 2026) : les unités en plus lisent leurs entrées au hasard, et ce qui en sort pèse zéro au départ ; l'entraînement s'en sert ensuite s'il y trouve quelque chose.
  python3 agrandit.py attaque.json sortie.json D1 D2      (D1 : unités par joueur vu, 64 d'habitude ; D2 : unités du tronc, 256 ; D1 + D2 : 512 au plus, la place prévue dans jeu.c)"""
import sys, json, numpy as np
def agrandit(N, D1, D2, graine=1):
    r = np.random.default_rng(graine); N = {k: [np.asarray(w, float).reshape(len(b), -1), np.asarray(b, float)] for k, (w, b) in N.items()}; d1, d2 = len(N['t1'][1]), len(N['h1'][1]); assert D1 >= d1 and D2 >= d2 and D1 + D2 <= 512; e1, e2 = D1 - d1, D2 - d2
    def sorties(k, e): w, b = N[k]; s = 1 / np.sqrt(w.shape[1]); N[k] = [np.concatenate([w, r.uniform(-s, s, (e, w.shape[1]))]), np.concatenate([b, r.uniform(-s, s, e)])]   # des unités de plus
    def entrees(k, j, e): w, b = N[k]; N[k] = [np.concatenate([w[:, :j], np.zeros((len(b), e)), w[:, j:]], 1), b]   # e entrées de plus après la j-ième, sans effet au départ
    for p in ('', 'b_') if 'b_h1' in N else ('',):
        for a, b in (('t1', 't2'), ('o1', 'o2')): entrees(p + b, d1, e1); sorties(p + a, e1); sorties(p + b, e1)
        ns = N[p + 'h1'][0].shape[1] - 2 * d1; entrees(p + 'h1', ns + 2 * d1, e1); entrees(p + 'h1', ns + d1, e1); entrees(p + 'h2', d2, e2); sorties(p + 'h1', e2); sorties(p + 'h2', e2)
    for k in ('port', 'sans', 'l1'):
        if k in N: entrees(k, d2, e2)
    entrees('p1', d2 + d1, e1); entrees('p1', d2, e2); return {k: [w.ravel().round(5).tolist(), b.round(5).tolist()] for k, (w, b) in N.items()}
if __name__ == '__main__': a = json.load(open(sys.argv[1])); g = agrandit(a, int(sys.argv[3]), int(sys.argv[4])); json.dump(g, open(sys.argv[2], 'w')); print(sum(len(w) + len(b) for w, b in a.values()), '→', sum(len(w) + len(b) for w, b in g.values()), 'poids')
