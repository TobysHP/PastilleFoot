"""Des essais de plans d'équipe en masse (match_essais dans jeu.c, 27 décembre 2026), pour qu'un réseau apprenne ce que vaut un plan : python3 essais_c.py attaque.json defense.json sortie     → sortie.npz (m : 9 nombres par moment, en 32 bits ; x : le reste, en 16 bits)
MINUTES ; GRAINE ; DEFS : défenses tirées au sort ; SUIT (0,5) ; DUREE (900) ; HASARD (0,8) ; PLANS (48) ; TIENT (48) ; TOUS (24) ; SIGMA (2) ; HORIZON (240)."""
import sys, os, time, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from jeu_c import *
E = os.environ; num = lambda k, d: float(E.get(k) or d)
def main():
    fa, fd, S = sys.argv[1:4]; J = Jeu(); J.pas = int(num('PAS', 8)); a = J.equipe(lit(fa)); D = [J.defense(lit(f)) for f in [fd] + [z for z in E.get('DEFS', '').split(',') if z]]; G = int(num('GRAINE', 1)); rng = np.random.default_rng(G); t0 = vu = time.time(); FIN = t0 + 60 * num('MINUTES', 5); g = (400 + G) * 1000000000; X, T, k, q = [], np.zeros(5), 0, 8 * J.C
    while time.time() < FIN:
        d = [D[0] if rng.random() < 0.4 else D[int(rng.integers(len(D)))] for _ in (0, 1)]; h = int(rng.random() < 0.3); r = J.reglages_match(3, int(num('DUREE', 900)), entier=False, hasard=num('HASARD', 0.8), avance=True, tire=(h, h)); s, x = J.essais((a, d[0]), (a, d[1]), r, g, q, suit=num('SUIT', 0.5), tous_les=num('TOUS', 24), plans=int(num('PLANS', 48)), tient=num('TIENT', 48), sigma=num('SIGMA', 2), H=num('HORIZON', 240)); g += q; x[:, 0] += k * q; k += 1; X.append((x[:, :9].copy(), x[:, 9:].astype(np.float16))); T += s
        if time.time() - vu > 120: vu = time.time(); print(f"{(vu - t0) / 60:.0f} min · {T[0]:.0f} parties, {T[2]:.0f} moments · {3600 * T[3] / T[1]:.1f} pertes et {3600 * T[4] / T[1]:.2f} but par minute", flush=True)
    np.savez_compressed(S + '.npz', m=np.concatenate([a for a, _ in X]), x=np.concatenate([b for _, b in X])); print('SOMME essais', *T.round(1), flush=True)
if __name__ == '__main__': main()
