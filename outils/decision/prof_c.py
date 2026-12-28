"""La récolte des parties du professeur rapide (match_prof dans jeu.c, 28 décembre 2026) : les deux équipes cherchent un plan à chaque moment ; contre des défenses apprises, tirées au sort. Pour apprendre ce que vaut une situation quand on joue comme lui, et pour refaire ses choix (prof_apprend.py).
  python3 prof_c.py attaque.json defense.json sortie      → sortie.npz : X (lignes, demi-précision), meta (7 nombres par ligne), V (événements : partie, image, 1 but ou 2 perte, équipe, x), F (images de chaque partie)
MINUTES ; GRAINE ; DEFS : défenses en plus, séparées par des virgules ; DUREE (3600 images au plus par partie) ; HASARD (0,8 : part des départs en plein jeu) ; BUDGET (« 48,1,8,4,2,10,0.01,4 »)."""
import sys, os, time, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from jeu_c import *
E = os.environ; num = lambda k, d: float(E.get(k) or d)
def main():
    fa, fd, S = sys.argv[1:4]; J = Jeu(); J.pas = 8; a = J.equipe(lit(fa)); D = [J.defense(lit(f)) for f in [fd] + [z for z in E.get('DEFS', '').split(',') if z]]; G = int(num('GRAINE', 1)); rng = np.random.default_rng(G); t0 = vu = time.time(); FIN = t0 + 60 * num('MINUTES', 5); g = (700 + G) * 1000000000; bud = tuple(float(x) for x in (E.get('BUDGET') or '48,1,8,4,2,10,0.01,4').split(',')); X, V, T, B, k = [], [], np.zeros(4), np.zeros(3), 0; q = 4 * J.C; FX = J.LONG - 7 - 176
    while time.time() < FIN:
        d = [D[int(rng.integers(len(D)))] for _ in (0, 1)]; h = int(rng.random() < .5); r = J.reglages_match(3, int(num('DUREE', 3600)), entier=False, hasard=num('HASARD', .8), ouvert=.6, avance=True, tire=(0, 0)); s, x, v = J.prof((a, d[0]), (a, d[1]), r, g, q, budget=bud); g += q
        x[:, FX + 6] += k * q; v[:, 0] += k * q; k += 1; X.append(np.concatenate([x[:, :FX], x[:, FX + 7:]], 1).astype(np.float16)); V.append((x[:, FX:FX + 7].astype(np.float32), v)); T += s; B += [q, (v[:, 2] == 1).sum(), (v[:, 2] == 2).sum()]
        if time.time() - vu > 120: vu = time.time(); print(f"{(vu - t0) / 60:.0f} min · {B[0]:.0f} parties, {sum(map(len, X))} lignes · {3600 * B[1] / T[0]:.2f} but et {3600 * B[2] / T[0]:.1f} pertes par minute, {100 * T[2] / T[1]:.0f} % de plans", flush=True)
    m, v = np.concatenate([a_ for a_, _ in V]), np.concatenate([b for _, b in V]); X = np.concatenate(X); np.savez_compressed(S + '.npz', X=X, meta=m, V=v); print('SOMME prof', *B.astype(int), *T.astype(int), len(X), f'{time.time() - t0:.0f}', os.path.getsize(S + '.npz') >> 20, 'Mo', flush=True)
if __name__ == '__main__': main()
