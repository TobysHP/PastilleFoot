"""La récolte des plans d'équipe (match_recolte dans jeu.c, 27 décembre 2026) : des parties où l'équipe qui a le ballon essaie des plans dans sa tête, contre des adversaires dont elle ne connaît pas les choix.
  python3 plan_c.py attaque.json defense.json sortie      → sortie.npz : lignes (les choix de chaque joueur), tables (la valeur de chaque plan essayé)
MINUTES ; GRAINE ; DEFS : défenses tirées au sort, séparées par des virgules ; SUIT : part des moments où l'équipe cherche vraiment et suit son plan (0,5) ; DUREE (900 images) ; HASARD (0,8) ; TIRE : part des paquets où les choix hors plan sont tirés au hasard (0,3) ; PLANS (48), TIENT (48), TOUS (24), SEUIL (0,02), SIGMA (2), HORIZON (240)."""
import sys, os, time, json, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from jeu_c import *
E = os.environ; num = lambda k, d: float(E.get(k) or d)
def main():
    fa, fd, S = sys.argv[1:4]; J = Jeu(); J.pas = int(num('PAS', 8)); a = J.equipe(lit(fa)); D = [J.defense(lit(f)) for f in [fd] + [z for z in E.get('DEFS', '').split(',') if z]]; G = int(num('GRAINE', 1)); rng = np.random.default_rng(G); t0 = vu = time.time(); FIN = t0 + 60 * num('MINUTES', 5); g = (300 + G) * 1000000000; X, U, T = [], [], np.zeros(10); k = 0; q = 4 * J.C
    while time.time() < FIN:
        d = [D[0] if rng.random() < 0.4 else D[int(rng.integers(len(D)))] for _ in (0, 1)]; h = int(rng.random() < num('TIRE', 0.3)); h2 = int(rng.random() < 0.5); r = J.reglages_match(3, int(num('DUREE', 900)), entier=False, hasard=num('HASARD', 0.8), ouvert=num('OUVERT', 0), avance=True, tire=(h or h2, h or h2) if h else (h2, h2) if h2 and rng.random() < 0.3 else (0, 0))
        s, x, u = J.recolte((a, d[0]), (a, d[1]), r, g, q, suit=num('SUIT', 0.5), tous_les=num('TOUS', 24), plans=num('PLANS', 48), tient=num('TIENT', 48), seuil=num('SEUIL', 0.02), sigma=num('SIGMA', 2), H=num('HORIZON', 240)); g += q; F = s_fixe(J); x[:, F + 6] += k * q; u[:, 0] += k * q; k += 1; X.append(x); U.append(u.astype(np.float32)); T += s
        if time.time() - vu > 120: vu = time.time(); print(f"{(vu - t0) / 60:.0f} min · {T[0]:.0f} parties, {T[2]:.0f} moments, {T[6]:.0f} recherches, {100 * T[3] / max(1, T[6]):.0f} % donnent un plan · {3600 * T[5] / T[4]:.1f} pertes et {3600 * T[1] / T[4]:.2f} but par minute", flush=True)
    X, U = np.concatenate(X), np.concatenate(U); np.savez_compressed(S + '.npz', X=X.astype(np.float16), meta=X[:, s_fixe(J):s_fixe(J) + 7].astype(np.float32), U=U); print('SOMME recolte', *T.round(1), len(X), flush=True)
def s_fixe(J): return J.LONG - 7 - 176
if __name__ == '__main__': main()
