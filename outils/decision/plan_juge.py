"""Juge les élèves des plans d'équipe, seuls (sans plan), avec le jeu en C : python3 plan_juge.py matchs choix.txt base=attaque.json:defense.json nom=attaque.json:defense.json …
ADVERSAIRES : autres équipes, « nom=attaque:defense » séparées par des espaces. Écrit dans choix.txt le nom de l'équipe qui a la meilleure moyenne contre la base et les adversaires (la base compte 50 contre elle-même)."""
import sys, os, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from jeu_c import *
nm = int(sys.argv[1]); J = Jeu(); J.pas = 8; P = os.path.dirname(os.path.abspath(__file__)) + '/poids/match-'; ouvre = lambda z: (z.split('=')[0], tuple(f(lit(x)) for f, x in zip((J.equipe, J.defense), z.split('=')[1].split(':')[:2]))); L = [ouvre(z) for z in sys.argv[3:]]; AD = [ouvre(z) for z in os.environ.get('ADVERSAIRES', '').split() if z]
f6 = (J.equipe(lit(P + '6-attaque.json')), J.defense(lit(P + '6-defense.json'))); d5 = J.defense(lit(P + '5-defense.json')); rb = J.reglages_match(3, 1800, entier=False, hasard=0.8, ouvert=0.6, avance=True); EX = [(J.banque(f6, f6, rb, 9790000, 1600, **a), k) for a, k in ((dict(xa=-1e9, xd=-300., dmax=350.), dict(xs=50., duree=600)), (dict(xa=100., xd=1e9, dmax=1e9), dict(xs=1e9, duree=720)))]
print('| Équipe | sortir du pressing : réussis, perdus | marquer : réussis, perdus | ' + ' | '.join(f'contre {n} ({nm} matchs)' for n, _ in L[:1] + AD) + ' | contre elle-même, par minute |\n|---|---|---|' + '---|' * (len(AD) + 2)); R = {}
for i, (nom, e) in enumerate(L):
    o = [J.sortie((e[0], d5), (e[0], d5), rb, b, 9791000, 1000, ordre=True, **k)[0] for b, k in EX]; t = []; S = []
    for j, (_, x) in enumerate(L[:1] + AD):
        if i == 0 and j == 0: t.append('50'); S.append(50.); continue
        b, _ = J.match(e, x, J.reglages_match(3, 7200, avance=True), 9750000, nm); v = b['victoires']; S.append(100 * (v[0] + b['nuls'] / 2) / nm); t.append(f"{S[-1]:.1f} % ({v[0]}-{b['nuls']}-{v[1]}), {b['buts'][0] / nm:.2f} à {b['buts'][1] / nm:.2f}")
    c, _ = J.match(e, e, J.reglages_match(3, 7200, avance=True), 9760000, nm // 2); mi = c['images'] / 3600; R[nom] = np.mean(S)
    print(f"| {nom} | {o[0][1] / 10:.1f}, {o[0][2] / 10:.0f} % | {o[1][1] / 10:.1f}, {o[1][2] / 10:.0f} % | " + ' | '.join(t) + f" | {sum(c['buts']) / mi:.2f} but, {sum(c['passes']) / mi:.1f} passes, {sum(c['pertes']) / mi:.1f} pertes, {sum(c['frappes']) / mi:.1f} frappes, {sum(c['lances']) / mi:.1f} lancers, au calme {100 * sum(c['calme']) / c['images']:.0f} %, au ballon d'un coéquipier {100 * c['chez'] / max(1, c['tenu']):.0f} %, partenaire libre {100 * c['solv'] / max(1, c['sol']):.1f} % |", flush=True)
b = max(R, key=R.get); print('\nmoyennes :', {k: round(float(v), 1) for k, v in R.items()}, '; gardé :', b); open(sys.argv[2], 'w').write(b)
