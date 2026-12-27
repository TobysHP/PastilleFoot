"""Écrit js/professeur-donnees.js : les départs d'exercice joués par le professeur d'équipe (match_plan_film dans jeu.c), enregistrés. python3 professeur-js.py sortir=films.pkl marquer=films2.pkl
Un film : { n : images, r : 'sorti', 'but', 'perdu' ou 'temps', d : base64 d'entiers 16 bits, une tranche de 30 nombres toutes les 3 images et à la dernière : ballon et 8 joueurs (x, y, dixièmes de px), porteur (−1 : ballon libre, −2 : perdu), plan suivi, puis pour les 3 joueurs : geste, direction, partenaire visé }."""
import sys, pickle, json, base64, numpy as np, os
O = {}
for z in sys.argv[1:]:
    ex, f = z.split('='); L = []
    for i, t, s in pickle.load(open(f, 'rb')):
        k = list(range(0, len(t), 3)); k += [len(t) - 1] if k[-1] != len(t) - 1 else []; a = np.concatenate([np.round(t[k, :18] * 10), t[k, 18:29]], 1).astype('<i2'); L.append({'n': len(t), 'r': ('sorti' if ex == 'sortir' else 'but') if s[1] else 'perdu' if s[2] or s[3] else 'temps', 'd': base64.b64encode(a.tobytes()).decode()})
    O[ex] = L; print(ex, len(L), 'films, réussis', sum(x['r'] in ('sorti', 'but') for x in L), 'perdus', sum(x['r'] == 'perdu' for x in L))
p = os.path.dirname(os.path.abspath(__file__)) + '/../../js/professeur-donnees.js'; open(p, 'w').write("/* Le professeur d'équipe, enregistré (27 décembre 2026) : la même équipe, mais qui essaie des plans dans sa tête avant de jouer, sans connaître les choix des adversaires. Écrit par outils/decision/professeur-js.py : ne pas le modifier à la main. */\nwindow.PF.professeur = " + json.dumps(O, separators=(',', ':')) + ';\n'); print(os.path.getsize(p) // 1024, 'ko')
