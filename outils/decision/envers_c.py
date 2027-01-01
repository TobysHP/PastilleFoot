"""Apprendre à marquer à l'envers (28 décembre 2026) : l'attaque part de photos des attaques où le professeur d'équipe a marqué (attaques_c.py), d'abord juste avant le but, puis de plus en plus tôt à mesure qu'elle réussit. La défense est apprise et joue à pleine vitesse.
  python3 envers_c.py attaque.json defense.json sortie      (même usage que match_c.py : sortie-attaque.json, sortie-defense.json, sortie-etat.pt)
ENVERS : dossier ou fichiers .npz des photos ; K0 : images avant le but au départ (120) ; KPAS (6) ; CIBLE : réussite visée (0,5) ; MARGE : images de plus pour marquer (150) ; FRONT : au plus près, cette part de K (0,3) ; REEL : part des attaques qui partent d'un vrai moment de match, ballon au pied dans le camp adverse, 12 secondes (0) ; ATTAQUES par tour (3000) ; COUT : ce que coûte une perte, fois son danger (0) ;
NOTE : réseau qui note une situation comme si le professeur jouait la suite (prof_apprend.py) : l'attaque apprend alors à amener le jeu là où il marquerait, sans attendre son propre but ; LAMBDAN (0,9) ; PERTEN (1) : poids d'un ballon perdu, moins de 1 pour une attaque qui ose ; REELX : au plus près de son but, x du ballon des vrais moments de match (100), REELT : leurs images (720) ;
SUIT (0) : 1, la note suit l'équipe : VT apprend au fil des tours ce qu'il faut lui ajouter pour qu'elle dise vrai de l'équipe telle qu'elle joue, et cette note corrigée sert partout (sinon l'équipe finit par chercher les situations où la note se trompe) ;
TIREQ : part des attaques où la défense tire ses choix au hasard selon ses préférences (0,5) ; 0 : elle joue toujours son choix préféré, comme en match ; D1, D2 : taille du réseau (64, 256), voir agrandit.py ;
HASARD (0,8) : part des vrais moments pris dans des parties qui commencent en plein jeu ; 1 : aucun engagement, même après un but ;
PHOTOS (1) : 0, plus de photos d'attaques du professeur, seulement de vrais moments de match ; REFS : anciennes attaques à ne pas laisser faire mieux que la nôtre, contre aucune défense (avec DUR) ;
RAPPEL (0) : là où une ancienne attaque (REFS) fait encore mieux que la nôtre contre une défense, poids d'un rappel de ses choix, sur les situations que nous y rencontrons ;
STYLE (0) : 1, l'attaque sait contre quelle défense elle joue : un style par défense (un décalage de la première couche), le reste du réseau est commun. Mesure de ce qu'on gagnerait à reconnaître la tactique d'en face (31 décembre 2026) ;
TETES (0) : 1, la note a une tête par défense : elle sait contre qui on joue, l'attaque non. Sans cela elle surestime l'attaque contre les défenses les plus dures (50 millièmes en six secondes) et la sous-estime contre les faciles (31 décembre 2026) ; PLANCHER (0,15) : part minimale d'une défense facile (DUR) ;
MAITRES : fichier {défense : numéro du maître dans REFS}. Sans lui, le maître d'une défense est celui qui réussit le mieux un petit test, refait par chaque machine : entre maîtres proches, le choix est du hasard et l'élève reçoit des consignes contradictoires (ligue-15, 1er janvier 2027). Avec lui, chaque défense a toujours le même maître, rappelé en permanence ;
SIENS (0) : minutes ; les vrais moments joués contre une défense viennent de parties contre elle, refaites toutes les SIENS minutes (31 décembre 2026 : ils venaient de parties contre une seule défense tirée au hasard, et les défenses les plus dures n'étaient jamais travaillées là où elles gênent vraiment) ;
DUR (0) : 1, l'attaque joue plus souvent contre les défenses contre qui elle marque le moins ; une défense désapprise revient donc d'elle-même (30 décembre 2026, contre la boucle pierre-feuille-ciseaux) ;
CHOISIES (0) : lignes par pas d'apprentissage, choisies selon ce qu'elles apprennent (tire, dans equipe_c.py) ; 0 : toutes les lignes, par lots de LOT (sans ANCRE seulement) ;
ANCRE : poids de l'écart au réseau de départ, mesuré sur des parties ordinaires (1), pour ne pas oublier le reste ; ANCRAGE : parties ordinaires par tour (40) ; ANCREX : ce poids quand le ballon est au-delà de x = 100 (0,3) ; BETA, TENU, LR, ENT, KL, EPOQUES, LOT, GAMMA, LAMBDA, DEFS, MINUTES, SUIVI, GRAINE, ETAT : comme match_c.py."""
import os, sys, time, json, glob, ctypes as ct, numpy as np
for k, v in dict(LIBRE=1, DEUX=1, MARGES=1, FRAPPER=1, LANCER=1).items(): os.environ[k] = str(v)
import torch, torch.nn as nn
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import equipe_c; from equipe_c import *; from jeu_c import Jeu
def photos(z):
    F = [f for p in z.split(',') for f in (sorted(glob.glob(p + '/**/*.npz', recursive=True)) if os.path.isdir(p) else [p])]; P, M, d = [], [], 0
    for f in F:
        try: y = np.load(f); p, m = y['P'], y['m'].copy()
        except Exception as e: print('illisible', f, e); continue
        if len(m): m[:, 0] += d; d = int(m[:, 0].max()) + 1; P.append(p); M.append(m)
    return np.concatenate(P), np.concatenate(M)
def reseau_de(f):
    """un réseau d'attaque à la taille de son fichier (les maîtres peuvent être plus petits que l'élève)"""
    N = json.load(open(f)); o = equipe_c.D1, equipe_c.D2; equipe_c.D1, equipe_c.D2 = len(N['t1'][1]), len(N['h1'][1]); P = Reseau(); equipe_c.D1, equipe_c.D2 = o; charge(P, f); return P
def main():
    fa, fd, S = sys.argv[1:4]; J = Jeu(); J.pas = int(num('PAS', 8)); rng = np.random.default_rng(GR); A, A0 = Reseau(), Reseau(); d_ = equipe_c.D1, equipe_c.D2; equipe_c.D1, equipe_c.D2 = 64, 256; VT = Valeur(MARGES); equipe_c.D1, equipe_c.D2 = d_;   # la note garde sa taille, même quand l'attaque est plus grande
    charge(A, fa); charge(A0, E.get('BASE') or fa); K = num('K0', 120)
    with torch.no_grad():
        for c in (A.port, A.sans, A.p2, A.l3): c.weight *= num('BETA', 1); c.bias *= num('BETA', 1)
    TQ = num('TIREQ', .5); NO_ = E.get('NOTE'); SU2 = bool(NO_) and num('SUIT', 0) > 0; SU2 and [nn.init.zeros_(q) for q in VT.v.parameters()]; TE_ = num('TETES', 0) > 0; noms = [(lambda x: '@' + x[6:].replace('archive/', '').replace('-defense', '') if x.startswith('avant/') else '/'.join(x.split('/')[-2:]))(x[:-5]) for x in [fd] + [f for f in E.get('DEFS', '').split(',') if f]]; pos = [list(dict.fromkeys(noms)).index(x) for x in noms]; noms = list(dict.fromkeys(noms)); HW, HB = nn.Parameter(torch.zeros(len(noms), VT.v.in_features)), nn.Parameter(torch.zeros(len(noms))); ST_ = num('STYLE', 0) > 0; AS = {}
    if ST_: A.E = nn.Parameter(torch.zeros(len(noms), 2, equipe_c.D2))
    vaut = lambda dd, ix: (lambda h: VT.v(h)[:, 0] + ((h * HW[ix]).sum(1) + HB[ix] if TE_ else 0))(VT.t(*dd[:5])[1])
    corr = lambda ix=None: {**{k: [c.weight.detach().numpy(), c.bias.detach().numpy()] for k, c in ((k, getattr(VT.t, k)) for k in CLES[:6])}, 'v': [(VT.v.weight + (HW[ix][None] if ix is not None else 0)).detach().numpy().copy(), (VT.v.bias + (HB[ix] if ix is not None else 0)).detach().numpy().copy()]}; d_ = equipe_c.D1, equipe_c.D2; equipe_c.D1, equipe_c.D2 = 64, 256; PH = Valeur(MARGES); equipe_c.D1, equipe_c.D2 = d_   # la note garde sa taille, même quand l'attaque est plus grande
    lan, RX, RT = num('LAMBDAN', .9), num('REELX', 100), int(num('REELT', 720)); NO_ and PH.load_state_dict(torch.load(NO_)); SUI = NO_ and os.path.exists(NO_[:-3] + '.json'); J.L.match_perte.argtypes = [ct.c_double]; J.L.match_perte(num('PERTEN', 1)); SUI and J.noteur(json.load(open(NO_[:-3] + ".json")))   # une note « prochain but » (prof_apprend.py, SUIVANT=1) : le ballon perdu coûte ce que la situation vaut pour les autres
    if E.get('ETAT') and os.path.exists(E['ETAT']):
        z = torch.load(E['ETAT']); K = 1000 * z['atv'].get('envers', K / 1000)
        if bool(NO_) == ('note' in z['atv']): 
            VT.load_state_dict(z['vt']); du = lambda te_, x: te_.get(x, next((w for k, w in te_.items() if x[0] == '@' and k.endswith('/' + x[1:] + '-defense')), None))
            for i, x in enumerate(noms):
                t_, e_ = du(z.get('tetes', {}), x), du(z.get('styles', {}), x)
                if TE_ and t_ is not None: HW.data[i], HB.data[i] = t_[:-1], t_[-1]
                if ST_ and e_ is not None: A.E.data[i] = e_.view(2, -1)
            # avec une note, VT dit ce que l'équipe perd d'habitude par rapport à elle : il repart de zéro la première fois
    ph, m = photos(E['ENVERS']); assert ph.shape[1] == J.L.match_taille(), (ph.shape, J.L.match_taille()); neuf = (m[:, 0].astype(np.int64) * 2654435761 % 1000) < 100; tr, te = np.nonzero(~neuf)[0], np.nonzero(neuf)[0]; tr = tr[np.argsort(m[tr, 1], kind='stable')]; ktr = m[tr, 1]
    op, ov = torch.optim.Adam(A.parameters(), num('LR', 2e-4), eps=1e-5), torch.optim.Adam([*VT.parameters(), *([HW, HB] if TE_ else [])], 5e-4); lit_j = lambda f: json.load(open(f)); D0 = J.defense(lit_j(fd)); D = [D0] + [J.defense(lit_j(f)) for f in E.get('DEFS', '').split(',') if f]; dep = J.equipe(lit_j(E.get('BASE') or fa)); enA = lambda k=None: J.equipe(poids(A) if k is None else decale(poids(A), A.E[k].detach().numpy()))
    def ap(ix):   # notre attaque, dans le style qu'elle a contre la défense ix
        if not ST_: return a
        if pos[ix] not in AS: AS[pos[ix]] = enA(pos[ix])
        return AS[pos[ix]]
    ICI = os.path.dirname(os.path.abspath(__file__)) + '/poids/match-'; f6 = (J.equipe(lit_j(ICI + '6-attaque.json')), J.defense(lit_j(ICI + '6-defense.json'))); d5 = J.defense(lit_j(ICI + '5-defense.json')); RB = J.reglages_match(3, 1800, entier=False, hasard=.8, ouvert=.6, avance=True); BR = [(n, J.banque(f6, f6, RB, 9790000, 1600, **a), k) for n, a, k in (('sortir', dict(xa=-1e9, xd=-300., dmax=350.), dict(xs=50., duree=600)), ('marquer', dict(xa=100., xd=1e9, dmax=1e9), dict(xs=1e9, duree=720)))]
    cout = dict(laisse=num('LAISSE', 0.003), dedit=num('DEDIT', 0.005), choc=num('CHOC', 0.005), duel=num('DUEL', 0), hasard=0.8, avance=True); N, MG = int(num('ATTAQUES', 3000)), int(num('MARGE', 150)); NA, LA, LAX = int(num('ANCRAGE', 40)), num('ANCRE', 1), num('ANCREX', .3); EP, LOT, KL, ENT = int(num('EPOQUES', 2)), int(num('LOT', 8192)), num('KL', .02), num('ENT', .003); g15, lam = num('GAMMA', .99), num('LAMBDA', .95); g = (600 + GR) * 1000000000
    FR, RE = num('FRONT', .3), num('REEL', 0); BQ, tb = None, -1e9; CH = int(num('CHOISIES', 0)); pas = 0; RP = J.reglages_match(3, 1800, entier=False, hasard=num('HASARD', .8), ouvert=.6, avance=True); DUR, su = num('DUR', 0) > 0, np.full(len(D), np.nan); SANS = num('PHOTOS', 1) == 0; RF, manque = [J.equipe(lit_j(f)) for f in E.get('REFS', '').split(',') if f], None; RAP, meil, LR_ = num('RAPPEL', 0), None, []; RN = [reseau_de(f) for f in E.get('REFS', '').split(',') if f] if RAP else []; MTR = lit_j(E['MAITRES']) if E.get('MAITRES') else {}
    def qui():   # l'adversaire suivant : au hasard, ou plus souvent ceux contre qui l'attaque marque le moins (DUR), pour ne rien désapprendre
        if not DUR: return int(rng.integers(len(D)))
        m = np.nan_to_num(su, nan=0.); w = np.maximum(num('PLANCHER', .15), 1 - m / max(m.max(), 1e-6)); w = w if manque is None else np.maximum(w, manque); return int(rng.choice(len(D), p=w / w.sum()))
    SI, BX, NBX = 60 * num('SIENS', 0), {}, int(num('SIENSN', 800))
    def moments(ix):   # de vrais moments de match pour la défense ix
        nonlocal g
        if not SI: return BQ
        if ix not in BX or time.time() - BX[ix][0] > SI: BX[ix] = (time.time(), J.banque((ap(ix), D[ix]), (ap(ix), D[ix]), RP, g, NBX, xa=RX, xd=1e9, dmax=1e9)); g += NBX
        return BX[ix][1]
    def rappelle(ix, X):   # garde des situations rencontrées contre une défense oubliée, avec ce que l'ancienne attaque y ferait
        km = MTR.get(noms[pos[ix]]) if MTR else None if manque is None or manque[ix] < .1 else meil[ix]
        if not RAP or km is None: return
        Y = np.concatenate(X); Y = Y[Y[:, 0] < 1.5]; Y = torch.from_numpy(Y[rng.permutation(len(Y))[:12000]]); e, _ = lit(Y)
        with torch.no_grad(): LR_.append((Y, torch.log_softmax(RN[km](e), 1), torch.full((len(Y),), 1. if MTR else float(min(1., manque[ix] / .3)))))
    def prends(ids, k, n): z = ids[(m[ids, 1] <= k) & (m[ids, 1] >= FR * k)]; return ph[rng.choice(z, n)] if len(z) else None
    def mesure():
        a = enA(); t = []; st = rng.bit_generator.state; rng.bit_generator.state = np.random.default_rng(5).bit_generator.state
        for k in (60, 120, 180, 240, 360, 456):
            z = te[np.abs(m[te, 1] - k) <= 6]
            if len(z) > 9: o, _ = J.sortie((a, d5), (a, d5), RB, ph[np.resize(z, 600)], 9792000, 600, ordre=True, xs=1e9, duree=k + MG); t.append(f"{k} : {100 * o[1] / o[0]:.0f}")
        rng.bit_generator.state = st; ex = ', '.join(f"{n} {100 * o[1] / o[0]:.1f} % (perdu {100 * o[2] / o[0]:.0f})" for n, b, kw in BR for o in [J.sortie((a, d5), (a, d5), RB, b, 9791000, 1000, ordre=True, **kw)[0]]); b, _ = J.match((a, D0), (dep, D0), J.reglages_match(3, 7200, avance=True), 9700000, 400); v = b['victoires']; c, _ = J.match((a, D0), (a, D0), J.reglages_match(3, 7200, avance=True), 9760000, 200); mi = c['images'] / 3600; J.libere(a)
        return f"but en partant k images avant celui du professeur (jamais vus) : {' · '.join(t)} % | {ex} | contre départ {v[0]}-{b['nuls']}-{v[1]} ({(v[0] + b['nuls'] / 2) / 4:.1f} %), {b['buts'][0] / 400:.2f} à {b['buts'][1] / 400:.2f} | contre elle-même, par minute : {sum(c['buts']) / mi:.2f} but, {sum(c['passes']) / mi:.1f} passes, {sum(c['pertes']) / mi:.1f} pertes, au calme {100 * sum(c['calme']) / c['images']:.0f} %"
    def garde():
        if ST_:   # le style moyen passe dans le réseau : l'attaque rangée seule est la moyenne des styles
            with torch.no_grad(): m_ = A.E.mean(0); A.av.h1.bias += m_[0]; A.sa.h1.bias += m_[1]; A.E -= m_
        sauve(A, S + '-attaque.json'); open(S + '-defense.json', 'w').write(open(fd).read()); torch.save({'va': VT.state_dict(), 'vd': VT.state_dict(), 'vt': VT.state_dict(), **({'tetes': {x: torch.cat([HW.data[i], HB.data[i][None]]).clone() for i, x in enumerate(noms)}} if TE_ else {}), **({'styles': {x: A.E.data[i].flatten().clone() for i, x in enumerate(noms)}} if ST_ else {}), 'atv': {'tours': float(tour), 'envers': K / 1000, **({'note': 1.} if NO_ else {})}}, S + '-etat.pt')
    t0 = vu = time.time(); FIN = t0 + 60 * num('MINUTES', 10); tour = 0; krs = 0.; ch = [0., 0.]; ps, pr, no = [], [], []; print(f"{len(np.unique(m[:, 0]))} buts, {len(m)} photos{' · départ · ' + mesure() if num('DEPART', 1) else ''}", flush=True)
    while time.time() < FIN:
        J.L.jeu_tenu(int(num('TENU', 0))); t1 = time.time(); a = enA(); LT, KD, r_ = [], [], []; SU2 and J.noteur2(corr()); note2 = lambda ix: SU2 and TE_ and J.noteur2(corr(pos[ix]))
        if RE and not SI and time.time() - tb > 480: tb = time.time(); BQ = J.banque((a, D[int(rng.integers(len(D)))]), (a, D[int(rng.integers(len(D)))]), RP, g, 2400, xa=RX, xd=1e9, dmax=1e9); g += 2400
        if RF and manque is None:   # ce que d'anciennes attaques réussissaient contre chaque défense, sur les mêmes moments : là où la nôtre fait moins bien, elle joue plus souvent
            tx = lambda q, x: (lambda o: o[1] / o[0])(J.sortie((q, x), (q, x), J.reglages_match(3, 1800, avance=True), mo[:300], 991000, 300, ordre=True, xs=1e9, duree=RT)[0]); un = {}; cle = E.get('DEFS', '').split(','); ref = []
            for i, x in enumerate(D):
                k = ([fd] + cle)[i]; mo = moments(i); un[k] = un.get(k) or (lambda t_: (max(t_), tx(ap(i), x), int(np.argmax(t_))))([tx(q, x) for q in RF]); ref.append(un[k])
            ref = np.array(ref); meil = ref[:, 2].astype(int); su = ref[:, 1].copy(); manque = np.clip(1 - ref[:, 1] / np.maximum(ref[:, 0], 1e-3), 0, 1); print('manque face aux anciennes attaques :', ' '.join(f'{100 * z:.0f}' for z in manque), '%', flush=True)
        if RE: ix = qui(); x = D[ix]; nr = int(RE * N); mo = moments(ix); note2(ix); o, X = J.sortie((ap(ix), x), (ap(ix), x), J.reglages_match(3, 1800, tire=(1, int(rng.random() < TQ)), **cout), mo[rng.choice(len(mo), nr)], g, nr, garde=True, ordre=True, xs=1e9, duree=RT, cout=num('COUT', 0)); g += nr; LT += X; KD += [pos[ix]] * len(X); rappelle(ix, X); pr.append(o[1] / o[0]); su[ix] = pr[-1] if np.isnan(su[ix]) else .8 * su[ix] + .2 * pr[-1]
        for _ in range(3):
            if SANS:   # pas de photos : encore de vrais moments, contre d'autres défenses
                ix = qui(); x = D[ix]; nr = N // 3; mo = moments(ix); note2(ix); o, X = J.sortie((ap(ix), x), (ap(ix), x), J.reglages_match(3, 1800, tire=(1, int(rng.random() < TQ)), **cout), mo[rng.choice(len(mo), nr)], g, nr, garde=True, ordre=True, xs=1e9, duree=RT, cout=num('COUT', 0)); g += nr; LT += X; KD += [pos[ix]] * len(X); rappelle(ix, X); r_.append(num('CIBLE', .5)); su[ix] = o[1] / o[0] if np.isnan(su[ix]) else .9 * su[ix] + .1 * o[1] / o[0]; continue
            ix = qui() if DUR else 0 if rng.random() < .4 else int(rng.integers(len(D))); x = D[ix]; note2(ix); o, X = J.sortie((ap(ix), x), (ap(ix), x), J.reglages_match(3, 1800, tire=(1, int(rng.random() < TQ)), **cout), prends(tr, K, N // 3), g, N // 3, garde=True, ordre=True, xs=1e9, duree=int(K) + MG, cout=num('COUT', 0)); g += N; LT += X; KD += [pos[ix]] * len(X); r_.append(o[1] / o[0])
        ps.append(np.mean(r_)); q = np.mean(ps[-3:]); c = num('CIBLE', .5); K = float(np.clip(K + num('KPAS', 6) * (1 if q > c + .03 else -1 if q < c - .03 else 0), 24, 480)); LM = []
        if LA and NA: x = D[int(rng.integers(len(D)))]; h = int(rng.random() < .5); _, LM = J.match((a, D0), (dep, x), J.reglages_match(3, 1800, entier=False, tire=(h, 0), garde=(1, 0), **cout), g, NA, garde=True); g += NA
        J.libere(a); [J.libere(z_) for z_ in AS.values()]; AS.clear(); J.L.jeu_tenu(0); T = torch.from_numpy(np.concatenate(LT)); IX = torch.from_numpy(np.concatenate([np.full(len(x), k) for x, k in zip(LT, KD)])); del LT; t2 = time.time(); ch[0] += t2 - t1; tour += 1; d, k_ = lit(T); d = (*d, IX); n = len(k_); lots = [slice(i, i + 32768) for i in range(0, n, 32768)]
        with torch.no_grad(): v = torch.cat([vaut(prend(d, s), IX[s]) for s in lots])
        l0, tir = pesees(A, d, k_, lots)
        Z = [T[:, FIXE + j].numpy().copy() for j in (2, 3, 5)]; adv = np.empty(n, np.float32); p = lambda x: ct.c_void_p(x.ctypes.data)
        if NO_:
            with torch.no_grad(): f0 = torch.cat([PH(prend(d, s)) for s in lots]).clamp(-1 if SUI else 0, 1); f = ((f0 + v).clamp(-1, 1) if SU2 else f0).numpy()
            h = (Z[1] > 1.1) & (Z[1] < 1.4); Z[0][h] += f[h]; J.L.jeu_gae2(p(f), p(Z[0]), p(Z[1]), p(Z[2]), ct.c_int64(n), ct.c_float(g15), ct.c_float(lan), p(adv)); adv = torch.from_numpy(adv); ret = adv + torch.from_numpy(f) - f0 if SU2 else adv.clone(); adv = adv if SU2 else adv - v; no.append((float(v.mean() if SU2 else ret.mean()), float(f.mean())))   # SUIT : la note corrigée (PH + VT) sert partout, et VT apprend ce qui lui manque pour dire vrai
        else: J.L.jeu_gae2(p(v.numpy()), p(Z[0]), p(Z[1]), p(Z[2]), ct.c_int64(n), ct.c_float(g15), ct.c_float(lam), p(adv)); adv = torch.from_numpy(adv); ret = adv + v
        adv = (adv - adv.mean()) / (adv.std() + 1e-6); stop = chauffe = tour <= int(num('CHAUFFE', 5)); na = 0; kls = 0.
        if LM:
            M = torch.from_numpy(np.concatenate(LM)); del LM; M = M[M[:, 0] < 1.5]; M = M[torch.randperm(len(M))[:40000]]; da, _ = lit(M); na = len(M); w_ = torch.where(760 - M[:, 2] * 300 > 100, LAX, 1.)
            with torch.no_grad(): la = torch.cat([torch.log_softmax(A0(prend(da, slice(i, i + 32768))), 1) for i in range(0, na, 32768)])
        if LR_: Yr, yr, wr = (torch.cat(z) for z in zip(*LR_)); LR_.clear(); dr, _ = lit(Yr); nr_ = len(Yr)
        else: nr_ = 0
        if CH:   # chaque pas ne prend que CH lignes, choisies selon ce qu'elles apprennent ; autant de pas qu'avec toutes les lignes
            nb = EP * -(-n // LOT)
            for (jv, wv), (j, w) in zip(tire((v - ret).abs(), nb, CH), tire(tir * adv.abs(), nb, CH)):
                lv = (wv * (vaut(prend(d, jv), IX[jv]) - ret[jv]) ** 2).mean(); ov.zero_grad(); lv.backward(); ov.step()
                if stop: continue
                l = torch.log_softmax(A(prend(d, j)), 1); q = l.gather(1, k_[j][:, None])[:, 0] - l0[j]; ra = q.exp(); h = -(l.exp() * l.clamp(min=-50)).sum(1); pe = -(w * (torch.min(ra * adv[j], ra.clamp(.8, 1.2) * adv[j]) + ENT * h)).mean()
                if nr_: i = torch.randint(nr_, (CH // 2,)); lm = torch.log_softmax(A(prend(dr, i)), 1); kr = (yr[i].exp() * (yr[i] - lm).clamp(-50, 50)).sum(1); pe = pe + RAP * (wr[i] * kr).mean(); krs = float(kr.detach().mean())
                op.zero_grad(); pe.backward(); nn.utils.clip_grad_norm_(A.parameters(), .5); op.step(); pas += 1; kls = .9 * kls + .1 * float((w * (ra - 1 - q)).mean().detach())
                if kls > 1.5 * KL: stop = True
        for ep in range(0 if CH else EP):
            for j in torch.randperm(n).split(LOT):
                x = prend(d, j); lv = ((vaut(x, IX[j]) - ret[j]) ** 2).mean(); ov.zero_grad(); lv.backward(); ov.step()
                if stop: continue
                l = torch.log_softmax(A(x), 1); q = l.gather(1, k_[j][:, None])[:, 0] - l0[j]; ra = q.exp(); h = -(l.exp() * l.clamp(min=-50)).sum(1).mean(); pe = -torch.min(ra * adv[j], ra.clamp(.8, 1.2) * adv[j]).mean() - ENT * h
                if na: i = torch.randint(na, (LOT // 2,)); lm = torch.log_softmax(A(prend(da, i)), 1); pe = pe + LA * ((la[i].exp() * (la[i] - lm).clamp(-50, 50)).sum(1) * w_[i]).mean()
                op.zero_grad(); pe.backward(); nn.utils.clip_grad_norm_(A.parameters(), .5); op.step()
                if float((ra - 1 - q).mean().detach()) > 1.5 * KL: stop = True
            if stop and not chauffe: break
        ch[1] += time.time() - t2; mt = time.time()
        if mt - vu > 60 * num('SUIVI', 10) or mt >= FIN: vu = mt; garde(); print(f"{(mt - t0) / 60:.0f} min · tour {tour} · jeu {ch[0] / tour:.1f} s, apprentissage {ch[1] / tour:.1f} s, {n / 1000:.0f} mille choix{f', {pas / tour:.0f} pas par tour' if CH else ''} · part de {K:.0f} images avant le but, réussit {100 * np.mean(ps[-6:]):.0f} %{f', vrais moments {100 * np.mean(pr[-20:]):.1f} %' if pr else ''}{f' (rappel : écart {krs:.2f})' if RAP and krs else ''}{' (par défense ' + ' '.join('?' if np.isnan(z) else f'{100 * z:.0f}' for z in su) + ')' if DUR else ''}{f' ; note {100 * np.mean([x[1] for x in no[-6:]]):.1f}, {"correction" if SU2 else "perdu par choix"} {1000 * np.mean([x[0] for x in no[-6:]]):.1f} millièmes' if no else ''} · {mesure()}", flush=True)
if __name__ == '__main__': main()
