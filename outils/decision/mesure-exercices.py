"""Mesure une version de l'équipe sur les situations de référence de l'écran des exercices (96 par case, code du labo), et écrit la suite « 2x1fonce=83,… » attendue par equipe-poids-js.js.
  AVANCE=1 PAS=8 python3 outils/decision/mesure-exercices.py poids.json defense.json [PASQ]"""
import sys, os, json, subprocess
from concurrent.futures import ThreadPoolExecutor
ICI = os.path.dirname(os.path.abspath(__file__)); W, D = sys.argv[1:3]; Q = sys.argv[3] if len(sys.argv) > 3 else '15'
def un(z):
    F, s, g = z; env = {**os.environ, 'FORMES': F, 'PASQ': Q}; env.update({'DEFENSE': D} if s == 'reseau' else {'DEF': s}); return json.loads(subprocess.check_output(['node', ICI + '/equipe.js', 'mesure', W, '48', str(g)], env=env))['buts']
L = [(F, s, g) for F in ('2x1', '3x1', '3x2', '3x3') for s in ('fonce', 'recule', 'ligne', 'reseau') for g in (9600000, 9600100)]
with ThreadPoolExecutor(os.cpu_count()) as p: R = list(p.map(un, L))
B = {}
for (F, s, _), b in zip(L, R): B[F + s] = B.get(F + s, 0) + b
print(','.join(f'{k}={v}' for k, v in B.items()))
for F in ('2x1', '3x1', '3x2', '3x3'): print(F.replace('x', ' contre '), ' | '.join(f"{n} {B[F + s]}" for s, n in (('fonce', 'fonce'), ('recule', 'recule'), ('ligne', 'coupe la passe'), ('reseau', 'défense apprise'))), 'sur 96', file=sys.stderr)
