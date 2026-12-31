"""Tourne-t-on en rond (pierre-feuille-ciseaux) ? Chaque attaque joue contre chaque défense ; l'autre moitié des deux équipes est toujours la même (défense et attaque de match-15). Buts marqués par match, avec le jeu en C.
  python3 boucle.py 200 attaque1,attaque2,… défense1,défense2,…      un nombre désigne une version du labo (15 = match-15) ; sinon un préfixe de fichier (calcul/resultats/ligue-5/attaque → …/attaque-attaque.json) ou un fichier .json
JEU=1 : seulement en plein jeu, sans engagement (parties de trente secondes ; buts pour cent parties). Un engagement est presque toujours la même situation : une attaque y apprend une combinaison par cœur contre une défense figée, et cela cache le reste (31 décembre 2026).
Une nouvelle attaque ne doit marquer moins que les précédentes contre aucune défense, au bruit près (règle du 30 décembre 2026)."""
import sys, os, numpy as np
ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, ICI); from jeu_c import Jeu, lit
N, A, D = int(sys.argv[1]), sys.argv[2].split(','), sys.argv[3].split(','); f = lambda x, q: x if x.endswith('.json') else f'{ICI}/poids/match-{x}-{q}.json' if x.isdigit() else f'{x}-{q}.json'
J = Jeu(); J.pas = 8; JEU = os.environ.get('JEU') == '1'; r = J.reglages_match(3, 1800, entier=False, hasard=1, ouvert=.6, avance=True) if JEU else J.reglages_match(3, 7200, avance=True); U = 100 if JEU else 1; a0, d0 = J.equipe(lit(f('15', 'attaque'))), J.defense(lit(f('15', 'defense'))); M = []; V = []; dd = [J.defense(lit(f(x, 'defense'))) for x in D]
print('| attaque \\ défense | ' + ' | '.join(D) + ' |\n|' + '---|' * (len(D) + 1))
for x in A:
    a = J.equipe(lit(f(x, 'attaque'))); L = [J.match((a, d0), (a0, d), r, 640000 + 1000 * j, N)[0]['buts'][0] / N for j, d in enumerate(dd)]; J.libere(a); M.append(L); print(f'| {x} | ' + ' | '.join(f'{U * v:.0f}' if JEU else f'{v:.2f}' for v in L) + ' |', flush=True)
M = np.array(M); e = np.sqrt(np.maximum(M, .05) / N)   # bruit : le nombre de buts d'un match suit à peu près une loi de Poisson
for j, x in enumerate(D):
    i = int(M[:-1, j].argmax()) if len(A) > 1 else 0
    if len(A) > 1 and M[-1, j] < M[i, j] - 2 * np.hypot(e[-1, j], e[i, j]): print(f'- {A[-1]} a désappris quelque chose contre {x} : {U * M[-1, j]:.2f} {"buts pour cent parties" if JEU else "but par match"}, {A[i]} en marquait {U * M[i, j]:.2f}')
