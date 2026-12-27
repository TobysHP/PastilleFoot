"""Cherche les neuf réglages du lancer écrit (lance_ici dans jeu.c) : essais au hasard, puis autour des meilleurs. Note : exp(−(écart / 15°)²) × force, décotée de 1,5 % par image, dans de vraies situations de match (match_vises).
  python3 lancer_regle.py attaque.json defense.json minutes"""
import sys, os, json, time, ctypes as ct, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from jeu_c import Jeu, lit; from lancer_c import phrase
J = Jeu(); J.pas = 8; T = (J.equipe(lit(sys.argv[1])), J.defense(lit(sys.argv[2]))); FIN = time.time() + 60 * float(sys.argv[3]); r = J.reglages_match(3, 3600, avance=True); rng = np.random.default_rng(0); BAS = np.array([26.2, 20, 0, 0.02, 0, 3, 5, 30, 45.]); HAUT = np.array([36, 180, 12, 0.6, 2.5, 20, 60, 110, 150.]); D = np.array([27.5, 90, 4, 0.2, 1, 12, 25, 45, 98.])
def note(p, g, n=16): J.L.jeu_reglages_lancer(np.array(p, np.float64).ctypes.data_as(ct.c_void_p)); b, _ = J.vises(T, T, r, g, n, tous_les=30.); return b, b[2] / b[0] * 0.985 ** (b[4] / max(1, b[1]))
L = [(note(D, 9796000)[1], D)]; print('départ', phrase(note(D, 9796000, 80)[0]), flush=True); k = 0; vu = time.time()
while time.time() < FIN:
    k += 1; best = [p for _, p in sorted(L, key=lambda z: -z[0])[:8]]; s = max(0.05, 0.3 * 0.985 ** k)
    p = BAS + rng.random(9) * (HAUT - BAS) if k < 60 or rng.random() < 0.08 else np.clip(best[int(rng.integers(len(best)))] + s * (HAUT - BAS) * rng.standard_normal(9) * (rng.random(9) < 0.5), BAS, HAUT); L.append((note(p, 700000 + 100 * (k % 5))[1], p))
    if time.time() - vu > 60: vu = time.time(); print(k, 'réglages essayés ; meilleur', round(max(x for x, _ in L), 3), flush=True)
F = sorted(((note(p, 9797000, 60)[1], p) for _, p in sorted(L, key=lambda z: -z[0])[:12]), key=lambda z: -z[0]); p = F[0][1]; print('retenu', [round(float(x), 3) for x in p], phrase(note(p, 9796000, 80)[0]))
