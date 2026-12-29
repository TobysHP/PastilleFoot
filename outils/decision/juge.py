"""Juge plusieurs équipes, avec le jeu en C : l'attaque à pleine vitesse contre des défenses apprises et contre les défenseurs écrits, puis des matchs de deux minutes contre une équipe de référence et contre elle-même.
  DEFS=d1.json,d2.json python3 juge.py n matchs référence=attaque.json:defense.json nom=attaque.json:defense.json[:pas] …      (pas : images entre deux choix, 15 par défaut)"""
import sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from jeu_c import Jeu, lit
n, nm = int(sys.argv[1]), int(sys.argv[2]); E_ = []; J = Jeu(); D = [J.defense(lit(f)) for f in os.environ['DEFS'].split(',') if f]; FF = ('2x1', '3x1', '3x2', '3x3'); L = [(z.split('=')[0], z.split('=')[1].split(':')) for z in sys.argv[3:]]; ref = None; av = (True, True)
ICI = os.path.dirname(os.path.abspath(__file__)) + '/poids/match-'; J.pas = 8; f6 = (J.equipe(lit(ICI + '6-attaque.json')), J.defense(lit(ICI + '6-defense.json'))); d5 = J.defense(lit(ICI + '5-defense.json')); EX = ((dict(xa=-1e9, xd=-300., dmax=350.), dict(xs=50., duree=600)), (dict(xa=100., xd=1e9, dmax=1e9), dict(xs=1e9, duree=720))); BR = [J.banque(f6, f6, J.reglages_match(3, 1800, entier=False, hasard=0.8, ouvert=0.6, avance=True), 9790000, 1600, **a) for a, _ in EX]   # sortir du pressing, marquer : départs pris dans de vrais matchs, défense de référence
print(f"| Équipe | contre {len(D)} défenses apprises : 2x1, 3x1, 3x2, 3x3 | contre les défenseurs écrits | la pire de chaque (3x2) | sortir du pressing, marquer (1 000 moments de match chacun, défense `match-5`) | match contre {L[0][0]} | contre elle-même, par minute |\n|---|---|---|---|---|---|---|")
for nom, f in L:
    J.pas = int(f[2]) if len(f) > 2 else 15; pr = J.pas if ref is None else pr; e, d = J.equipe(lit(f[0])), J.defense(lit(f[1])); ref = ref or (e, d)
    A = {F: [100 * J.joue(e, J.reglages(F, libre=True, D=x, avance=True), 9850001, n)[0]['buts'] / n for x in D] for F in FF}; W = {F: [100 * J.joue(e, J.reglages(F, q, libre=True, avance=True), 9850001, n)[0]['buts'] / n for q in ('fonce', 'recule', 'ligne', 'varie')] for F in FF}
    E_.append((nom, e, d, J.pas))
    o = [(lambda q: 100 * q[1] / q[0])(J.sortie((e, d5), (e, d5), J.reglages_match(3, 1800, entier=False, hasard=0.8, ouvert=0.6, avance=av), x, 9791000, 1000, ordre=True, **k)[0]) for x, (_, k) in zip(BR, EX)]
    b, _ = J.match((e, d), ref, J.reglages_match(3, 7200, avance=av, pas=(J.pas, pr)), 9750000, nm); c, _ = J.match((e, d), (e, d), J.reglages_match(3, 7200, avance=av), 9760000, nm); mi = c['images'] / 3600; v = b['victoires']
    print(f"| {nom} | " + ', '.join(f"{np.mean(A[F]):.1f}" for F in FF) + ' % | ' + ', '.join(f"{np.mean(W[F]):.1f}" for F in FF) + f" % | {min(A['3x2']):.0f} et {min(W['3x2']):.0f} % | {o[0]:.1f} et {o[1]:.1f} % | {v[0]}-{b['nuls']}-{v[1]} ({100 * (v[0] + b['nuls'] / 2) / nm:.1f} %), {b['buts'][0] / nm:.2f} à {b['buts'][1] / nm:.2f} | {sum(c['buts']) / mi:.2f} but, {sum(c['passes']) / mi:.1f} passes, {sum(c['pertes']) / mi:.1f} pertes, mêlée {100 * c['melee'] / c['images']:.0f} %, au calme {100 * sum(c['calme']) / c['images']:.0f} %, {sum(c['frappes']) / mi:.1f} frappes, {sum(c['lances']) / mi:.1f} lancers, {sum(c['degage']) / mi:.1f} dégagements, au ballon d'un coéquipier {100 * c['chez'] / max(1, c['tenu']):.0f} %, partenaire libre {100 * c['solv'] / max(1, c['sol']):.1f} % |", flush=True)
V_ = [z for z in os.environ.get('PANNEAU', '4,8,9,10,11,12').split(',') if z]   # les anciennes versions du match : battre la dernière ne prouve pas un progrès (29 décembre 2026)
if V_:
    J.pas = 8; O = {k: (J.equipe(lit(f'{ICI}{k}-attaque.json')), J.defense(lit(f'{ICI}{k}-defense.json'))) for k in V_}; print()
    for nom, e, d, pa in E_:
        t = []; g = []
        for k, o in O.items(): b, _ = J.match((e, d), o, J.reglages_match(3, 7200, avance=av, pas=(pa, 8)), 9780000, 200); t.append(100 * (b['victoires'][0] + b['nuls'] / 2) / 200); g.append(f"{b['buts'][0] / 200:.2f} à {b['buts'][1] / 200:.2f}")
        print(f"- {nom} contre les anciennes : " + ' ; '.join(f"match-{k} {x:.0f} % ({y})" for k, x, y in zip(O, t, g)) + f" · moyenne {np.mean(t):.1f} %", flush=True)
if len(E_) > 2:   # les équipes entre elles
    print()
    for i in range(1, len(E_)):
        for j in range(i + 1, len(E_)): (na, ea, da, pa), (nb, eb, db, pb) = E_[i], E_[j]; b, _ = J.match((ea, da), (eb, db), J.reglages_match(3, 7200, avance=av, pas=(pa, pb)), 9770000, 2 * nm); v = b['victoires']; print(f"- {na} contre {nb} : {v[0]}-{b['nuls']}-{v[1]} ({50 * (2 * v[0] + b['nuls']) / nm / 2:.1f} %), {b['buts'][0] / nm / 2:.2f} à {b['buts'][1] / nm / 2:.2f}, lancers {b['lances']}", flush=True)
