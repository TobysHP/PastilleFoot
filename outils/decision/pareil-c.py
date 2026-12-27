"""Contrôle : le jeu en C (jeu.c) rejoue-t-il les parties du labo (js/equipe-jeu.js) ?   python3 outils/decision/pareil-c.py poids.json [parties [defense.json]]
Le jeu est chaotique : le labo comparé à lui-même, ballon décalé de 1e-13 px au départ, ne finit pareil que deux ou trois parties sur quatre. Le critère est donc relatif.
1. version exacte (double précision, même ordre de calcul) : sur les 100 premières images, écart médian sous 1e-6 px ; et des fins identiques au moins aussi souvent que le labo avec lui-même, à 8 points près, ou deux écarts-types si peu de parties ;
2. version rapide (celle de l'entraînement) : même taux de réussite que le labo, à deux écarts-types près."""
import sys, os, subprocess, tempfile, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from jeu_c import Jeu, lit, ICI
W = sys.argv[1]; n = int(sys.argv[2]) if len(sys.argv) > 2 else 150; N = lit(W); so = len(N['sans'][1]); X, V = Jeu(exact=True), Jeu(); ex, ev = X.equipe(N), V.equipe(N); ok = True; Q = sys.argv[3] if len(sys.argv) > 3 else None; dx, dv = (X.defense(lit(Q)), V.defense(lit(Q))) if Q else (None, None)
def labo(F, D, li, mu, av, pas, pert=0):
    f = tempfile.mktemp(); env = {**os.environ, 'FORMES': F, 'DEF': D, 'LIBRE': str(li), 'PERTURBE': str(pert), 'AVANCE': str(av), 'PAS': str(pas), 'PASQ': str(pas)}; env.pop('NIVEAU', None); env.pop('MUET', None); env.pop('DEFENSE', None)
    if D == 'reseau': env['DEFENSE'] = Q
    if mu: env['MUET'] = '1'
    subprocess.check_call(['node', ICI + '/gestes-c.js', 'trace', W, f, '9600001', str(n)], env=env); T = np.fromfile(f).reshape(-1, 32); os.remove(f); fin = np.nonzero(T[:, 31])[0]; return [T[a:b + 1] for a, b in zip(np.concatenate([[0], fin[:-1] + 1]), fin)]
def compare(A, B): return np.mean([len(a) == len(b) and a[-1, 31] == b[-1, 31] for a, b in zip(A, B)]), np.median([np.abs(a[:100, :30] - b[:100, :30]).max() if min(len(a), len(b)) >= 100 else np.abs(a[:min(len(a), len(b)), :30] - b[:min(len(a), len(b)), :30]).max() for a, b in zip(A, B)])
for F, D, li, mu, av, pas in [('2x1', 'fonce', 0, 0, 0, 15), ('3x2', 'varie', 0, 0, 0, 15), ('3x1', 'ligne', 0, 1, 0, 15), ('2x1', 'recule', 1, 0, 0, 15), ('3x2', 'varie', 1, 0, 1, 15), ('2x1,3x1,3x2', 'melange', 1, 0, 1, 8)] + [('3x2', 'reseau', 1, 0, 1, 15), ('3x3,2x1,5x5', 'reseau', 1, 0, 1, 8)] * bool(Q):
    if li and so < 10: continue
    k_ = dict(avance=bool(av), pas=pas); A = labo(F, D, li, mu, av, pas); r = X.reglages(F, D, li, mu, D=dx if D == 'reseau' else None, **k_); m, e = compare(A, [X.trace(ex, r, 9600001 + k) for k in range(n)]); m0, _ = compare(A, labo(F, D, li, mu, av, pas, 1e-13)); b, _ = V.joue(ev, V.reglages(F, D, li, mu, D=dv if D == 'reseau' else None, **k_), 9600001, n * 20); p, q = np.mean([a[-1, 31] == 1 for a in A]), b['buts'] / b['parties']; et = (q * (1 - q) / n) ** 0.5 + 1e-3
    bon = e < 1e-6 and m >= m0 - max(0.08, 2 * (2 * m0 * (1 - m0) / n) ** 0.5) and abs(p - q) < 2.5 * et; ok &= bon; print(f"{F:12s} {D:8s} libre={li} muet={mu} avance={av} rythme={pas} | exacte : écart médian {e:.0e} px sur 100 images, fins identiques {100 * m:.0f} % (le labo avec lui-même : {100 * m0:.0f} %) | rapide : {100 * q:.1f} % de buts sur {n * 20}, labo {100 * p:.1f} % sur {n} | {'OK' if bon else 'À VOIR'}", flush=True)
print('PAREIL' if ok else 'PAS PAREIL'); sys.exit(0 if ok else 1)
