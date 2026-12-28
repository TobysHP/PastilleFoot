"""Écrit js/professeur-matchs.js : des matchs entiers du professeur d'équipe (match_montre dans jeu.c, films de montre_c.py), enregistrés. python3 professeur-matchs-js.py [professeurMatchs2 js/professeur-matchs-2.js] lui=a.npz,b.npz reseau=c.npz,…   lui : professeur contre professeur ; reseau : professeur (rouges) contre « frappe sous pression »
Tous les films donnés sont écrits, dans l'ordre, sans tri. Un film : { s : [buts rouges, buts bleus], n : images, b : [[image, équipe]…] les buts, d : base64 d'entiers 16 bits, une tranche de 33 nombres toutes les 3 images et à la dernière : ballon, 4 rouges et 4 bleus, gardien en dernier (x, y, dixièmes de px), porteur (−1 : ballon libre), plan suivi, puis pour les 4 joueurs de l'équipe qui a le ballon, gardien en dernier : geste, direction, partenaire visé, et cette équipe }."""
import sys, json, base64, numpy as np, os
O = {}; NOM, SORTIE = ('professeurMatchs', 'js/professeur-matchs.js') if '=' in sys.argv[1] else sys.argv[1:3]
for z in [z for z in sys.argv[1:] if '=' in z]:
    cle, L = z.split('='); O[cle] = []
    for f in L.split(','):
        for t in np.load(f)['F']:
            n = len(t); k = list(range(0, n, 3)); k += [n - 1] if k[-1] != n - 1 else []; e = t[:, 18]; a = np.concatenate([np.round(t[k, :18] * 10), t[k, 19:21], t[k, 23:35], e[k, None]], 1).astype('<i2')
            b = [[int(h), j] for j in (0, 1) for h in np.nonzero(np.diff(t[:, 21 + j]) > 0)[0] + 1]; O[cle].append({'s': [int(t[-1, 21]), int(t[-1, 22])], 'n': n, 'b': sorted(b), 'd': base64.b64encode(a.tobytes()).decode()})
    print(cle, len(O[cle]), 'matchs', [x['s'] for x in O[cle]])
p = os.path.dirname(os.path.abspath(__file__)) + '/../../' + SORTIE; open(p, 'w').write("/* Des matchs entiers du professeur d'équipe, enregistrés (28 décembre 2026). Chargé seulement quand on les demande. Écrit par outils/decision/professeur-matchs-js.py : ne pas le modifier à la main. */\nwindow.PF." + NOM + " = " + json.dumps(O, separators=(',', ':')) + ';\n'); print(os.path.getsize(p) // 1024, 'ko')
