"""Des équipes complètes apprennent en jouant l'une contre l'autre, en match (jeu en C ; js/match-jeu.js pour le labo). 26 décembre 2026.
  python3 match_c.py attaque.json defense.json sortie      → sortie-attaque.json, sortie-defense.json, et une copie toutes les JALON minutes
N : joueurs de champ ; MINUTES ; PARTIES (par tour) ; DUREE (images au plus par partie ; elle s'arrête au premier but) ; HASARD : part des départs en plein jeu ; ANCIEN : part des parties contre d'anciennes versions de l'équipe ; COPIE : minutes entre deux anciennes versions ;
G15 : décote pour 15 images (0,99) ; LAMBDA ; DEDIT, CHOC : coûts ; LR, LRQ, ENT, ENTQ, KL, EPOQUES, LOT, GRAINE ; SUIVI ; MUET, MUETQ ; AVANCE=1 : le receveur choisit dès que la passe part ; CIBLE : buts par partie visés à l'entraînement (0 : sans) ; la vitesse des joueurs qui défendent suit, à partir de VITE0, pour qu'il y ait toujours assez de buts pour apprendre ; le suivi se mesure toujours à pleine vitesse ; REFS : paires de référence « attaque:défense », séparées par des virgules, jouées à chaque suivi avec l'équipe de départ.
Récompense : +1 au but marqué, −1 au but encaissé, la même pour toute l'équipe, à travers les pertes et les reprises de balle."""
import sys, os, json, time, ctypes as ct, numpy as np, torch, torch.nn as nn
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from jeu_c import Jeu, phrase_match; from equipe_c import Reseau, Valeur, charge, couches, lit, prend, num, E, GR, C, MUET, FIXE; from duel_c import Defense, couchesq, ecrit
def main():
    J = Jeu(coeurs=C); fa, fd, S = sys.argv[1:4]; N = int(num('N', 3)); NP, ANC, DUREE = int(num('PARTIES', 800)), num('ANCIEN', 0.3), int(num('DUREE', 1800)); g15, lam, LOT, KL, EP = num('G15', 0.99), num('LAMBDA', 0.95), int(num('LOT', 8192)), num('KL', 0.02), int(num('EPOQUES', 3)); MUETQ, AV = bool(int(num('MUETQ', 0))), bool(int(num('AVANCE', 0)))
    A, D, VA, VD = Reseau(), Defense(), Valeur(), Valeur(); fa != '-' and charge(A, fa)
    if fd != '-':
        W = json.load(open(fd))
        with torch.no_grad():
            for k, c in couchesq(D).items(): c.weight.copy_(torch.tensor(W[k][0]).view_as(c.weight)); c.bias.copy_(torch.tensor(W[k][1]))
    if E.get('VALEUR') and os.path.exists(E['VALEUR']): z = torch.load(E['VALEUR']); VA.load_state_dict(z[0]); VD.load_state_dict(z[1])
    opt = {'a': torch.optim.Adam(A.parameters(), num('LR', 2e-4), eps=1e-5), 'd': torch.optim.Adam(D.parameters(), num('LRQ', 2e-4), eps=1e-5), 'va': torch.optim.Adam(VA.parameters(), 5e-4), 'vd': torch.optim.Adam(VD.parameters(), 5e-4)}; ent = {'a': num('ENT', 0.005), 'd': num('ENTQ', 0.005)}
    def enC():
        P = lambda L: {k: (c.weight.detach().numpy(), c.bias.detach().numpy()) for k, c in L.items()}; return J.equipe(P(couches(A))), J.defense(P(couchesq(D)))
    depart = enC(); anciens = [depart]; refs = [('départ', depart)] + [(z.split(':')[0].split('/')[-1].replace('-attaque', '').replace('.json', ''), (J.equipe(json.load(open(z.split(':')[0]))), J.defense(json.load(open(z.split(':')[1]))))) for z in E.get('REFS', '').split(',') if z]
    rng = np.random.default_rng(GR); cout = dict(entier=False, hasard=num('HASARD', 0.8), dedit=num('DEDIT', 0.005), choc=num('CHOC', 0.005), muet=MUET, muetq=MUETQ, avance=AV); g = (100 + GR) * 1000000000; t0 = vu = cop = jal = time.time(); FIN = t0 + 60 * num('MINUTES', 10); tour = 0; chrono = [0., 0.]; info = []; cible, vite = num('CIBLE', 0), num('VITE0', 1); NS_ = int(num('NSUIVI', 200))
    def mesure():
        moi = enC(); L = []
        for nom, x in refs + ([('avant', anciens[-1])] if len(anciens) > 1 else []): b, _ = J.match(moi, x, J.reglages_match(N, muet=MUET, muetq=MUETQ, avance=AV), 9700000, NS_); v = b['victoires']; L.append(f"contre {nom} : {v[0]}-{b['nuls']}-{v[1]}, buts {b['buts'][0] / NS_:.2f} à {b['buts'][1] / NS_:.2f}")
        b, _ = J.match(moi, moi, J.reglages_match(N, muet=MUET, muetq=MUETQ, avance=AV), 9700000, NS_); mi = b['images'] / 3600; J.libere(moi[0]); J.libere(moi[1]); return ' | '.join(L) + f" | entre elles, par minute : {sum(b['buts']) / mi:.2f} buts, {sum(b['passes']) / mi:.1f} passes, {sum(b['pertes']) / mi:.1f} pertes, {sum(b['contacts']) / mi:.1f} contacts · demi-tours {100 * b['demi'] / max(1, b['courses']):.1f} % et {100 * b['demiq'] / max(1, b['coursesq']):.1f} %"
    def garde(f): ecrit(couches(A), f + '-attaque.json'); ecrit(couchesq(D), f + '-defense.json')
    def ppo(P, V, d, K, l0, adv, ret, nom, chauffe):
        n = len(K); adv = (adv - adv.mean()) / (adv.std() + 1e-6); stop = chauffe; op, ov = opt[nom], opt['v' + nom]
        for ep in range(EP):
            for j in torch.randperm(n).split(LOT):
                x = prend(d, j); lv = ((V(x) - ret[j]) ** 2).mean(); ov.zero_grad(); lv.backward(); ov.step()
                if stop: continue
                l = torch.log_softmax(P(x), 1); q = l.gather(1, K[j][:, None])[:, 0] - l0[j]; ra = q.exp(); h = -(l.exp() * l.clamp(min=-50)).sum(1).mean(); pe = -torch.min(ra * adv[j], ra.clamp(0.8, 1.2) * adv[j]).mean() - ent[nom] * h; op.zero_grad(); pe.backward(); nn.utils.clip_grad_norm_(P.parameters(), 0.5); op.step()
                if float((ra - 1 - q).mean().detach()) > 1.5 * KL: stop = True
            if stop and not chauffe: break
    print('départ · ' + mesure(), flush=True)
    while time.time() < FIN:
        t1 = time.time(); moi = enC(); LX = []; n2 = int(NP * ANC / 4); cout['vite'] = vite; r = J.reglages_match(N, DUREE, tire=(1, 1), garde=(1, 1), **cout); b, X = J.match(moi, moi, r, g, NP - 4 * n2, garde=True); g += NP; LX += X; info.append((sum(b['buts']) / b['parties'], b['images'] / b['parties'], b['trop'])); bm = np.mean([z[0] for z in info[-5:]]); vite = float(np.clip(vite + (num('PASV', 0.01) * (1 if bm > 1.1 * cible else -1 if bm < 0.9 * cible else 0) if cible else 0), 0.3, 1))
        for i in range(4 if n2 else 0):   # contre d'anciennes versions, une fois de chaque côté ; elles jouent leur préféré une fois sur deux
            x = anciens[int(rng.integers(max(0, len(anciens) - 15), len(anciens)))] if rng.random() < 0.8 else anciens[int(rng.integers(len(anciens)))]; h = int(rng.random() < 0.5); r = J.reglages_match(N, DUREE, tire=(1, h) if i % 2 == 0 else (h, 1), garde=(1, 0) if i % 2 == 0 else (0, 1), **cout); _, X = J.match(*((moi, x) if i % 2 == 0 else (x, moi)), r, g, n2, garde=True); g += n2; LX += X
        J.libere(moi[0]); J.libere(moi[1]); T = torch.from_numpy(np.concatenate(LX)); del LX; t2 = time.time(); chrono[0] += t2 - t1; tour += 1; n = len(T); ro = T[:, 0] > 1.5; ia, id_ = (~ro).nonzero()[:, 0], ro.nonzero()[:, 0]; v, l0 = torch.zeros(n), torch.zeros(n); U = {}
        for nom, P, V, i in (('a', A, VA, ia), ('d', D, VD, id_)):
            d, K = lit(T[i]); U[nom] = (d, K)
            with torch.no_grad(): v[i] = torch.cat([V(prend(d, slice(k, k + 32768))) for k in range(0, len(i), 32768)]); l0[i] = torch.cat([torch.log_softmax(P(prend(d, slice(k, k + 32768))), 1).gather(1, K[k:k + 32768, None])[:, 0] for k in range(0, len(i), 32768)])
        Z = [T[:, FIXE + k].numpy().copy() for k in (2, 3, 5)]; adv = np.empty(n, np.float32); p = lambda x: ct.c_void_p(x.ctypes.data); J.L.jeu_gae2(p(v.numpy()), p(Z[0]), p(Z[1]), p(Z[2]), ct.c_int64(n), ct.c_float(g15), ct.c_float(lam), p(adv)); adv = torch.from_numpy(adv); ret = adv + v; chauffe = tour <= int(num('CHAUFFE', 5))
        for nom, P, V, i in (('a', A, VA, ia), ('d', D, VD, id_)): ppo(P, V, *U[nom], l0[i], adv[i], ret[i], nom, chauffe)
        chrono[1] += time.time() - t2; m = time.time()
        if m - cop > 60 * num('COPIE', 5): cop = m; anciens.append(enC())
        if m - jal > 60 * num('JALON', 60): jal = m; garde(f"{S}-{(m - t0) / 60:.0f}min")
        if m - vu > 60 * num('SUIVI', 10) or m >= FIN: vu = m; garde(S); z = np.mean(info[-20:], 0); print(f"{(m - t0) / 60:.0f} min · tour {tour} · jeu {chrono[0] / tour:.1f} s, apprentissage {chrono[1] / tour:.1f} s, {n / 1000:.0f} mille choix · à l'entraînement {z[0]:.2f} but par partie de {z[1] / 60:.0f} s, défense à {vite:.2f} · " + mesure(), flush=True)
    if E.get('VALEUR'): torch.save([VA.state_dict(), VD.state_dict()], E['VALEUR'])
if __name__ == '__main__': main()
