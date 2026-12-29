"""Des matchs entiers (2 minutes, engagements compris) où une équipe, ou les deux, cherche des plans avant de jouer (match_montre dans jeu.c) : résultats, et films pour les montrer.
  python3 montre_c.py nom équipeA équipeB plan(10, 11 ou 00) part matchs dossier [budget] [films gardés]      équipe : match-8, ou attaque.json:defense.json ; budget : voir plan_rapide (« 48,1,8,4,2,10,0.01,4 »)
« SOMME nom matchs victoiresA nuls victoiresB butsA butsB pertesA pertesB moments plans secondes »
NOTEUR=fichier-note.json : le professeur juge ses suites avec la note d'une situation ; NOTEM : équipes qui s'en servent (1 : A, 2 : B, 3 : les deux) ; NOTEH : images par suite (72) ; NOTEQ : leur budget (sinon celui de la commande). QUI : qui suit les plans de l'équipe qui a le ballon (1 tous, 2 les partenaires seulement, 3 le porteur seulement). PROPOSE=attaque.json : ce réseau propose une partie des plans (PROPOSEP, 0,5), pour les équipes PROPOSEM (1)."""
import sys, os, time, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from jeu_c import *; from concurrent.futures import ThreadPoolExecutor
nom, a, b, pl, part, n, dos = sys.argv[1:8]; part, n = int(part), int(n); bud = tuple(float(x) for x in (sys.argv[8] if len(sys.argv) > 8 else '48,1,8,4,2,10,0.01,4').split(',')); nf = int(sys.argv[9]) if len(sys.argv) > 9 else 0
J = Jeu(); J.pas = 8; P = os.path.dirname(os.path.abspath(__file__)) + '/poids/'; eq = lambda x: tuple(f(lit(z)) for f, z in zip((J.equipe, J.defense), x.split(':') if ':' in x else (P + x + '-attaque.json', P + x + '-defense.json'))); A, B = eq(a), eq(b); E = os.environ; E.get('NOTEUR') and J.noteur(lit(E['NOTEUR']), int(E.get('NOTEM') or 3), int(E.get('NOTEH') or 72), tuple(float(x) for x in E['NOTEQ'].split(',')) if E.get('NOTEQ') else bud); E.get('PROPOSE') and J.propose(J.equipe(lit(E['PROPOSE'])), float(E.get('PROPOSEP') or .5), int(E.get('PROPOSEM') or 1)); r = J.reglages_match(3, 7200, entier=True, hasard=0, avance=True); T = np.zeros(11); t0 = time.time(); F = []
def un(i): return J.montre(A, B, r, 7000000 + part * 1000 + i, plan=(int(pl[0]), int(pl[1])), budget=bud, qui=int(E.get('QUI') or 1))
with ThreadPoolExecutor(J.C) as pool:
    for i, (f, s) in enumerate(pool.map(un, range(n))):
        T += [1, s[0] > s[1], s[0] == s[1], s[0] < s[1], *s, 0]
        if i < nf: F.append(f.astype(np.float32))
        if i % 8 == 7: print('en cours', nom, *T.astype(int), f'{time.time() - t0:.0f} s', flush=True)
T[10] = time.time() - t0; print('SOMME', nom, *T.astype(int), flush=True); F and np.savez_compressed(f'{dos}/{nom}-{part}.npz', F=np.stack(F))
