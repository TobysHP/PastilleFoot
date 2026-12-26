"""Contrôle : le match en C (jeu.c) rejoue-t-il le match du labo (js/match-jeu.js) ?   python3 outils/decision/pareil-match.py attaque.json defense.json [parties]
Mêmes critères que pareil-c.py : écart sur les 100 premières images avec la version exacte, puis mêmes scores moyens avec la version rapide."""
import sys, os, subprocess, tempfile, json, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from jeu_c import Jeu, lit, ICI
A, D = sys.argv[1:3]; n = int(sys.argv[3]) if len(sys.argv) > 3 else 40; X, V = Jeu(exact=True), Jeu(); ax, av = [(J.equipe(lit(A)), J.defense(lit(D))) for J in (X, V)]; ok = True
def labo(N, h, pert=0, av=0):
    f = tempfile.mktemp(); subprocess.check_call(['node', ICI + '/match.js', 'trace', A, D, A, D, str(n), '9600001', f], env={**os.environ, 'N': str(N), 'HASARD': str(h), 'DUREE': '900', 'PERTURBE': str(pert), 'AVANCE': str(av)}); T = np.fromfile(f).reshape(-1, 32); os.remove(f); fin = np.nonzero(T[:, 31])[0]; return [T[a:b + 1] for a, b in zip(np.concatenate([[0], fin[:-1] + 1]), fin)]
def ecart(P, Q): return np.median([np.abs(a[:100, :30] - b[:100, :30]).max() if min(len(a), len(b)) >= 100 else np.abs(a[:min(len(a), len(b)), :30] - b[:min(len(a), len(b)), :30]).max() for a, b in zip(P, Q)])
def tient(P, Q): return np.median([next((i for i in range(min(len(a), len(b))) if np.abs(a[i, :28] - b[i, :28]).max() > 1), min(len(a), len(b))) for a, b in zip(P, Q)])
for N, h, z in ((3, 1, 0), (3, 0, 0), (2, 1, 0), (5, 1, 0), (3, 1, 1), (4, 0, 1)):
    P = labo(N, h, 0, z); r = X.reglages_match(N, 900, False, avance=z); Q = [X.trace_match(ax, ax, r, 9600001 + k, h) for k in range(n)]; e = ecart(P, Q); t, t0 = tient(P, Q), tient(P, labo(N, h, 1e-13, z)); bon = e < 1e-6 and t >= 0.7 * t0; ok &= bon
    print(f"{N} contre {N}, départ {'en plein jeu' if h else 'engagement'}{', receveur en avance' if z else ''} | écart médian {e:.0e} px sur 100 images | moins d'un pixel d'écart pendant {t:.0f} images (le labo avec lui-même, décalé de 1e-13 px : {t0:.0f}) | {'OK' if bon else 'À VOIR'}", flush=True)
b, _ = V.match(av, av, V.reglages_match(3, 7200), 1, 400); j = json.loads(subprocess.check_output(['node', ICI + '/match.js', 'mesure', A, D, A, D, '30', '1'])); print('matchs de 2 minutes, buts par match : rapide', [round(x / b['parties'], 2) for x in b['buts']], 'labo', j['buts'], '| pertes', [round(x / b['parties'], 1) for x in b['pertes']], j['pertes'], '| passes', [round(x / b['parties'], 1) for x in b['passes']], j['passes'])
print('PAREIL' if ok else 'PAS PAREIL'); sys.exit(0 if ok else 1)
