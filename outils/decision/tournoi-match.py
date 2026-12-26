"""Tournoi : toutes les équipes d'un dossier de résultats se rencontrent, en C (le verdict final se joue avec le code du labo, match.js).
  python3 tournoi-match.py calcul/resultats/match-1 matchs_par_paire [N] [nom=attaque.json:defense.json …]      AVANCE=nom1,nom2 ou « tous » : équipes dont le receveur choisit dès que la passe part ; SANS=noms à laisser de côté
Une victoire compte 1, un nul 0,5."""
import sys, os, glob, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from jeu_c import Jeu, lit
d, n = sys.argv[1], int(sys.argv[2]); N = int(sys.argv[3]) if len(sys.argv) > 3 else 3; sans = os.environ.get('SANS', '').split(','); av = os.environ.get('AVANCE', '').split(','); J = Jeu()
F = {f.split('/')[-1][:-13]: (f, f[:-13] + '-defense.json') for f in sorted(glob.glob(d + '/*-attaque.json'))}; F = {k: v for k, v in F.items() if k not in sans}; F.update({z.split('=')[0]: tuple(z.split('=')[1].split(':')) for z in sys.argv[4:]}); E = {k: (J.equipe(lit(a)), J.defense(lit(b))) for k, (a, b) in F.items()}; L = list(E); m = len(L); P = np.full((m, m), np.nan); B = np.zeros((m, 2)); muet = lambda k: k.startswith('muet'); avance = lambda k: 'tous' in av or k in av
for i in range(m):
    for j in range(i + 1, m):   # moitié des matchs dans chaque sens ; une équipe « muette » impose le silence aux deux camps de sa mesure, faute de réglage par équipe
        r = J.reglages_match(N, 7200, muet=muet(L[i]) and muet(L[j]), muetq=muet(L[i]) and muet(L[j]), avance=(avance(L[i]), avance(L[j]))); b, _ = J.match(E[L[i]], E[L[j]], r, 9750000, n); p = (b['victoires'][0] + b['nuls'] / 2) / n; P[i, j], P[j, i] = p, 1 - p; B[i] += [b['buts'][0] / n, b['buts'][1] / n]; B[j] += [b['buts'][1] / n, b['buts'][0] / n]
print(f"{N} contre {N}, {n} matchs de deux minutes par paire"); 
for i in np.argsort(-np.nanmean(P, 1)): b, _ = J.match(E[L[i]], E[L[i]], J.reglages_match(N, 7200, muet=muet(L[i]), muetq=muet(L[i]), avance=avance(L[i])), 9760000, n); mi = b['images'] / 3600; print(f"{L[i]:14s} {100 * np.nanmean(P[i]):5.1f} % · buts {B[i, 0] / (m - 1):.2f} à {B[i, 1] / (m - 1):.2f} · contre elle-même, par minute : {sum(b['buts']) / mi:.2f} buts, {sum(b['passes']) / mi:.1f} passes, {sum(b['pertes']) / mi:.1f} pertes · pire adversaire : {L[int(np.nanargmin(P[i]))]} ({100 * np.nanmin(P[i]):.0f} %)")
