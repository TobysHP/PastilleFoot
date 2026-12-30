"""Le jeu en équipe en C (outils/decision/jeu.c), vu de Python : compilation, réseaux de gestes, poids de l'équipe, parties sur plusieurs cœurs. Réservé à l'entraînement ; le labo (JavaScript) reste la référence."""
import ctypes as ct, json, os, platform, subprocess, tempfile, numpy as np
from concurrent.futures import ThreadPoolExecutor
ICI = os.path.dirname(os.path.abspath(__file__)); CLES = ['t1', 't2', 'o1', 'o2', 'h1', 'h2', 'port', 'sans', 'p1', 'p2']; SANS = ['b_t1', 'b_t2', 'b_o1', 'b_o2', 'b_h1', 'b_h2']; LANCE = ['l1', 'l2', 'l3']; DEFS = {'fonce': 0, 'recule': 1, 'ligne': 2, 'melange': 3, 'varie': 4, 'reseau': 5}
class Reglages(ct.Structure): _fields_ = [('nf', ct.c_int), ('na', ct.c_int * 16), ('nd', ct.c_int * 16), ('defe', ct.c_int), ('libre', ct.c_int), ('muet', ct.c_int), ('tirage', ct.c_int), ('dedit', ct.c_double), ('choc', ct.c_double), ('acc', ct.c_double), ('kick', ct.c_double), ('D', ct.c_void_p), ('garde', ct.c_int), ('muetq', ct.c_int), ('gagne', ct.c_double), ('tirageq', ct.c_int), ('vite', ct.c_double), ('rate', ct.c_double), ('avance', ct.c_int), ('pas', ct.c_int), ('pasq', ct.c_int), ('laisse', ct.c_double), ('offre', ct.c_double)]
CHAMPS = ['parties', 'buts', 'perdus', 'arrets', 'temps', 'passes', 'avecPasse', 'img', 'demi', 'courses', 'contacts', 'avecContact', 'lignes', 'trop', 'coursesq', 'demiq', 'contactsq', 'avecContactq']
class Bilan(ct.Structure): _fields_ = [(c, ct.c_int64) for c in CHAMPS]
class ReglagesM(ct.Structure): _fields_ = [('n', ct.c_int), ('duree', ct.c_int), ('entier', ct.c_int), ('muet', ct.c_int), ('muetq', ct.c_int), ('tire', ct.c_int * 2), ('garde', ct.c_int * 2), ('hasard', ct.c_double), ('dedit', ct.c_double), ('choc', ct.c_double), ('acc', ct.c_double), ('kick', ct.c_double), ('but', ct.c_double), ('vite', ct.c_double), ('avance', ct.c_int * 2), ('ouvert', ct.c_double), ('pas', ct.c_int * 2), ('calme', ct.c_double), ('loin', ct.c_double), ('laisse', ct.c_double), ('offre', ct.c_double), ('duel', ct.c_double)]
CHAMPSM = [('parties', 1), ('images', 1), ('buts', 2), ('victoires', 2), ('nuls', 1), ('passes', 2), ('pertes', 2), ('contacts', 2), ('possession', 1), ('demi', 1), ('courses', 1), ('demiq', 1), ('coursesq', 1), ('lignes', 1), ('trop', 1), ('calme', 2), ('melee', 1), ('frappes', 2), ('degage', 2), ('lances', 2), ('tenu', 1), ('chez', 1), ('sol', 1), ('solv', 1)]
class BilanM(ct.Structure): _fields_ = [(c, ct.c_int64 if k == 1 else ct.c_int64 * 2) for c, k in CHAMPSM]
class Cerveaux(ct.Structure): _fields_ = [('E', ct.c_void_p * 2), ('D', ct.c_void_p * 2), ('X', ct.c_void_p * 2)]
def cerveaux(A, B):
    """une équipe : (attaque, défense), ou (attaque, défense, spécialiste de la sortie du pressing) : voir « équipe à relais » dans jeu.c"""
    C = Cerveaux(); C.E[0], C.E[1], C.D[0], C.D[1] = A[0], B[0], A[1], B[1]; C.X[0], C.X[1] = (A[2] if len(A) > 2 else None), (B[2] if len(B) > 2 else None); return C
class BilanG(ct.Structure): _fields_ = [('parties', ct.c_int64), ('buts', ct.c_int64), ('perdus', ct.c_int64)] + [(c, ct.c_int64 * 5) for c in ('essais', 'reussis', 'rates', 'coupes', 'images')]
NOMSG = ['conduite', 'passe', 'pression', 'finition', 'lancer']
def sigmas25(sig): x = np.full(25, 1e-9); y = np.asarray(sig, np.float64).ravel(); x[:len(y)] = y; return x
class Jeu:
    def __init__(s, exact=False, niveau=100, coeurs=None):
        d = tempfile.mkdtemp(prefix='jeu-'); so = d + '/jeu.so'; opt = ['-O2', '-DEXACT', '-ffp-contract=off'] if exact else ['-O3', '-mcpu=native' if platform.machine() in ('arm64', 'aarch64') else '-march=native']; subprocess.check_call(['gcc', *opt, '-shared', '-fPIC', '-o', so, ICI + '/jeu.c', '-lm'])
        L = s.L = ct.CDLL(so); P = ct.POINTER(ct.c_double); L.jeu_geste.argtypes = [ct.c_int, ct.c_int, ct.POINTER(ct.c_int), P]; L.equipe_de.argtypes = [P] + [ct.c_int] * 8; L.equipe_de.restype = ct.c_void_p; L.defense_de.argtypes = [P, ct.c_int, ct.c_int, ct.c_int]; L.defense_de.restype = ct.c_void_p; L.equipe_libere.argtypes = [ct.c_void_p]
        L.jeu_joue.argtypes = [ct.c_void_p, ct.POINTER(Reglages), ct.c_int64, ct.c_int, ct.c_void_p, ct.c_int64, ct.POINTER(Bilan)]; L.jeu_joue.restype = ct.c_int64; L.jeu_trace.argtypes = [ct.c_void_p, ct.POINTER(Reglages), ct.c_int64, P, ct.c_int]
        G = json.loads(subprocess.check_output(['node', ICI + '/gestes-c.js', str(niveau)])); s.acc, s.kick = G['acc'], G['kick']; assert abs(G['attaquant'][0] - 0.11) < 1e-12 and G['attaquant'][1] == 6
        s.gestes = {}
        for q, g in enumerate(G['gestes']):
            if g: s.geste(q, g['tailles'], g['theta'])
        s.LONG = L.jeu_long(); s.pas = 15;   # images entre deux choix, si les réglages ne le disent pas
        L.jeu_physique.argtypes = [ct.c_double, ct.c_double]; s.C = coeurs or os.cpu_count(); s.pool = ThreadPoolExecutor(s.C); s.tampons = {}
    def physique(s, garde=0.99, frappe=6.):
        """essais seulement : part de sa vitesse que le ballon garde à chaque image, frappe la plus forte (le labo joue 0,99 et 6)"""
        s.L.jeu_physique(garde, frappe); s.kick = frappe
    def geste(s, q, tailles, theta):
        """remplace le réseau du geste q (0 conduite, 1 passe, 2 passe sous pression, 3 finition), pour toutes les parties qui suivent"""
        t = np.array(tailles, np.int32); th = np.array(theta, np.float64); s.L.jeu_geste(q, len(t), t.ctypes.data_as(ct.POINTER(ct.c_int)), th.ctypes.data_as(ct.POINTER(ct.c_double))); s.gestes[NOMSG[q]] = {'tailles': [int(x) for x in t], 'theta': th}
    def joue_gestes(s, e, r, sig, g0, n, gam=0.99):
        """n parties où les gestes sont joués avec un peu de hasard (sig : 4 × 5 écarts-types). Renvoie le bilan et les lignes, une par image du porteur"""
        s.L.jeu_gestes.argtypes = [ct.c_void_p, ct.POINTER(Reglages), ct.POINTER(ct.c_double), ct.c_double, ct.c_int64, ct.c_int, ct.c_void_p, ct.c_int64, ct.POINTER(BilanG)]; s.L.jeu_gestes.restype = ct.c_int64; LG = s.L.jeu_long_geste(); S = sigmas25(sig); q = max(1, -(-n // (s.C * 4))); L = [(g0 + i, min(q, n - i)) for i in range(0, n, q)]
        def un(z):
            m = z[1] * 600
            while True:
                b = BilanG(); t = np.empty((m, LG), np.float32); k = s.L.jeu_gestes(e, ct.byref(r), S.ctypes.data_as(ct.POINTER(ct.c_double)), gam, z[0], z[1], t.ctypes.data, m, ct.byref(b))
                if k >= 0: return b, t[:k].copy()
                m *= 2
        R = list(s.pool.map(un, L)); B = {c: sum(getattr(b, c) for b, _ in R) for c in ('parties', 'buts', 'perdus')}; B.update({c: [sum(getattr(b, c)[k] for b, _ in R) for k in range(5)] for c in ('essais', 'reussis', 'rates', 'coupes', 'images')}); return B, np.concatenate([a for _, a in R])
    def equipe(s, N):
        """N : dictionnaire {couche: (poids, biais)} (listes ou tableaux), les noms du fichier de poids"""
        deux, lance = 'b_h1' in N, 'l1' in N; plat = np.concatenate([np.concatenate([np.asarray(N[k][0], np.float64).ravel(), np.asarray(N[k][1], np.float64).ravel()]) for k in CLES + (SANS if deux else []) + (LANCE if lance else [])]); D1, D2 = len(N['t1'][1]), len(N['h1'][1]); return s.L.equipe_de(plat.ctypes.data_as(ct.POINTER(ct.c_double)), int(deux), len(N['sans'][1]), D1, D2, np.size(N['h1'][0]) // D2 - 2 * D1, np.size(N['t1'][0]) // D1, len(N['port'][1]), int(lance))
    def defense(s, N):
        """réseau de la défense : t1 à h2, puis sans (10 sorties)"""
        plat = np.concatenate([np.concatenate([np.asarray(N[k][0], np.float64).ravel(), np.asarray(N[k][1], np.float64).ravel()]) for k in CLES[:6] + ['sans']]); return s.L.defense_de(plat.ctypes.data_as(ct.POINTER(ct.c_double)), len(N['sans'][1]), len(N['t1'][1]), len(N['h1'][1]))
    def libere(s, e): s.L.equipe_libere(e)
    def noteur(s, N, equipes=3, H=72, budget=(48, 1, 8, 4, 2, 10, 0.01, 4)):
        """donne au professeur une note de situation (prof_apprend.py, SUIVANT=1 : fichier -note.json) ; None : sans. equipes : 1, 2 ou 3, celles qui s'en servent ; H : images par suite ; budget : comme celui du professeur rapide"""
        if N is None: s.L.match_noteur(None, 0, 0, None); return
        plat = np.concatenate([np.concatenate([np.asarray(N[k][0], np.float64).ravel(), np.asarray(N[k][1], np.float64).ravel()]) for k in CLES[:6] + ['v']]); s.L.note_de.restype = ct.c_void_p; s.L.match_noteur(ct.c_void_p(s.L.note_de(plat.ctypes.data_as(ct.POINTER(ct.c_double)), len(N['t1'][1]), len(N['h1'][1]))), equipes, int(H), (ct.c_double * 8)(*budget))
    def noteur2(s, N):
        """la correction de la note (même forme), ajoutée à elle partout où le jeu en C s'en sert ; None : sans"""
        s.L.match_noteur2.argtypes = [ct.c_void_p]; s.L.note_de.restype = ct.c_void_p; e = getattr(s, 'n2', None)
        if N is not None: plat = np.concatenate([np.concatenate([np.asarray(N[k][0], np.float64).ravel(), np.asarray(N[k][1], np.float64).ravel()]) for k in CLES[:6] + ['v']]); s.n2 = ct.c_void_p(s.L.note_de(plat.ctypes.data_as(ct.POINTER(ct.c_double)), len(N['t1'][1]), len(N['h1'][1]))); s.L.match_noteur2(s.n2)
        else: s.n2 = None; s.L.match_noteur2(None)
        if e: s.L.equipe_libere(e)
    def propose(s, e, part=.5, equipes=3): s.L.match_propose.argtypes = [ct.c_void_p, ct.c_double, ct.c_int]; s.L.match_propose(e, part, equipes)   # e : une équipe (attaque) dont les choix sont proposés au professeur rapide ; None : sans
    def reglages(s, formes='2x1', defe='fonce', libre=False, muet=False, tirage=False, dedit=0., choc=0., D=None, garde=0, muetq=False, gagne=0., tirageq=None, vite=1., rate=0., avance=False, pas=None, pasq=None, laisse=0., offre=0.):
        """D : réseau de la défense (defe devient « reseau ») ; garde : choix gardés, 0 l'attaque, 1 les deux, 2 la défense"""
        r = Reglages(); F = [tuple(map(int, f.split('x'))) for f in formes.split(',')]; r.nf = len(F)
        for i, (a, b) in enumerate(F): r.na[i], r.nd[i] = a, b
        r.defe, r.libre, r.muet, r.tirage, r.dedit, r.choc, r.acc, r.kick = DEFS[defe], int(libre), int(muet), int(tirage), dedit, choc, s.acc, s.kick
        r.garde, r.muetq, r.gagne, r.tirageq = garde, int(muetq), gagne, int(tirage if tirageq is None else tirageq); r.vite, r.rate, r.avance, r.pas, r.pasq, r.laisse, r.offre = vite, rate, int(avance), pas or s.pas, pasq or pas or s.pas, laisse, offre   # vite, rate : handicaps de la défense apprise, à l'entraînement (vitesse, part de choix au hasard) ; tirage, tirageq : l'attaque, la défense tire ses choix au hasard selon ses préférences (sinon, son préféré)
        if D: r.D, r.defe = D, DEFS['reseau']
        return r
    def joue(s, e, r, g0, n, garde=False, paquet=None):
        """n parties à partir de la graine g0, réparties sur les cœurs. Renvoie le bilan et, si garde, les choix (un tableau par paquet)"""
        q = paquet or max(1, -(-n // (s.C * 4))); L = [(g0 + i, min(q, n - i)) for i in range(0, n, q)]
        def un(z):
            b = Bilan()
            if not garde: s.L.jeu_joue(e, ct.byref(r), z[0], z[1], None, 0, ct.byref(b)); return b, None
            m = z[1] * 400; 
            while True:
                t = np.empty((m, s.LONG), np.float32); k = s.L.jeu_joue(e, ct.byref(r), z[0], z[1], t.ctypes.data, m, ct.byref(b))
                if k >= 0: return b, t[:k].copy()
                m *= 2
        R = list(s.pool.map(un, L)); B = {c: sum(getattr(b, c) for b, _ in R) for c in CHAMPS}; return B, [a for _, a in R] if garde else None
    def professeur(s, e, r, g0, n):
        """plafond : à chaque décision, toutes les options sont simulées jusqu'au bout (il connaît d'avance les défenseurs)"""
        s.L.jeu_prof.argtypes = [ct.c_void_p, ct.POINTER(Reglages), ct.c_int64, ct.c_int, ct.POINTER(Bilan)]; s.L.jeu_prof.restype = ct.c_int64
        def un(g): b = Bilan(); k = s.L.jeu_prof(e, ct.byref(r), g, min(4, g0 + n - g), ct.byref(b)); return b, k
        R = list(s.pool.map(un, range(g0, g0 + n, 4))); B = {c: sum(getattr(b, c) for b, _ in R) for c in CHAMPS}; B['essais'] = sum(k for _, k in R); return B
    def juste(s, e, r, g0, n, m=6, sigma=3.):
        """plafond honnête : comme le professeur, mais chaque option est jugée sur m suites légèrement décalées"""
        s.L.jeu_juste.argtypes = [ct.c_void_p, ct.POINTER(Reglages), ct.c_int64, ct.c_int, ct.c_int, ct.c_double, ct.POINTER(Bilan)]; s.L.jeu_juste.restype = ct.c_int64
        def un(g): b = Bilan(); k = s.L.jeu_juste(e, ct.byref(r), g, 1, m, sigma, ct.byref(b)); return b, k
        R = list(s.pool.map(un, range(g0, g0 + n))); B = {c: sum(getattr(b, c) for b, _ in R) for c in CHAMPS}; B['essais'] = sum(k for _, k in R); return B
    def avis(s, e, r, g0, n, m=6, sigma=3., part=0.15, porte=0.5, paquet=None):
        """l'avis du simulateur : à une part des décisions, toutes les options d'un joueur sont simulées m fois. Renvoie le bilan et les lignes (LONG, nombre d'options, 36 valeurs, 36 valeurs)"""
        s.L.jeu_avis.argtypes = [ct.c_void_p, ct.POINTER(Reglages), ct.c_int64, ct.c_int, ct.c_int, ct.c_double, ct.c_double, ct.c_double, ct.c_void_p, ct.c_int64, ct.POINTER(Bilan)]; s.L.jeu_avis.restype = ct.c_int64; LA = s.L.jeu_long_avis(); q = paquet or max(1, -(-n // (s.C * 8))); L = [(g0 + i, min(q, n - i)) for i in range(0, n, q)]
        def un(z): b = Bilan(); mx = z[1] * 130; t = np.empty((mx, LA), np.float32); k = s.L.jeu_avis(e, ct.byref(r), z[0], z[1], m, sigma, part, porte, t.ctypes.data, mx, ct.byref(b)); return b, t[:max(0, k)].copy()
        R = list(s.pool.map(un, L)); return {c: sum(getattr(b, c) for b, _ in R) for c in CHAMPS}, np.concatenate([a for _, a in R])
    # ---------- le match (js/match-jeu.js) : deux équipes, chacune (attaque, défense)
    def reglages_match(s, n=3, duree=7200, entier=True, tire=(0, 0), garde=(1, 1), hasard=0.8, dedit=0., choc=0., but=1., muet=False, muetq=False, vite=1., avance=False, ouvert=0., pas=None, calme=0., loin=75., laisse=0., offre=0., duel=0.):
        """duel : à l'entraînement, coût d'une seconde de duel pour chaque joueur qui y est ; calme : à l'entraînement, gain par seconde de possession sans adversaire à moins de « loin » px du ballon ; pas : images entre deux choix, pour les deux équipes ou (équipe A, équipe B) ; ouvert : part des départs en plein jeu où la défense est prise à revers ; vite : vitesse des joueurs quand leur équipe n'a pas le ballon (1 en vrai ; moins à l'entraînement, pour que l'attaque garde de quoi apprendre)"""
        r = ReglagesM(); r.vite, r.ouvert, r.calme, r.loin, r.laisse, r.offre, r.duel = vite, ouvert, calme, loin, laisse, offre, duel; r.pas[0], r.pas[1] = pas if isinstance(pas, (tuple, list)) else (pas or s.pas, pas or s.pas); r.avance[0], r.avance[1] = map(int, avance if isinstance(avance, (tuple, list)) else (avance, avance)); r.n, r.duree, r.entier, r.muet, r.muetq, r.hasard, r.dedit, r.choc, r.acc, r.kick, r.but = n, duree, int(entier), int(muet), int(muetq), hasard, dedit, choc, s.acc, s.kick, but
        for e in (0, 1): r.tire[e], r.garde[e] = int(tire[e]), int(garde[e])
        return r
    def match(s, A, B, r, g0, n, garde=False, paquet=None):
        """n matchs (ou parties, si entier=False) entre l'équipe A et l'équipe B, chacune (attaque, défense). Renvoie le bilan (listes : une valeur par équipe) et, si garde, les choix"""
        L_ = s.L; L_.match_joue.argtypes = [ct.POINTER(Cerveaux), ct.POINTER(ReglagesM), ct.c_int64, ct.c_int, ct.c_void_p, ct.c_int64, ct.POINTER(BilanM)]; L_.match_joue.restype = ct.c_int64; C = cerveaux(A, B); q = paquet or max(1, -(-n // (s.C * 4))); L = [(g0 + i, min(q, n - i)) for i in range(0, n, q)]
        def un(z):
            b = BilanM()
            if not garde: L_.match_joue(ct.byref(C), ct.byref(r), z[0], z[1], None, 0, ct.byref(b)); return b, None
            m = z[1] * 1000
            while True:
                t = np.empty((m, s.LONG), np.float32); k = L_.match_joue(ct.byref(C), ct.byref(r), z[0], z[1], t.ctypes.data, m, ct.byref(b))
                if k >= 0: return b, t[:k].copy()
                m *= 2
        R = list(s.pool.map(un, L)); B_ = {c: sum(getattr(b, c) for b, _ in R) if k == 1 else [sum(getattr(b, c)[e] for b, _ in R) for e in (0, 1)] for c, k in CHAMPSM}; return B_, [a for _, a in R] if garde else None
    def relais(s, xa=-300., d0=150., d1=350., xs=50., duree=600):
        """règle quand le spécialiste joue (équipes à trois réseaux) et remet le compte à zéro"""
        t = (ct.c_double * 5)(xa, d0, d1, xs, duree); s.L.match_relais(t)
    def bilan_relais(s):
        """par équipe : épisodes joués par le spécialiste, sorties, pertes, images"""
        t = (ct.c_int64 * 8)(); s.L.match_relais_bilan(t); return [list(t)[:4], list(t)[4:]]
    def banque(s, A, B, r, g0, n, xa=-1e9, xd=-300., dmax=350.):
        """des départs pour « sortir du pressing », pris dans n matchs (match_banque dans jeu.c)"""
        F = s.L.match_banque; T = s.L.match_taille(); F.argtypes = [ct.POINTER(Cerveaux), ct.POINTER(ReglagesM), ct.c_int64, ct.c_int, ct.c_double, ct.c_double, ct.c_double, ct.c_void_p, ct.c_int64]; F.restype = ct.c_int64; C = cerveaux(A, B); k0 = max(1, n // (4 * s.C))
        def un(z): mx = z[1] * (r.duree // 120 + 2); t = np.zeros((mx, T), np.uint8); k = F(ct.byref(C), ct.byref(r), z[0], z[1], xa, xd, dmax, t.ctypes.data, mx); return t[:k].copy()
        return np.concatenate(list(s.pool.map(un, [(g0 + i, min(k0, n - i)) for i in range(0, n, k0)])))
    def sortie(s, A, B, r, banque, g0, n, garde=False, xs=50., duree=600, cout=0., ordre=False):
        """n exercices « sortir du pressing » (match_sortie dans jeu.c), départs tirés de la banque (ordre : les n premiers, dans l'ordre). Renvoie [exercices, réussis, perdus, buts contre, temps écoulé, images des réussis] et les lignes de l'attaque"""
        F = s.L.match_sortie; F.argtypes = [ct.POINTER(Cerveaux), ct.POINTER(ReglagesM), ct.c_void_p, ct.c_void_p, ct.c_int64, ct.c_int, ct.c_double, ct.c_int, ct.c_double, ct.c_void_p, ct.c_int64, ct.c_void_p]; F.restype = ct.c_int64; C = cerveaux(A, B); k0 = max(1, n // (4 * s.C)); I = np.arange(n) % len(banque) if ordre else np.random.default_rng(g0).integers(len(banque), size=n)
        def un(z):
            S = np.zeros(8); L = I[z[1]:z[1] + z[2]].astype(np.int64).copy(); mx = z[2] * (duree // r.pas[0] + 60) * 4
            if not garde: F(ct.byref(C), ct.byref(r), banque.ctypes.data, L.ctypes.data, z[0], z[2], xs, duree, cout, None, 0, S.ctypes.data); return S, None
            t = np.empty((mx, s.LONG), np.float32); k = F(ct.byref(C), ct.byref(r), banque.ctypes.data, L.ctypes.data, z[0], z[2], xs, duree, cout, t.ctypes.data, mx, S.ctypes.data); assert k >= 0; return S, t[:k].copy()
        R = list(s.pool.map(un, [(g0 + i, i, min(k0, n - i)) for i in range(0, n, k0)])); return np.sum([a for a, _ in R], 0), [x for _, x in R if x is not None]
    def defend(s, A, B, r, banque, g0, n, garde=False, duree=360, ordre=False):
        """n moments de match du côté de la défense (match_defense dans jeu.c ; il faut une note, voir noteur). Renvoie [moments, ballons repris, buts encaissés, arrêtés par le temps, images, somme rapportée] et les lignes de la défense"""
        F = s.L.match_defense; F.argtypes = [ct.POINTER(Cerveaux), ct.POINTER(ReglagesM), ct.c_void_p, ct.c_void_p, ct.c_int64, ct.c_int, ct.c_int, ct.c_void_p, ct.c_int64, ct.c_void_p]; F.restype = ct.c_int64; C = cerveaux(A, B); k0 = max(1, n // (4 * s.C)); I = np.arange(n) % len(banque) if ordre else np.random.default_rng(g0).integers(len(banque), size=n)
        def un(z):
            S = np.zeros(8); L = I[z[1]:z[1] + z[2]].astype(np.int64).copy(); mx = z[2] * (duree // r.pas[0] + 60) * 4 if garde else 0; t = np.empty((max(1, mx), s.LONG), np.float32); k = F(ct.byref(C), ct.byref(r), banque.ctypes.data, L.ctypes.data, z[0], z[2], duree, t.ctypes.data if garde else None, mx, S.ctypes.data); assert k >= 0; return S, t[:k].copy()
        R = list(s.pool.map(un, [(g0 + i, i, min(k0, n - i)) for i in range(0, n, k0)])); return np.sum([a for a, _ in R], 0), [x for _, x in R]
    def borne(s, A, B, r, banque, g0, n, qui=3, H=150, m=3, xs=50., duree=600):
        """les n premiers exercices de la banque, l'équipe choisissant par simulation (match_borne dans jeu.c)"""
        F = s.L.match_borne; F.argtypes = [ct.POINTER(Cerveaux), ct.POINTER(ReglagesM), ct.c_void_p, ct.c_void_p, ct.c_int64, ct.c_int, ct.c_int, ct.c_int, ct.c_int, ct.c_double, ct.c_int, ct.c_void_p]; F.restype = None; C = cerveaux(A, B)
        def un(i): S = np.zeros(8); L = np.array([i % len(banque)], np.int64); F(ct.byref(C), ct.byref(r), banque.ctypes.data, L.ctypes.data, g0 + i, 1, qui, H, m, xs, duree, S.ctypes.data); return S
        return np.sum(list(s.pool.map(un, range(n))), 0)
    def avis_match(s, A, B, r, r2, g0, n, part=0.1, porte=0., tient=24, H=150, m=4, paquet=2):
        """l'avis du simulateur en match : à une part des moments de choix, toutes les options d'un joueur sont simulées m fois sur H images. Renvoie les lignes (LONG, puis le nombre d'options, puis leurs valeurs sur les suites paires et sur les impaires)"""
        LA = s.L.jeu_long_avis(); F = s.L.match_avis; F.argtypes = [ct.POINTER(Cerveaux), ct.POINTER(ReglagesM), ct.POINTER(ReglagesM), ct.c_int64, ct.c_int, ct.c_double, ct.c_double, ct.c_int, ct.c_int, ct.c_int, ct.c_void_p, ct.c_int64]; F.restype = ct.c_int64; C = cerveaux(A, B)
        def un(z): mx = int(z[1] * (r.duree // 8 + 60) * max(0.02, 2 * part)) + 50; t = np.empty((mx, LA), np.float32); k = F(ct.byref(C), ct.byref(r), ct.byref(r2), z[0], z[1], part, porte, tient, H, m, t.ctypes.data, mx); assert k >= 0; return t[:k].copy()
        return np.concatenate(list(s.pool.map(un, [(g0 + i, min(paquet, n - i)) for i in range(0, n, paquet)])))
    def avis_note(s, A, B, r, r2, g0, n, part=0.1, porte=0.3, tient=24, m=4, hasard=0, sigma=2., paquet=2):
        """l'avis du professeur, option par option, jugé par la note (match_avis_note dans jeu.c ; noteur d'abord). hasard : 1, les adversaires imaginés tirent leurs choix au hasard ; 0, ils jouent leur préféré, comme en match"""
        s.L.match_plan_regle((ct.c_double * 10)(24, 48, tient, 0, hasard, sigma, 240, 0, 1, -1)); LA = s.L.jeu_long_avis(); F = s.L.match_avis_note; F.argtypes = [ct.POINTER(Cerveaux), ct.POINTER(ReglagesM), ct.POINTER(ReglagesM), ct.c_int64, ct.c_int, ct.c_double, ct.c_double, ct.c_int, ct.c_int, ct.c_void_p, ct.c_int64]; F.restype = ct.c_int64; C = cerveaux(A, B)
        def un(z): mx = int(z[1] * (r.duree // 8 + 60) * max(0.02, 2 * part)) + 50; t = np.empty((mx, LA), np.float32); k = F(ct.byref(C), ct.byref(r), ct.byref(r2), z[0], z[1], part, porte, tient, m, t.ctypes.data, mx); assert k >= 0; return t[:k].copy()
        return np.concatenate(list(s.pool.map(un, [(g0 + i, min(paquet, n - i)) for i in range(0, n, paquet)])))
    def unetouche(s, A, B, r, g0, n):
        """ce que permettrait le jeu en une touche (match_unetouche dans jeu.c), 2 zones × 12 comptes"""
        F = s.L.match_unetouche; F.argtypes = [ct.POINTER(Cerveaux), ct.POINTER(ReglagesM), ct.c_int64, ct.c_int, ct.c_void_p]; F.restype = None; C = cerveaux(A, B); k0 = max(1, n // (4 * s.C))
        def un(z): S = np.zeros(24); F(ct.byref(C), ct.byref(r), z[0], z[1], S.ctypes.data); return S
        return np.sum(list(s.pool.map(un, [(g0 + i, min(k0, n - i)) for i in range(0, n, k0)])), 0).reshape(2, 12)
    def buts(s, A, B, r, g0, n):
        """d'où viennent les buts (match_buts dans jeu.c) : 6 touchers × 8 nombres, puis l'équipe"""
        F = s.L.match_buts; F.argtypes = [ct.POINTER(Cerveaux), ct.POINTER(ReglagesM), ct.c_int64, ct.c_int, ct.c_void_p, ct.c_int64]; F.restype = ct.c_int64; C = cerveaux(A, B); k0 = max(1, n // (4 * s.C))
        def un(z): t = np.zeros((z[1] * 12, 49)); k = F(ct.byref(C), ct.byref(r), z[0], z[1], t.ctypes.data, len(t)); return t[:k].copy()
        return np.concatenate(list(s.pool.map(un, [(g0 + i, min(k0, n - i)) for i in range(0, n, k0)])))
    def apres(s, A, B, r, banque, g0, n, xs=50., duree1=600, duree=720):
        """ce que devient l'attaque après la sortie du pressing (match_apres dans jeu.c) : 10 colonnes par sortie"""
        F = s.L.match_apres; F.argtypes = [ct.POINTER(Cerveaux), ct.POINTER(ReglagesM), ct.c_void_p, ct.c_void_p, ct.c_int64, ct.c_int, ct.c_double, ct.c_int, ct.c_int, ct.c_void_p]; F.restype = ct.c_int64; C = cerveaux(A, B); k0 = max(1, n // (4 * s.C))
        def un(z): L = (np.arange(z[1], z[1] + z[2]) % len(banque)).astype(np.int64); t = np.zeros((z[2], 10)); k = F(ct.byref(C), ct.byref(r), banque.ctypes.data, L.ctypes.data, z[0], z[2], xs, duree1, duree, t.ctypes.data); return t[:k].copy()
        return np.concatenate(list(s.pool.map(un, [(g0 + i, i, min(k0, n - i)) for i in range(0, n, k0)])))
    def conduite_match(s, A, B, r, g0, n, N=3):
        """les fenêtres de N choix de conduite de suite, en match (match_conduite dans jeu.c) : 7 colonnes"""
        F = s.L.match_conduite; F.argtypes = [ct.POINTER(Cerveaux), ct.POINTER(ReglagesM), ct.c_int64, ct.c_int, ct.c_int, ct.c_void_p, ct.c_int64]; F.restype = ct.c_int64; C = cerveaux(A, B); k0 = max(1, n // (4 * s.C))
        def un(z): t = np.zeros((z[1] * 200, 7)); k = F(ct.byref(C), ct.byref(r), z[0], z[1], N, t.ctypes.data, len(t)); return t[:k].copy()
        return np.concatenate(list(s.pool.map(un, [(g0 + i, min(k0, n - i)) for i in range(0, n, k0)])))
    def plan(s, A, B, r, banque, g0, n, xs=1e9, duree=720, tous_les=24, plans=48, tient=48, seuil=0.02, hasard=1, sigma=2., H=240, vrai_hasard=0, qui=1):
        """les n premiers exercices de la banque, joués par une équipe qui essaie des plans dans sa tête (match_plan dans jeu.c). plans=0 : le réseau seul. Renvoie [exercices, réussis, perdus, buts contre, temps écoulé, images des réussis, plans suivis, moments]"""
        s.L.match_plan_regle((ct.c_double * 10)(tous_les, plans, tient, seuil, hasard, sigma, H, vrai_hasard, qui, -1)); F = s.L.match_plan; F.argtypes = [ct.POINTER(Cerveaux), ct.POINTER(ReglagesM), ct.c_void_p, ct.c_void_p, ct.c_int64, ct.c_int, ct.c_double, ct.c_int, ct.c_void_p]; F.restype = None; C = cerveaux(A, B); I = np.linspace(0, len(banque) - 1, n).astype(np.int64)
        def un(i): S = np.zeros(8); L = I[i:i + 1].copy(); F(ct.byref(C), ct.byref(r), banque.ctypes.data, L.ctypes.data, g0 + i, 1, xs, duree, S.ctypes.data); return S
        return np.array(list(s.pool.map(un, range(n))))
    def film_plan(s, A, B, r, banque, i, g, xs=1e9, duree=720, **k):
        """le départ i de la banque, image par image (match_plan_film dans jeu.c) : 36 colonnes ; et le résultat"""
        t = np.zeros((duree + 2, 36)); s.L.match_plan_film(t.ctypes.data_as(ct.POINTER(ct.c_double)), len(t)); S = s.plan(A, B, r, banque[i:i + 1], g, 1, xs=xs, duree=duree, **k)[0]; n = s.L.match_plan_film_n(); s.L.match_plan_film(None, 0); return t[:n], S
    def recolte(s, A, B, r, g0, n, suit=0.5, tous_les=24, plans=48, tient=48, seuil=0.02, hasard=1, sigma=2., H=240, qui=1, equipe=-1):
        """n parties où l'équipe qui a le ballon cherche des plans (match_recolte dans jeu.c). Renvoie [parties, buts, moments, plans suivis, images, pertes, moments avec recherche, tables, buts de l'équipe A, de l'équipe B], les lignes (FIXE + 5 : image, FIXE + 6 : partie) et les tables (partie, image, valeur du réseau, nombre de plans, puis par plan 4 choix et la valeur)"""
        s.L.match_plan_regle((ct.c_double * 10)(tous_les, plans, tient, seuil, hasard, sigma, H, 0, qui, equipe)); F = s.L.match_recolte; F.argtypes = [ct.POINTER(Cerveaux), ct.POINTER(ReglagesM), ct.c_int64, ct.c_int, ct.c_double, ct.c_void_p, ct.c_int64, ct.c_void_p, ct.c_int64, ct.c_void_p]; F.restype = ct.c_int64; C = cerveaux(A, B); W = s.L.match_table() + 2; FX = s.LONG - 7 - 176
        def un(i): m, mt = 3200 + 3 * r.duree, 500 + r.duree // 4; t = np.zeros((m, s.LONG), np.float32); u = np.zeros((mt, W), np.float32); S = np.zeros(10); k = F(ct.byref(C), ct.byref(r), g0 + i, 1, suit, t.ctypes.data, m, u.ctypes.data, mt, S.ctypes.data); assert k >= 0; t = t[:k].copy(); u = u[:int(S[7]), :4 + 5 * (int(plans) + 1)].copy(); t[:, FX + 6] = i; u[:, 0] = i; return S, t, u
        R = list(s.pool.map(un, range(n))); return np.sum([a for a, _, _ in R], 0), np.concatenate([x for _, x, _ in R]), np.concatenate([x for _, _, x in R])
    def prof(s, A, B, r, g0, n, budget=(48, 1, 8, 4, 2, 10, 0.01, 4), tous_les=24, tient=48, sigma=2., H=240):
        """n parties, jusqu'au premier but, où l'équipe qui a le ballon cherche des plans avec le professeur rapide (match_prof dans jeu.c). Renvoie [images, moments, plans, événements], les lignes (FIXE + 5 : image, FIXE + 6 : partie) et les événements (partie, image, 1 but ou 2 perte, équipe, x)"""
        s.L.match_plan_regle((ct.c_double * 10)(tous_les, 48, tient, 0, 1, sigma, H, 0, 1, -1)); s.L.match_rapide_regle((ct.c_double * 8)(*budget)); F = s.L.match_prof; F.argtypes = [ct.POINTER(Cerveaux), ct.POINTER(ReglagesM), ct.c_int64, ct.c_void_p, ct.c_int64, ct.c_void_p, ct.c_int64, ct.c_void_p]; F.restype = ct.c_int64; C = cerveaux(A, B); FX = s.LONG - 7 - 176
        def un(i): m = 3200 + 3 * r.duree; t = np.empty((m, s.LONG), np.float32); v = np.zeros((400, 4), np.float32); S = np.zeros(4); k = F(ct.byref(C), ct.byref(r), g0 + i, t.ctypes.data, m, v.ctypes.data, 400, S.ctypes.data); assert k >= 0, k; t = t[:k].copy(); t[:, FX + 6] = i; return S, t, np.concatenate([np.full((int(S[3]), 1), i, np.float32), v[:int(S[3])]], 1)
        R = list(s.pool.map(un, range(n))); return np.sum([a for a, _, _ in R], 0), np.concatenate([x for _, x, _ in R]), np.concatenate([x for _, _, x in R])
    def essais(s, A, B, r, g0, n, suit=0.5, tous_les=24, plans=48, tient=48, hasard=1, sigma=2., H=240):
        """n parties, des plans d'équipe essayés à chaque moment (match_essais dans jeu.c). Renvoie [parties, images, moments, pertes, buts] et les lignes"""
        s.L.match_plan_regle((ct.c_double * 10)(tous_les, plans, tient, 0, hasard, sigma, H, 0, 1, -1)); F = s.L.match_essais; F.argtypes = [ct.POINTER(Cerveaux), ct.POINTER(ReglagesM), ct.c_int64, ct.c_int, ct.c_double, ct.c_void_p, ct.c_int64, ct.c_void_p]; F.restype = ct.c_int64; C = cerveaux(A, B); W = s.L.match_essai_long()
        def un(i): m = 60 + r.duree // 4; t = np.empty((m, W), np.float32); S = np.zeros(8); k = F(ct.byref(C), ct.byref(r), g0 + i, 1, suit, t.ctypes.data, m, S.ctypes.data); assert k >= 0; t = t[:k].copy(); t[:, 0] = i; return S, t
        R = list(s.pool.map(un, range(n))); return np.sum([a for a, _ in R], 0)[:5], np.concatenate([x for _, x in R])
    def groupe(s, A, B, r, choisit, n, g0, banque=None, equipe=0, duree=3600, xs=1e9, perte=0, tous_les=24, tient=48):
        """n parties avancent ensemble ; choisit(m, x) reçoit les situations (m : 9 nombres, x : 276) et renvoie un plan par partie (n × 4 entiers, −1 : le réseau). banque : départs d'exercice ; l'équipe qui a le ballon au départ joue avec les plans. Renvoie un tableau [issue, images, pertes, plans suivis, moments]"""
        L = s.L; L.match_plan_regle((ct.c_double * 10)(tous_les, 48, tient, 0, 1, 2, 240, 0, 1, -1)); W = L.match_essai_long() - 240; T = np.zeros((n, L.groupe_taille()), np.uint8); C = cerveaux(A, B); rr = ct.byref(r); L.groupe_commence.argtypes = [ct.c_void_p, ct.POINTER(ReglagesM), ct.c_int64, ct.c_void_p]; L.groupe_avance.argtypes = [ct.c_void_p, ct.POINTER(Cerveaux), ct.POINTER(ReglagesM), ct.c_int, ct.c_int, ct.c_double, ct.c_int, ct.c_void_p]; L.groupe_plan.argtypes = [ct.c_void_p, ct.c_void_p, ct.POINTER(Cerveaux)]; L.groupe_bilan.argtypes = [ct.c_void_p, ct.c_void_p]
        for i in range(n): L.groupe_commence(T[i].ctypes.data, rr, g0 + i, None if banque is None else banque[i % len(banque)].ctypes.data)
        E_ = np.full(n, equipe); O = np.zeros((n, W), np.float32); vif = np.arange(n)
        if banque is not None: L.match_eq.argtypes = [ct.c_void_p]; E_ = np.array([L.match_eq(banque[i % len(banque)].ctypes.data) for i in range(n)])
        while len(vif):
            q = max(1, len(vif) // (4 * s.C)); lot = [vif[i:i + q] for i in range(0, len(vif), q)]; f = lambda l: [i for i in l if L.groupe_avance(T[i].ctypes.data, ct.byref(C), rr, int(E_[i]), duree, xs, perte, O[i].ctypes.data)]; vif = np.array(sum(s.pool.map(f, lot), []), int)
            if len(vif):
                k = np.ascontiguousarray(choisit(O[vif, :9], O[vif, 9:]), np.int32)
                for j, i in enumerate(vif): L.groupe_plan(T[i].ctypes.data, k[j].ctypes.data, ct.byref(C))
        R = np.zeros((n, 5), np.int32); [L.groupe_bilan(T[i].ctypes.data, R[i].ctypes.data) for i in range(n)]; return R
    def fidele(s, A, B, r, g0, n, plans=48, m=16, tous=200, H=240, hasard=1, sigma=2., tient=48):
        """moments × (plans + 1) × m valeurs, pour savoir ce qu'on peut prévoir (match_fidele dans jeu.c)"""
        s.L.match_plan_regle((ct.c_double * 10)(24, plans, tient, 0, hasard, sigma, H, 0, 1, -1)); F = s.L.match_fidele; F.argtypes = [ct.POINTER(Cerveaux), ct.POINTER(ReglagesM), ct.c_int64, ct.c_int, ct.c_int, ct.c_int, ct.c_void_p, ct.c_int64]; F.restype = ct.c_int64; C = cerveaux(A, B)
        def un(i): t = np.zeros((r.duree // tous + 2, plans + 1, m), np.float32); k = F(ct.byref(C), ct.byref(r), g0 + i, 1, m, tous, t.ctypes.data, len(t)); return t[:k].copy()
        return np.concatenate(list(s.pool.map(un, range(n))))
    def attaques(s, A, B, r, banque, I, g0, xs=1e9, duree=720, H=240, tous_les=24, tient=48, sigma=2., budget=(48, 1, 8, 4, 2, 10, .01, 4), ecart=0, nc=80):
        """les départs I de la banque joués par le professeur rapide (match_attaques dans jeu.c). Renvoie [issue, images, moments, plans] par attaque et, si ecart > 0, la liste des photos (une toutes les `ecart` images) de chacune"""
        s.L.match_plan_regle((ct.c_double * 10)(tous_les, 48, tient, 0, 1, sigma, H, 0, 1, -1)); s.L.match_rapide_regle((ct.c_double * 8)(*budget)); F = s.L.match_attaques; F.argtypes = [ct.POINTER(Cerveaux), ct.POINTER(ReglagesM), ct.c_void_p, ct.c_void_p, ct.c_int64, ct.c_int, ct.c_double, ct.c_int, ct.c_void_p, ct.c_int, ct.c_int, ct.c_void_p, ct.c_void_p]; F.restype = None; C = cerveaux(A, B); W = banque.shape[1]
        def un(i): L = np.array([I[i]], np.int64); S = np.zeros(4, np.int32); ph = np.zeros((nc, W), banque.dtype) if ecart else None; np_ = np.zeros(1, np.int32); F(ct.byref(C), ct.byref(r), banque.ctypes.data, L.ctypes.data, g0 + i, 1, xs, duree, ph.ctypes.data if ecart else None, nc, max(1, ecart), np_.ctypes.data if ecart else None, S.ctypes.data); return S, (ph[:np_[0]].copy() if ecart else None)
        R = list(s.pool.map(un, range(len(I)))); return np.array([a for a, _ in R]), [p for _, p in R]
    def direct(s, A, B, r, g0, n, equipe=0, duree=3600, H=240, tous_les=24, tient=48, sigma=2., budget=(48, 1, 8, 4, 2, 10, .01, 4)):
        """le professeur rapide en match (match_direct dans jeu.c) : [but, images, pertes de A, pertes de B, moments, plans] par partie"""
        s.L.match_plan_regle((ct.c_double * 10)(tous_les, 48, tient, 0, 1, sigma, H, 0, 1, -1)); s.L.match_rapide_regle((ct.c_double * 8)(*budget)); F = s.L.match_direct; F.argtypes = [ct.POINTER(Cerveaux), ct.POINTER(ReglagesM), ct.c_int64, ct.c_int, ct.c_int, ct.c_int, ct.c_void_p]; F.restype = None; C = cerveaux(A, B)
        def un(i): S = np.zeros(6, np.int32); F(ct.byref(C), ct.byref(r), g0 + i, 1, equipe, duree, S.ctypes.data); return S
        return np.array(list(s.pool.map(un, range(n))))
    def montre(s, A, B, r, g, plan=(1, 1), duree=7200, H=240, tous_les=24, tient=48, sigma=2., budget=(96, 2, 16, 8, 4, 24, .01, 8), qui=1):
        """un match entier, image par image, où les équipes de `plan` cherchent des plans (match_montre dans jeu.c) : 40 colonnes ; et [buts A, buts B, pertes A, pertes B, moments, plans]"""
        s.L.match_plan_regle((ct.c_double * 10)(tous_les, 48, tient, 0, 1, sigma, H, 0, qui, -1)); s.L.match_rapide_regle((ct.c_double * 8)(*budget)); F = s.L.match_montre; F.argtypes = [ct.POINTER(Cerveaux), ct.POINTER(ReglagesM), ct.c_int64, ct.c_void_p, ct.c_int, ct.c_void_p, ct.c_void_p]; C = cerveaux(A, B); t = np.zeros((duree, 40)); S = np.zeros(8, np.int32); F(ct.byref(C), ct.byref(r), g, np.array(plan, np.int32).ctypes.data, duree, t.ctypes.data, S.ctypes.data); return t, S[:6]
    def duels(s, A, B, r, g0, n, w=2, sig=None, gam=0.99, perte=-0.3, pres=15., tous_les=60., paquet=2):
        """n matchs ; pendant les mêlées, des essais de passe à un partenaire libre avec le réseau w. Renvoie [essais, réussis, autre partenaire, perdus avant de partir, perdus en route, trop longs, images avant de partir (total), distance (total)] et, si sig, les lignes pour apprendre"""
        F = s.L.match_duels; F.argtypes = [ct.POINTER(Cerveaux), ct.POINTER(ReglagesM), ct.c_void_p] + [ct.c_double] * 4 + [ct.c_int, ct.c_int64, ct.c_int, ct.c_void_p, ct.c_int64, ct.c_void_p]; F.restype = ct.c_int64; C = cerveaux(A, B); LG = s.L.jeu_long_geste(); g_ = None if sig is None else sigmas25(sig)
        def un(z):
            m = 0 if g_ is None else int(z[1] * r.duree / tous_les * 110) + 2000
            while True:
                t = np.zeros((max(1, m), LG), np.float32); b = np.zeros(8); k = F(ct.byref(C), ct.byref(r), None if g_ is None else g_.ctypes.data, gam, perte, pres, tous_les, w, z[0], z[1], t.ctypes.data, m, b.ctypes.data)
                if k >= 0: return b, t[:k].copy()
                m *= 2
        R = list(s.pool.map(un, [(g0 + i, min(paquet, n - i)) for i in range(0, n, paquet)])); return np.sum([b for b, _ in R], 0), None if g_ is None else np.concatenate([a for _, a in R])
    def vises(s, A, B, r, g0, n, sig=None, tous_les=60., paquet=2):
        """n matchs ; de temps en temps, le porteur doit frapper fort dans une direction tirée au hasard (match_vises dans jeu.c). Renvoie [essais, frappés, note, écart, images, perdus, écarts sous 15°, bloqués] et les lignes pour apprendre"""
        F = s.L.match_vises; F.argtypes = [ct.POINTER(Cerveaux), ct.POINTER(ReglagesM), ct.c_void_p, ct.c_double, ct.c_int64, ct.c_int, ct.c_void_p, ct.c_int64, ct.c_void_p]; F.restype = ct.c_int64; C = cerveaux(A, B); LG = s.L.jeu_long_geste(); g_ = None if sig is None else sigmas25(sig)
        def un(z):
            m = 0 if g_ is None else int(z[1] * r.duree / tous_les * 45) + 2000
            while True:
                t = np.zeros((max(1, m), LG), np.float32); b = np.zeros(8); k = F(ct.byref(C), ct.byref(r), None if g_ is None else g_.ctypes.data, tous_les, z[0], z[1], t.ctypes.data, m, b.ctypes.data)
                if k >= 0: return b, t[:k].copy()
                m *= 2
        R = list(s.pool.map(un, [(g0 + i, min(paquet, n - i)) for i in range(0, n, paquet)])); return np.sum([b for b, _ in R], 0), None if g_ is None else np.concatenate([a for _, a in R])
    def trace_match(s, A, B, r, g, hasard):
        s.L.match_trace.argtypes = [ct.POINTER(Cerveaux), ct.POINTER(ReglagesM), ct.c_int64, ct.c_int, ct.POINTER(ct.c_double)]; C = cerveaux(A, B); t = np.empty((r.duree, 32)); k = s.L.match_trace(ct.byref(C), ct.byref(r), g, int(hasard), t.ctypes.data_as(ct.POINTER(ct.c_double))); return t[:k]
    def trace(s, e, r, g): t = np.empty((900, 32)); k = s.L.jeu_trace(e, ct.byref(r), g, t.ctypes.data_as(ct.POINTER(ct.c_double)), 900); return t[:k]
def lit(f): return json.load(open(f))
def phrase(b): n = max(1, b['parties']); return f"{100 * b['buts'] / n:.1f} % seul · {b['passes'] / n:.2f} passes · hors temps {100 * b['temps'] / n:.1f} % · demi-tours {100 * b['demi'] / max(1, b['courses']):.1f} % · parties avec contact {100 * b['avecContact'] / n:.0f} % · {b['img'] / max(1, b['buts']):.0f} images"

def phrase_match(b, noms=('A', 'B')): n = max(1, b['parties']); mi = b['images'] / 3600; return f"{noms[0]} {b['victoires'][0]} victoires, {noms[1]} {b['victoires'][1]}, nuls {b['nuls']} · buts par match {b['buts'][0] / n:.2f} à {b['buts'][1] / n:.2f} · passes par minute {sum(b['passes']) / mi:.1f} · pertes par minute {sum(b['pertes']) / mi:.1f} · possession de {noms[0]} {100 * b['possession'] / max(1, b['images']):.0f} % · contacts par minute {sum(b['contacts']) / mi:.1f} · mêlée {100 * b['melee'] / b['images']:.0f} % du temps, ballon au calme {100 * sum(b['calme']) / b['images']:.0f} %, frappes immédiates par minute {sum(b['frappes']) / mi:.1f}, lancers {sum(b['lances']) / mi:.1f}, dégagements {sum(b['degage']) / mi:.1f}, au ballon d'un coéquipier {100 * b['chez'] / max(1, b['tenu']):.0f} %, partenaire libre {100 * b['solv'] / max(1, b['sol']):.1f} % · demi-tours {100 * b['demi'] / max(1, b['courses']):.1f} % et {100 * b['demiq'] / max(1, b['coursesq']):.1f} %"
