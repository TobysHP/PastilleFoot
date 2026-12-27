"""Les buts du professeur rapide (match_attaques dans jeu.c, 28 décembre 2026), gardés photo par photo pour apprendre à l'envers (envers_c.py) : python3 attaques_c.py attaque.json defense.json sortie      → sortie.npz (P : photos, une ligne d'octets chacune ; m : but, images avant le but)
MINUTES ; GRAINE ; DEFS : défenses tirées au sort ; DUREE : une attaque au plus (1200 images) ; ECART : images entre deux photos (12) ; NPH : photos gardées avant le but (40) ; MILIEU : part des départs pris au milieu du terrain (0,3) ; LOTA : attaques à la fois (8 par cœur) ; BUDGET : réglage du professeur rapide (« 48,1,8,4,2,10,0.01,4 »)."""
import sys, os, time, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from jeu_c import *
E = os.environ; num = lambda k, d: float(E.get(k) or d)
def main():
    fa, fd, S = sys.argv[1:4]; J = Jeu(); J.pas = int(num('PAS', 8)); a = J.equipe(lit(fa)); D = [J.defense(lit(f)) for f in [fd] + [z for z in E.get('DEFS', '').split(',') if z]]; G = int(num('GRAINE', 1)); rng = np.random.default_rng(G); t0 = vu = time.time(); FIN = t0 + 60 * num('MINUTES', 5); g = (500 + G) * 1000000000; r = J.reglages_match(3, 1800, entier=False, hasard=.8, ouvert=.6, avance=True); L, M, but, T = [], [], 0, np.zeros(6); bud = tuple(float(x) for x in E.get('BUDGET', '48,1,8,4,2,10,0.01,4').split(',')); ec = int(num('ECART', 12)); q = int(num('LOTA', 8 * J.C))
    while time.time() < FIN:
        d = D[0] if rng.random() < 0.4 else D[int(rng.integers(len(D)))]; mil = rng.random() < num('MILIEU', 0.3); B = J.banque((a, d), (a, D[int(rng.integers(len(D)))]), r, g, 4 * q, xa=-300. if mil else 100., xd=100. if mil else 1e9, dmax=1e9); g += 4 * q
        if len(B) < q: continue
        s, P = J.attaques((a, d), (a, d), r, B, rng.permutation(len(B))[:q], g, duree=int(num('DUREE', 1200)), budget=bud, ecart=ec, nc=int(num('DUREE', 1200)) // ec + 2); g += q; T[0] += len(s); T[1:5] += np.bincount(s[:, 0], minlength=5)[1:]; T[5] += s[:, 2].sum()
        for (iss, n, _, _), p in zip(s, P):
            if iss != 1: continue
            p = p[-int(num('NPH', 40)):]; L.append(p); M.append(np.stack([np.full(len(p), but), n - ec * ((n - 1) // ec - np.arange(len(p))[::-1])], 1)); but += 1
        if time.time() - vu > 120: vu = time.time(); print(f"{(vu - t0) / 60:.0f} min · {T[0]:.0f} attaques, {T[1]:.0f} buts, {T[2]:.0f} perdues, {T[4]:.0f} au bout du temps", flush=True)
    m = np.concatenate(M).astype(np.int32); m[:, 1] = 0; k = 0
    for p in L: m[k:k + len(p), 1] = ec * np.arange(len(p))[::-1]; k += len(p)   # images avant le but, à une photo près
    np.savez_compressed(S + '.npz', P=np.concatenate(L), m=m); print('SOMME attaques', *T.astype(int), but, len(m), flush=True)
if __name__ == '__main__': main()
