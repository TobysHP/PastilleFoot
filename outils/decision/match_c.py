"""Des équipes complètes apprennent en jouant l'une contre l'autre, en match (jeu en C ; js/match-jeu.js pour le labo). 26 décembre 2026.
  python3 match_c.py attaque.json defense.json sortie      → sortie-attaque.json, sortie-defense.json, et une copie toutes les JALON minutes
N : joueurs de champ ; MINUTES ; PARTIES (par tour) ; DUREE (images au plus par partie ; elle s'arrête au premier but) ; HASARD : part des départs en plein jeu ; ANCIEN : part des parties contre d'anciennes versions de l'équipe ; COPIE : minutes entre deux anciennes versions ;
G15 : décote pour 15 images (0,99) ; LAMBDA ; DEDIT, CHOC : coûts ; LR, LRQ, ENT, ENTQ, KL, EPOQUES, LOT, GRAINE ; SUIVI ; MUET, MUETQ ; AVANCE=1 : le receveur choisit dès que la passe part ; CIBLE : buts par partie visés à l'entraînement (0 : sans) ; la vitesse des joueurs qui défendent suit, à partir de VITE0, pour qu'il y ait toujours assez de buts pour apprendre ; le suivi se mesure toujours à pleine vitesse ; REFS : paires de référence « attaque:défense », séparées par des virgules, jouées à chaque suivi avec l'équipe de départ.
ATELIER : parties d'attaque contre défense par tour, en plus des matchs (0 : sans), pour que l'attaque continue d'apprendre quand les matchs finissent 0 à 0 : départ près du but, formats ATFORMES=3x1,3x2,3x3,2x1, contre la défense du moment ou d'anciennes ; la vitesse des défenseurs suit la réussite de chaque format (cible ATCIBLE=0,4, départ ATVITE=0,3, ou ATVITES=3x3:0.5,2x1:0.9 format par format, pas ATPAS=0,015) et remonte vers 1. Seule l'attaque y apprend. DEFS : défenses en plus, séparées par des virgules. ECRIT : part de l'atelier jouée contre les défenseurs écrits (fonce, recule, coupe la passe, varié), à pleine vitesse : sans eux, l'attaque oublie comment battre un défenseur qui fonce (27 décembre).
GESTES : parties par tour où les gestes apprennent eux aussi, dans les situations de l'atelier (0 : gestes fixes ; gestes_c.py) ; LRG, KLG ; essais de physique, en C seulement : BALLON (0,99), FRAPPE (6) ; GAMG (décote par image), SIGMAG (log du hasard de départ) ; GDEPART : gestes de départ ; sortie-gestes.json.
PAS : images entre deux choix, pour tous (15) ; MARGES=1 : l'attaque voit la marge de chaque passe et les courses au ballon (jeu.c, marge, premier) ; FRAPPER=1 : le porteur peut frapper tout de suite, droit devant ; CALME : gain par seconde de possession sans adversaire à moins de LOIN px (75) du ballon, perdu par l'autre équipe (0 : sans) ; OUVERT : part des départs en plein jeu où l'équipe qui défend est prise à revers ; ETAT : fichier des valeurs et des vitesses de l'atelier, lu au départ s'il existe ; elles sont écrites dans sortie-etat.pt.
Récompense : +1 au but marqué, −1 au but encaissé, la même pour toute l'équipe, à travers les pertes et les reprises de balle."""
import sys, os, json, time, ctypes as ct, numpy as np, torch, torch.nn as nn
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from jeu_c import Jeu, phrase_match; from equipe_c import MARGES, Reseau, Valeur, charge, couches, lit, prend, num, E, GR, C, MUET, FIXE; from duel_c import Defense, couchesq, ecrit; from gestes_c import Gestes, phrase_gestes
def main():
    J = Jeu(coeurs=C); fa, fd, S = sys.argv[1:4]; PAS = int(num('PAS', 15)); J.pas = PAS; (E.get('BALLON') or E.get('FRAPPE')) and J.physique(num('BALLON', 0.99), num('FRAPPE', 6)); N = int(num('N', 3)); NP, ANC, DUREE = int(num('PARTIES', 800)), num('ANCIEN', 0.3), int(num('DUREE', 1800)); g15, lam, LOT, KL, EP = num('G15', 0.99), num('LAMBDA', 0.95) ** (PAS / 15), int(num('LOT', 8192)), num('KL', 0.02), int(num('EPOQUES', 3)); MUETQ, AV = bool(int(num('MUETQ', 0))), bool(int(num('AVANCE', 0)))
    A, D, VA, VD, VT = Reseau(), Defense(), Valeur(MARGES), Valeur(), Valeur(MARGES); AT, ATF = int(num('ATELIER', 0)), E.get('ATFORMES', '3x1,3x2,3x3,2x1').split(','); GE = int(num('GESTES', 0)); G = Gestes(J, num('LRG', 2e-4), num('KLG', 0.01), num('GAMG', 0.99), sigma=num('SIGMAG', -1.2)) if GE or E.get('GDEPART') else None; E.get('GDEPART') and G.charge(E['GDEPART']); infog = []; atv = {f: num('ATVITE', 0.3) for f in ATF}; atv.update({z.split(':')[0]: float(z.split(':')[1]) for z in E.get('ATVITES', '').split(',') if z and z.split(':')[0] in atv}); atp = {f: [] for f in ATF}; fa != '-' and charge(A, fa)
    if fd != '-':
        W = json.load(open(fd))
        with torch.no_grad():
            for k, c in couchesq(D).items(): c.weight.copy_(torch.tensor(W[k][0]).view_as(c.weight)); c.bias.copy_(torch.tensor(W[k][1]))
    if E.get('VALEUR') and os.path.exists(E['VALEUR']): z = torch.load(E['VALEUR']); VA.load_state_dict(z[0]); VD.load_state_dict(z[1])
    if E.get('ETAT') and os.path.exists(E['ETAT']): z = torch.load(E['ETAT']); VA.load_state_dict(z['va']); VD.load_state_dict(z['vd']); VT.load_state_dict(z['vt']); atv.update({f: v for f, v in z['atv'].items() if f in atv})
    opt = {'a': torch.optim.Adam(A.parameters(), num('LR', 2e-4), eps=1e-5), 'd': torch.optim.Adam(D.parameters(), num('LRQ', 2e-4), eps=1e-5), 'va': torch.optim.Adam(VA.parameters(), 5e-4), 'vd': torch.optim.Adam(VD.parameters(), 5e-4), 'vt': torch.optim.Adam(VT.parameters(), 5e-4)}; ent = {'a': num('ENT', 0.005), 'd': num('ENTQ', 0.005)}
    def enC():
        P = lambda L: {k: (c.weight.detach().numpy(), c.bias.detach().numpy()) for k, c in L.items()}; return J.equipe(P(couches(A))), J.defense(P(couchesq(D)))
    depart = enC(); anciens = [depart]; plus = [J.defense(json.load(open(z))) for z in E.get('DEFS', '').split(',') if z]; refs = [('départ', depart)] + [(z.split(':')[0].split('/')[-1].replace('-attaque', '').replace('.json', ''), (J.equipe(json.load(open(z.split(':')[0]))), J.defense(json.load(open(z.split(':')[1]))))) for z in E.get('REFS', '').split(',') if z]
    rng = np.random.default_rng(GR); cout = dict(entier=False, calme=num('CALME', 0), loin=num('LOIN', 75), ouvert=num('OUVERT', 0), hasard=num('HASARD', 0.8), dedit=num('DEDIT', 0.005), choc=num('CHOC', 0.005), muet=MUET, muetq=MUETQ, avance=AV); g = (100 + GR) * 1000000000; t0 = vu = cop = jal = time.time(); FIN = t0 + 60 * num('MINUTES', 10); tour = 0; chrono = [0., 0.]; info = []; cible, vite = num('CIBLE', 0), num('VITE0', 1); NS_ = int(num('NSUIVI', 200))
    def mesure():
        moi = enC(); L = []
        for nom, x in refs + ([('avant', anciens[-1])] if len(anciens) > 1 else []): b, _ = J.match(moi, x, J.reglages_match(N, muet=MUET, muetq=MUETQ, avance=AV), 9700000, NS_); v = b['victoires']; L.append(f"contre {nom} : {v[0]}-{b['nuls']}-{v[1]}, buts {b['buts'][0] / NS_:.2f} à {b['buts'][1] / NS_:.2f}")
        b, _ = J.match(moi, moi, J.reglages_match(N, muet=MUET, muetq=MUETQ, avance=AV), 9700000, NS_); mi = b['images'] / 3600; J.libere(moi[0]); J.libere(moi[1]); return ' | '.join(L) + f" | entre elles, par minute : {sum(b['buts']) / mi:.2f} buts, {sum(b['passes']) / mi:.1f} passes, {sum(b['pertes']) / mi:.1f} pertes, {sum(b['contacts']) / mi:.1f} contacts, mêlée {100 * b['melee'] / b['images']:.0f} %, au calme {100 * sum(b['calme']) / b['images']:.0f} %, {sum(b['frappes']) / mi:.1f} frappes immédiates · demi-tours {100 * b['demi'] / max(1, b['courses']):.1f} % et {100 * b['demiq'] / max(1, b['coursesq']):.1f} %"
    def pleine():   # l'attaque du moment, gestes du moment, contre les défenses fixes à pleine vitesse
        if not plus: return ''
        e = enC(); R = {f: np.mean([(lambda b: 100 * b['buts'] / b['parties'])(J.joue(e[0], J.reglages(f, libre=True, muet=MUET, D=x, avance=AV), 9800001, 300)[0]) for x in plus]) for f in ATF}; W = {f: np.mean([100 * J.joue(e[0], J.reglages(f, q, libre=True, muet=MUET, avance=AV), 9800001, 300)[0]['buts'] / 300 for q in ('fonce', 'recule', 'ligne', 'varie')]) for f in ATF}; J.libere(e[0]); J.libere(e[1]); return 'pleine vitesse ' + ' '.join(f'{f} {v:.1f} %' for f, v in R.items()) + ', défenseurs écrits ' + ' '.join(f'{f} {v:.1f} %' for f, v in W.items()) + ' · '
    def garde(f): ecrit(couches(A), f + '-attaque.json'); ecrit(couchesq(D), f + '-defense.json'); G and G.sauve(f + '-gestes.json'); torch.save({'va': VA.state_dict(), 'vd': VD.state_dict(), 'vt': VT.state_dict(), 'atv': atv}, f + '-etat.pt')
    def valeur(V, ov, d, ret):
        for ep in range(EP):
            for j in torch.randperm(len(ret)).split(LOT): lv = ((V(prend(d, j)) - ret[j]) ** 2).mean(); ov.zero_grad(); lv.backward(); ov.step()
    def ppo(P, V, d, K, l0, adv, ret, nom, chauffe, m=None):   # m : nombre de choix de match au début du lot ; la suite vient de l'atelier, dont la valeur est apprise à part
        n = len(K); m = n if m is None else m; adv = torch.cat([(x - x.mean()) / (x.std() + 1e-6) for x in (adv[:m], adv[m:]) if len(x)]); stop = chauffe; op, ov = opt[nom], opt['v' + nom]
        for ep in range(EP):
            for j in torch.randperm(n).split(LOT):
                x = prend(d, j); k = j < m
                if k.any(): lv = ((V(prend(d, j[k])) - ret[j[k]]) ** 2).mean(); ov.zero_grad(); lv.backward(); ov.step()
                if stop: continue
                l = torch.log_softmax(P(x), 1); q = l.gather(1, K[j][:, None])[:, 0] - l0[j]; ra = q.exp(); h = -(l.exp() * l.clamp(min=-50)).sum(1).mean(); pe = -torch.min(ra * adv[j], ra.clamp(0.8, 1.2) * adv[j]).mean() - ent[nom] * h; op.zero_grad(); pe.backward(); nn.utils.clip_grad_norm_(P.parameters(), 0.5); op.step()
                if float((ra - 1 - q).mean().detach()) > 1.5 * KL: stop = True
            if stop and not chauffe: break
    print('départ · ' + pleine() + mesure(), flush=True)
    while time.time() < FIN:
        t1 = time.time(); moi = enC(); LX = []; n2 = int(NP * ANC / 4); cout['vite'] = vite; r = J.reglages_match(N, DUREE, tire=(1, 1), garde=(1, 1), **cout); b, X = J.match(moi, moi, r, g, NP - 4 * n2, garde=True); g += NP; LX += X; info.append((sum(b['buts']) / b['parties'], b['images'] / b['parties'], b['trop'])); bm = np.mean([z[0] for z in info[-5:]]); vite = float(np.clip(vite + (num('PASV', 0.01) * (1 if bm > 1.1 * cible else -1 if bm < 0.9 * cible else 0) if cible else 0), 0.3, 1))
        for i in range(4 if n2 else 0):   # contre d'anciennes versions, une fois de chaque côté ; elles jouent leur préféré une fois sur deux
            x = anciens[int(rng.integers(max(0, len(anciens) - 15), len(anciens)))] if rng.random() < 0.8 else anciens[int(rng.integers(len(anciens)))]; h = int(rng.random() < 0.5); r = J.reglages_match(N, DUREE, tire=(1, h) if i % 2 == 0 else (h, 1), garde=(1, 0) if i % 2 == 0 else (0, 1), **cout); _, X = J.match(*((moi, x) if i % 2 == 0 else (x, moi)), r, g, n2, garde=True); g += n2; LX += X
        LT = []
        for f in ATF if AT else []:
            ecr = rng.random() < num('ECRIT', 0); z = rng.random(); x = None if ecr else moi[1] if z < 0.4 else plus[int(rng.integers(len(plus)))] if plus and z < 0.7 else anciens[int(rng.integers(max(0, len(anciens) - 15), len(anciens)))][1]; w = float(np.clip(atv[f] + 0.1 * rng.standard_normal(), 0, 1)); m = AT // len(ATF)
            b, X = J.joue(moi[0], J.reglages(f, ('fonce', 'recule', 'ligne', 'varie')[int(rng.integers(4))], True, MUET, D=x, tirage=True, tirageq=bool(rng.random() < 0.5), vite=w, avance=AV, dedit=cout['dedit'], choc=cout['choc']), g, m, garde=True); g += m; LT += X
            if ecr: continue
            p = b['buts'] / b['parties']; atp[f].append(p); q = np.mean(atp[f][-3:]); c = num('ATCIBLE', 0.4); atv[f] = float(np.clip(atv[f] + num('ATPAS', 0.015) * (1 if q > c + 0.03 else -1 if q < c - 0.03 else 0), 0, 1))
        LG = []
        for f in ATF if GE else []:   # les gestes : défenseurs entre leur vitesse de l'atelier et la vraie
            z = rng.random(); x = moi[1] if z < 0.3 else plus[int(rng.integers(len(plus)))] if plus else anciens[int(rng.integers(len(anciens)))][1]; m = GE // len(ATF); b, X = J.joue_gestes(moi[0], J.reglages(f, 'varie', True, MUET, D=x, tirage=bool(rng.random() < 0.5), tirageq=bool(rng.random() < 0.5), vite=float(rng.uniform(min(0.8, atv[f]), 1)), avance=AV), G.sigmas(), g, m); g += m; LG.append(X); infog.append(b)
        J.libere(moi[0]); J.libere(moi[1]); T = torch.from_numpy(np.concatenate(LX)); del LX; t2 = time.time(); chrono[0] += t2 - t1; tour += 1; n = len(T); ro = T[:, 0] > 1.5; ia, id_ = (~ro).nonzero()[:, 0], ro.nonzero()[:, 0]; v, l0 = torch.zeros(n), torch.zeros(n); U = {}
        for nom, P, V, i in (('a', A, VA, ia), ('d', D, VD, id_)):
            d, K = lit(T[i]); U[nom] = (d, K)
            with torch.no_grad(): v[i] = torch.cat([V(prend(d, slice(k, k + 32768))) for k in range(0, len(i), 32768)]); l0[i] = torch.cat([torch.log_softmax(P(prend(d, slice(k, k + 32768))), 1).gather(1, K[k:k + 32768, None])[:, 0] for k in range(0, len(i), 32768)])
        Z = [T[:, FIXE + k].numpy().copy() for k in (2, 3, 5)]; adv = np.empty(n, np.float32); p = lambda x: ct.c_void_p(x.ctypes.data); J.L.jeu_gae2(p(v.numpy()), p(Z[0]), p(Z[1]), p(Z[2]), ct.c_int64(n), ct.c_float(g15), ct.c_float(lam), p(adv)); adv = torch.from_numpy(adv); ret = adv + v; chauffe = tour <= int(num('CHAUFFE', 5))
        if LT:
            TT = torch.from_numpy(np.concatenate(LT)); del LT; dt, KT = lit(TT); nt = len(KT)
            with torch.no_grad(): vt = torch.cat([VT(prend(dt, slice(k, k + 32768))) for k in range(0, nt, 32768)]); lt = torch.cat([torch.log_softmax(A(prend(dt, slice(k, k + 32768))), 1).gather(1, KT[k:k + 32768, None])[:, 0] for k in range(0, nt, 32768)])
            Zt = [TT[:, FIXE + k].numpy().copy() for k in (2, 3, 5)]; at = np.empty(nt, np.float32); J.L.jeu_gae2(p(vt.numpy()), p(Zt[0]), p(Zt[1]), p(Zt[2]), ct.c_int64(nt), ct.c_float(g15), ct.c_float(lam), p(at)); at = torch.from_numpy(at); valeur(VT, opt['vt'], dt, at + vt); d, K = U['a']; m = len(K); w = max(d[1].shape[1], dt[1].shape[1]); u = max(d[2].shape[1], dt[2].shape[1]); el = lambda x, k: nn.functional.pad(x, (0, 0, 0, k - x.shape[1]) if x.dim() == 3 else (0, k - x.shape[1]))
            U['a'] = ((torch.cat([d[0], dt[0]]), torch.cat([el(d[1], w), el(dt[1], w)]), torch.cat([el(d[2], u), el(dt[2], u)]), torch.cat([el(d[3], w), el(dt[3], w)]), torch.cat([el(d[4], u), el(dt[4], u)]), torch.cat([d[5], dt[5]])), torch.cat([K, KT])); ppo(A, VA, *U['a'], torch.cat([l0[ia], lt]), torch.cat([adv[ia], at]), torch.cat([ret[ia], at]), 'a', chauffe, m); ppo(D, VD, *U['d'], l0[id_], adv[id_], ret[id_], 'd', chauffe)
        else:
            for nom, P, V, i in (('a', A, VA, ia), ('d', D, VD, id_)): ppo(P, V, *U[nom], l0[i], adv[i], ret[i], nom, chauffe)
        if LG: G.apprend(np.concatenate(LG)); del LG
        chrono[1] += time.time() - t2; m = time.time()
        if m - cop > 60 * num('COPIE', 5): cop = m; anciens.append(enC())
        if m - jal > 60 * num('JALON', 60): jal = m; garde(f"{S}-{(m - t0) / 60:.0f}min")
        if m - vu > 60 * num('SUIVI', 10) or m >= FIN: vu = m; garde(S); z = np.mean(info[-20:], 0); print(f"{(m - t0) / 60:.0f} min · tour {tour} · jeu {chrono[0] / tour:.1f} s, apprentissage {chrono[1] / tour:.1f} s, {n / 1000:.0f} mille choix · à l'entraînement {z[0]:.2f} but par partie de {z[1] / 60:.0f} s, défense à {vite:.2f} · " + ('atelier ' + ' '.join(f'{f} {100 * np.mean(atp[f][-5:]):.0f} % à {atv[f]:.2f}' for f in ATF) + ' · ' if AT else '') + pleine() + (phrase_gestes({k: np.sum([b[k] for b in infog[-4 * len(ATF):]], 0) for k in ('essais', 'reussis', 'rates')}) + ' · ' if GE else '') + mesure(), flush=True)
    if E.get('VALEUR'): torch.save([VA.state_dict(), VD.state_dict()], E['VALEUR'])
if __name__ == '__main__': main()
