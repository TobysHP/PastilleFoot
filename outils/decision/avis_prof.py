"""La récolte des avis du professeur (29 décembre 2026) : à une part des moments de choix d'une équipe qui a le ballon, chaque option d'un joueur est simulée, tenue TIENT images, et jugée par la note d'une situation (match_avis_note dans jeu.c). Pour apprendre quelles options valent mieux que celle du réseau (avis_apprend.py).
  python3 avis_prof.py attaque.json defense.json sortie      → sortie.npz : X (demi-précision), q (option préférée du réseau, avec le ballon, partie, ce que vaut la suite habituelle, la note du moment), A et B (valeur de chaque option sur chaque moitié des suites, dans l'ordre des options), n (nombre d'options)
MINUTES ; GRAINE ; DEFS : défenses en plus, séparées par des virgules ; NOTEUR=fichier-note.json ; NOTEH (72 images) ; PORTE (0,4 : part du porteur) ; SUITES (2 par option) ; SIGMA (12 px : décalage des places, pour que l'avis vaille pour les situations voisines) ; TIENT (24 images) ; PART (0,1 des moments) ; DUREE (900 images par partie)."""
import sys, os, time, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from jeu_c import *
E = os.environ; num = lambda k, d: float(E.get(k) or d); NQ = 36
def main():
    fa, fd, S = sys.argv[1:4]; J = Jeu(); J.pas = 8; a = J.equipe(lit(fa)); D = [J.defense(lit(f)) for f in [fd] + [z for z in E.get('DEFS', '').split(',') if z]]; G = int(num('GRAINE', 1)); rng = np.random.default_rng(G); t0 = vu = time.time(); FIN = t0 + 60 * num('MINUTES', 5); g = (900 + G) * 1000000000; J.noteur(lit(E['NOTEUR']), 3, num('NOTEH', 72)); LG = J.L.jeu_long(); FX = LG - 7 - 176; r2 = J.reglages_match(3, 7200, avance=True); L = []; k = 0; ng = 40 * J.C
    while time.time() < FIN:
        d, x = D[int(rng.integers(len(D)))], D[int(rng.integers(len(D)))]; r = J.reglages_match(3, int(num('DUREE', 900)), entier=False, hasard=.8, ouvert=.6, avance=True, tire=(1, 0)); Z = J.avis_note((a, d), (a, x), r, r2, g, ng, part=num('PART', .1), porte=num('PORTE', .4), tient=int(num('TIENT', 24)), m=int(num('SUITES', 2)), sigma=num('SIGMA', 12)); g += ng
        L.append((np.concatenate([Z[:, :FX + 2], Z[:, FX + 7:LG]], 1).astype(np.float16), np.stack([Z[:, 1], Z[:, 0], Z[:, FX + 6] + k, Z[:, FX + 2], Z[:, FX + 3]], 1).astype(np.float32), Z[:, LG + 1:LG + 1 + NQ].astype(np.float16), Z[:, LG + 1 + NQ:LG + 1 + 2 * NQ].astype(np.float16), Z[:, LG].astype(np.int16))); k += ng
        if time.time() - vu > 120: vu = time.time(); print(f"{(vu - t0) / 60:.0f} min · {k} parties, {sum(len(z[0]) for z in L)} avis", flush=True)
    X, q, A, B, n = (np.concatenate(z) for z in zip(*L)); np.savez_compressed(S + '.npz', X=X, q=q, A=A, B=B, n=n); print('SOMME avis', k, len(X), f'{time.time() - t0:.0f}', os.path.getsize(S + '.npz') >> 20, 'Mo', flush=True)
if __name__ == '__main__': main()
