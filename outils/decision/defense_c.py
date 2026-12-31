"""La défense apprend avec la note d'une situation (28 décembre 2026) : depuis de vrais moments de match, chaque placement compte tout de suite, selon ce que la situation vaut ensuite si les deux équipes jouaient comme le professeur ; plus besoin d'attendre un but encaissé. Même usage que match_c.py et envers_c.py (manche.yml) :
  python3 defense_c.py attaque.json defense.json sortie      → sortie-attaque.json (inchangée), sortie-defense.json, sortie-etat.pt
NOTE : la note (fichier -note.pt, avec son -note.json) ; ATTS : attaques en plus, séparées par des virgules ; MOMENTS (6000 par tour) ; DUREEQ (360 images) ; LAMBDAN (0,93) ; TIENTQ (0) : images pendant lesquelles il faut garder le ballon repris pour qu'il compte ; SUIT (0) : 1, la note suit l'équipe (voir envers_c.py) ; CHOISIES (0) : lignes par pas (voir envers_c.py) ; ENGAGE (0) : part des essais qui partent d'un engagement, dix secondes (31 décembre 2026 : une attaque finit par marquer 80 % des engagements contre une défense qui ne les a pas assez vus) ; DUEL (0) : coût d'une seconde de duel pour le ballon, pour chaque défenseur qui y est ; ANCRE : poids de l'écart à la défense de départ (0,1) ; BETA (1) : préférences de départ multipliées par BETA, 0,5 rend la défense curieuse ; ENT (0,003), LR (3e-4), KL (0,02), EPOQUES (3), LOT (8192), CHAUFFE (5), GAMMA (0,99), MINUTES, SUIVI, GRAINE, ETAT, BASE (défense de départ pour l'écart et la comparaison)."""
import os, sys, time, json, ctypes as ct, numpy as np
for k, v in dict(LIBRE=1, DEUX=1, MARGES=1, FRAPPER=1, LANCER=1, FRAPPERQ=1).items(): os.environ.setdefault(k, str(v))
import torch, torch.nn as nn
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from equipe_c import *; from duel_c import Defense, chargeq, couchesq, ecrit; from jeu_c import Jeu
def main():
    fa, fd, S = sys.argv[1:4]; J = Jeu(); J.pas = int(num('PAS', 8)); rng = np.random.default_rng(GR); D, D0, VD = Defense(), Defense(), Valeur(); chargeq(D, fd); chargeq(D0, E.get('BASE') or fd); be = num('BETA', 1); [x.mul_(be) for x in (D.sans.weight.data, D.sans.bias.data)] if be != 1 else None; lj = lambda f: json.load(open(f)); J.noteur(lj(E['NOTE'][:-3] + '.json')); J.L.match_defense_tient(int(num('TIENTQ', 0))); g15, lan, T_ = num('GAMMA', .99), num('LAMBDAN', .93), int(num('DUREEQ', 360))
    SU2 = num('SUIT', 0) > 0; SU2 and [nn.init.zeros_(q) for q in VD.v.parameters()]
    if E.get('ETAT') and os.path.exists(E['ETAT']):
        z = torch.load(E['ETAT'])
        if 'defense' in z['atv']: VD.load_state_dict(z['vd'])
    fe = fa[:-len('attaque.json')] + 'etat.pt'   # la correction de la note, apprise par l'attaque d'en face (envers_c.py, SUIT) : ce que vaut vraiment un ballon repris
    if SU2 and os.path.exists(fe):
        z = torch.load(fe)
        if 'note' in z['atv'] and z['vt']['v.weight'].shape[1] == D2: J.noteur2({k: [z['vt'][('t.' if k != 'v' else '') + k + q].numpy() for q in ('.weight', '.bias')] for k in ('t1', 't2', 'o1', 'o2', 'h1', 'h2', 'v')}); print('note corrigée par', fe, flush=True)
    op, ov = torch.optim.Adam(D.parameters(), num('LR', 3e-4), eps=1e-5), torch.optim.Adam(VD.parameters(), 5e-4); a0 = J.equipe(lj(fa)); AT = [a0] + [J.equipe(lj(f)) for f in E.get('ATTS', '').split(',') if f]; P_ = lambda L: {k: (c.weight.detach().numpy(), c.bias.detach().numpy()) for k, c in L.items()}; enD = lambda P=D: J.defense(P_(couchesq(P))); dep = enD(D0); ICI = os.path.dirname(os.path.abspath(__file__)) + '/poids/match-'; f6 = (J.equipe(lj(ICI + '6-attaque.json')), J.defense(lj(ICI + '6-defense.json'))); a4 = J.equipe(lj(ICI + '4-attaque.json'))
    RB = J.reglages_match(3, 1800, entier=False, hasard=.8, ouvert=.6, avance=True); BR = J.banque(f6, f6, RB, 9790000, 1600, xa=-1e9, xd=1e9, dmax=1e9); cout = dict(dedit=num('DEDIT', .005), choc=num('CHOC', .005), duel=num('DUEL', 0), hasard=.8, avance=True); N, EP, LOT, KL, ENT, LA = int(num('MOMENTS', 6000)), int(num('EPOQUES', 3)), int(num('LOT', 8192)), num('KL', .02), num('ENT', .003), num('ANCRE', .1); g = (800 + GR) * 1000000000; BQ, tb = None, -1e9; CH = int(num('CHOISIES', 0)); pas = 0; EG = num('ENGAGE', 0)
    def mesure():
        d = enD(); t = []
        for nom, a in (('match-4', a4), ('la nôtre', a0)): o, _ = J.defend((a, d), (a, d), RB, BR, 9795000, 1000, ordre=True, duree=600); t.append(f"{nom} {100 * o[2] / o[0]:.1f} % de buts, {100 * o[1] / o[0]:.0f} % repris{f' et gardés, {100 * o[6] / o[0]:.0f} % reperdus' if num('TIENTQ', 0) else ''}, rapporte {1000 * o[5] / o[0]:.0f}")
        b, _ = J.match((a0, d), (a0, dep), J.reglages_match(3, 7200, avance=True), 9700000, 400); v = b['victoires']; c, _ = J.match((a0, d), (a0, d), J.reglages_match(3, 7200, avance=True), 9760000, 200); mi = c['images'] / 3600; J.libere(d)
        return f"mille moments, attaque de {' ; '.join(t)} | contre départ {v[0]}-{b['nuls']}-{v[1]} ({(v[0] + b['nuls'] / 2) / 4:.1f} %), {b['buts'][0] / 400:.2f} à {b['buts'][1] / 400:.2f} | contre elle-même, par minute : {sum(c['buts']) / mi:.2f} but, {sum(c['passes']) / mi:.1f} passes, {sum(c['pertes']) / mi:.1f} pertes, mêlée {100 * c['melee'] / c['images']:.0f} %"
    def garde(): open(S + '-attaque.json', 'w').write(open(fa).read()); ecrit(couchesq(D), S + '-defense.json'); torch.save({'va': VD.state_dict(), 'vd': VD.state_dict(), 'vt': VD.state_dict(), 'atv': {'tours': float(tour), 'defense': 1.}}, S + '-etat.pt')
    t0 = vu = time.time(); FIN = t0 + 60 * num('MINUTES', 10); tour = 0; ch = [0., 0.]; no = []; num('DEPART', 1) and print('départ ·', mesure(), flush=True)
    while time.time() < FIN:
        t1 = time.time(); d = enD(); L = []
        if time.time() - tb > 480: tb = time.time(); BQ = J.banque((AT[int(rng.integers(len(AT)))], d), (AT[int(rng.integers(len(AT)))], d), RB, g, 2400, xa=-1e9, xd=1e9, dmax=1e9); g += 2400; BK = J.banque((a0, d), (a0, d), J.reglages_match(3, 30, entier=False, hasard=0, avance=True), g, 3000, xa=-1e9, xd=1e9, dmax=1e9) if EG else None; g += 3000
        for _ in range(4):
            a = AT[int(rng.integers(len(AT)))]; B_ = BK if EG and rng.random() < EG else BQ; h = int(rng.random() < .5); o, X = J.defend((a, d), (a, d), J.reglages_match(3, 1800, tire=(h, h), **cout), B_, g, N // 4, garde=True, duree=600 if B_ is BK else T_); g += N; L += X; no.append(o)
        J.libere(d); T = torch.from_numpy(np.concatenate(L)); del L; t2 = time.time(); ch[0] += t2 - t1; tour += 1; d, k_ = lit(T); n = len(k_); lots = [slice(i, i + 32768) for i in range(0, n, 32768)]
        with torch.no_grad(): v = torch.cat([VD(prend(d, s)) for s in lots])
        l0, tir = pesees(D, d, k_, lots)
        f = T[:, FIXE + 7].numpy().copy() + (v.numpy() if SU2 else 0); Z = [T[:, FIXE + j].numpy().copy() for j in (2, 3, 5)]; adv = np.empty(n, np.float32); p = lambda x: ct.c_void_p(x.ctypes.data); J.L.jeu_gae2(p(f), p(Z[0]), p(Z[1]), p(Z[2]), ct.c_int64(n), ct.c_float(g15), ct.c_float(lan), p(adv)); adv = torch.from_numpy(adv); ret = adv + v if SU2 else adv.clone(); adv = adv if SU2 else adv - v; adv = (adv - adv.mean()) / (adv.std() + 1e-6); stop = chauffe = tour <= int(num('CHAUFFE', 5))
        if CH:   # voir envers_c.py
            nb = EP * -(-n // LOT); kls = 0.
            for (jv, wv), (j, w) in zip(tire((v - ret).abs(), nb, CH), tire(tir * adv.abs(), nb, CH)):
                lv = (wv * (VD(prend(d, jv)) - ret[jv]) ** 2).mean(); ov.zero_grad(); lv.backward(); ov.step()
                if stop: continue
                x = prend(d, j); l = torch.log_softmax(D(x), 1); q = l.gather(1, k_[j][:, None])[:, 0] - l0[j]; ra = q.exp(); h = -(l.exp() * l.clamp(min=-50)).sum(1); pe = -(w * (torch.min(ra * adv[j], ra.clamp(.8, 1.2) * adv[j]) + ENT * h)).mean()
                if LA:
                    with torch.no_grad(): la = torch.log_softmax(D0(x), 1)
                    pe = pe + LA * (w * (la.exp() * (la - l).clamp(-50, 50)).sum(1)).mean()
                op.zero_grad(); pe.backward(); nn.utils.clip_grad_norm_(D.parameters(), .5); op.step(); pas += 1; kls = .9 * kls + .1 * float((w * (ra - 1 - q)).mean().detach())
                if kls > 1.5 * KL: stop = True
        for ep in range(0 if CH else EP):
            for j in torch.randperm(n).split(LOT):
                x = prend(d, j); lv = ((VD(x) - ret[j]) ** 2).mean(); ov.zero_grad(); lv.backward(); ov.step()
                if stop: continue
                l = torch.log_softmax(D(x), 1); q = l.gather(1, k_[j][:, None])[:, 0] - l0[j]; ra = q.exp(); pe = -torch.min(ra * adv[j], ra.clamp(.8, 1.2) * adv[j]).mean() + ENT * (l.exp() * l.clamp(min=-50)).sum(1).mean()
                if LA:
                    with torch.no_grad(): la = torch.log_softmax(D0(x), 1)
                    pe = pe + LA * (la.exp() * (la - l).clamp(-50, 50)).sum(1).mean()
                op.zero_grad(); pe.backward(); nn.utils.clip_grad_norm_(D.parameters(), .5); op.step()
                if float((ra - 1 - q).mean().detach()) > 1.5 * KL: stop = True
            if stop and not chauffe: break
        ch[1] += time.time() - t2; mt = time.time()
        if mt - vu > 60 * num('SUIVI', 10) or mt >= FIN: vu = mt; garde(); o = np.sum(no[-40:], 0); print(f"{(mt - t0) / 60:.0f} min · tour {tour} · jeu {ch[0] / tour:.1f} s, apprentissage {ch[1] / tour:.1f} s, {n / 1000:.0f} mille choix{f', {pas / tour:.0f} pas par tour' if CH else ''} · à l'entraînement {100 * o[2] / o[0]:.1f} % de buts, {100 * o[1] / o[0]:.0f} % repris, {100 * o[6] / o[0]:.0f} % reperdus, rapporte {1000 * o[5] / o[0]:.0f} · {mesure()}", flush=True)
if __name__ == '__main__': main()
