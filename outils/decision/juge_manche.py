"""Juge la moyenne d'une manche (manche.yml), avec le jeu en C, pendant que la manche suivante s'entraîne : des matchs de deux minutes contre l'équipe de départ (l'équipe entière, puis son attaque seule et sa défense seule), contre elle-même et contre les anciennes versions du labo.
  python3 juge_manche.py numéro dossier      dossier : famille-attaque.json, famille-defense.json et famille-suivi.txt (dernière ligne de deux machines) ; réglages dans calcul/manches.json ; écrit le tableau sur la sortie
NM (600) : matchs contre le départ ; PANNEAU (4,10,12,13,14) : les anciennes versions, NP (200) matchs chacune"""
import sys, os, json, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from jeu_c import Jeu, lit
c = json.load(open('calcul/manches.json')); N, DOS = int(sys.argv[1]), sys.argv[2]; NM, NP = int(os.environ.get('NM', 600)), int(os.environ.get('NP', 200)); J = Jeu(); J.pas = 8; ICI = os.path.dirname(os.path.abspath(__file__)) + '/poids/match-'; eq = lambda a, d: (J.equipe(lit(a)), J.defense(lit(d))); v_ = lambda k: eq(f'{ICI}{k}-attaque.json', f'{ICI}{k}-defense.json')
RM = J.reglages_match(3, 7200, avance=True); RB = J.reglages_match(3, 1800, entier=False, hasard=.8, ouvert=.6, avance=True); f6 = v_(6); d5 = J.defense(lit(ICI + '5-defense.json')); A0, D0 = eq(c['attaque'], c['defense'])
EX = [(J.banque(f6, f6, RB, 9790000, 1600, **a), k) for a, k in ((dict(xa=-1e9, xd=-300., dmax=350.), dict(xs=50., duree=600)), (dict(xa=100., xd=1e9, dmax=1e9), dict(xs=1e9, duree=720)))]
def duel(x, y, g, n): b, _ = J.match(x, y, RM, g, n); v, u = b['victoires'], b['nuls']; return 100 * (v[0] + u / 2) / n, f"{v[0]}-{u}-{v[1]} ({100 * (v[0] + u / 2) / n:.1f} %), {b['buts'][0] / n:.2f} à {b['buts'][1] / n:.2f}"
RE = J.reglages_match(3, 600, entier=False, hasard=0, avance=True)   # engagements seuls, dix secondes
def seule(x): b, _ = J.match(x, x, RM, 9760000, 400); e_, _ = J.match(x, x, RE, 9765000, 1000); m = b['images'] / 3600; return f"{sum(b['buts']) / 400:.2f} buts par match, {sum(e_['buts']) / 10:.0f} % des engagements finissent en but, {sum(b['passes']) / m:.1f} passes et {sum(b['pertes']) / m:.1f} pertes par minute, mêlée {100 * b['melee'] / b['images']:.1f} %, {sum(b['lances']) / m:.0f} lancers"
def ex(a): return ' et '.join(f"{100 * o[1] / o[0]:.1f}" for b, k in EX for o in [J.sortie((a, d5), (a, d5), RB, b, 9791000, 1000, ordre=True, **k)[0]]) + ' %'
VS = {k: v_(k) for k in os.environ.get('PANNEAU', '4,10,12,13,14').split(',') if k}
def vieux(x): t = [(k, *duel(x, o, 9780000, NP)) for k, o in VS.items()]; return f"{np.mean([z[1] for z in t]):.1f} % : " + ' ; '.join(f"match-{k} {p:.0f} % ({s.split('), ')[1]})" for k, p, s in t)
print(f"# {c['nom']} · manche {N}\n\n| Équipe | contre le départ | son attaque seule (défense du départ) | sa défense seule (attaque du départ) | contre elle-même | sortir du pressing, marquer | contre les anciennes versions |\n|---|---|---|---|---|---|---|", flush=True); F = {}
if N == 1: print(f"| départ | | | | {seule((A0, D0))} | {ex(A0)} | {vieux((A0, D0))} |", flush=True)
ACT = os.environ.get('ACTIVES', '').split() or [f['nom'] for f in c['familles']]   # une famille au repos n'est pas rejugée
for f in [f for f in c['familles'] if f['nom'] in ACT]: n = f['nom']; a, d = F[n] = eq(f'{DOS}/{n}-attaque.json', f'{DOS}/{n}-defense.json'); print(f"| {n} | {duel((a, d), (A0, D0), 9750000, NM)[1]} | {duel((a, D0), (A0, D0), 9751000, NM)[1]} | {duel((A0, d), (A0, D0), 9752000, NM)[1]} | {seule((a, d))} | {ex(a)} | {vieux((a, d))} |", flush=True)
# contre la boucle pierre-feuille-ciseaux : chaque attaque contre chaque défense de la liste, en plein jeu (trente secondes, sans engagement : une combinaison d'engagement apprise par cœur cacherait le reste) ; l'autre moitié des équipes est toujours celle de match-15 ; buts pour cent parties
L_ = {}; [L_.setdefault(x, None) for x in (c['mesure'].split(',') if c.get('mesure') else [x for f in c['familles'] for x in str(f.get('DEFS', '')).split(',') if x and x[0] != '@'])];   # « mesure » dans manches.json : la liste du juge, quand l'entraînement en prend une plus courte
L_ = [(x.split('resultats/')[-1].replace('-defense.json', '').replace('.json', '').replace('outils/decision/poids/', ''), x) for x in L_] + [(x[:-5], f'{DOS}/archive/{x}') for x in sorted(os.listdir(f'{DOS}/archive') if os.path.isdir(f'{DOS}/archive') else [], key=lambda x: (int(x[:-5].split('-')[-1]), x))]
RJ = J.reglages_match(3, 1800, entier=False, hasard=1, ouvert=.6, avance=True); A15, D15 = v_(15); NB = int(os.environ.get('NB', 600))
def boucle(nom, a): t = [(k, 100 * J.match((style(nom, x) if nom in STY else a, D15), (A15, J.defense(lit(x))), RJ, 9740000, NB)[0]['buts'][0] / NB) for k, x in L_]; print(f"- {nom}, buts pour cent parties en plein jeu contre chaque défense : " + ' ; '.join(f'{k} {v:.0f}' for k, v in t) + f" ; moyenne {np.mean([v for _, v in t]):.1f}, les quatre plus dures {np.mean(sorted(v for _, v in t)[:4]):.1f}", flush=True)
# une famille qui a un style par défense (STYLE) est jugée avec le bon style contre chaque défense connue, et avec son style moyen ailleurs
STY = {f['nom']: lit(f"{DOS}/{f['nom']}-styles.json") for f in c['familles'] if os.path.exists(f"{DOS}/{f['nom']}-styles.json")}
def style(n, x):
    e = STY[n].get('@' + x.split('/')[-1][:-5] if '/archive/' in x and x.startswith(DOS) else '/'.join(x[:-5].split('/')[-2:]))
    W = lit(f'{DOS}/{n}-attaque.json'); return J.equipe(W if e is None else {**W, **{k: [W[k][0], [p + q for p, q in zip(W[k][1], e[i * len(W[k][1]):])]] for i, k in enumerate(('h1', 'b_h1'))}})
print()
if L_ and N == 1: boucle('match-16', v_(16)[0]); boucle('départ', A0)
for f in c['familles']:
    if L_ and f['nom'] in ACT and f.get('SCRIPT') != 'defense_c.py': boucle(f['nom'], F[f['nom']][0])
G = [f for f in c['familles'] if f['nom'] in ACT]; P = [(x['nom'], y['nom']) for i, x in enumerate(G) for y in G[i + 1:] if x.get('SCRIPT') == y.get('SCRIPT')]; print()
for x, y in P: b, _ = J.match(F[x], F[y], RJ, 9771000, 2 * NM); print(f"- {x} contre {y} : {duel(F[x], F[y], 9770000, NM)[1]} ; en plein jeu, pour cent parties : {50 * b['buts'][0] / NM:.1f} à {50 * b['buts'][1] / NM:.1f} buts", flush=True)
print('\n```'); [print(f"{f['nom']} :\n" + open(f"{DOS}/{f['nom']}-suivi.txt").read().strip()) for f in G if os.path.exists(f"{DOS}/{f['nom']}-suivi.txt")]; print('```')
