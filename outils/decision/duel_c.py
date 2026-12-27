"""L'attaque et la défense apprennent l'une contre l'autre, avec le jeu en C (26 décembre 2026). Même apprentissage (PPO) que equipe_c.py, des deux côtés.
  python3 duel_c.py attaque.json defense.json sortie      → sortie-attaque.json, sortie-defense.json      (« - » : ce camp part de zéro)
QUI=ad (les deux), a, d ; MINUTES ; PARTIES (par tour) ; FORMES=3x3,3x2,2x2 ; ECRIT : part des parties de l'attaque contre les défenseurs écrits ; ANCIEN : part des parties contre une ancienne version de l'autre camp ;
GAGNE : gain de la défense quand elle prend le ballon (0,1) ; DEDIT, CHOC : coûts, des deux côtés ; COPIE : minutes entre deux versions gardées comme adversaires ; BAS, HAUT : équilibre, sous BAS de réussite (0,25) seule l'attaque apprend, au-dessus de HAUT (0,6) seule la défense ; LR, LRQ (défense), ENT, KL, LAMBDA, EPOQUES, LOT, GRAINE, SUIVI, NSUIVI, MUET (attaque), MUETQ (défense).
CIBLE=0.4 (avec QUI=a) : l'attaque apprend contre plusieurs défenses fixes (defense.json : une liste séparée par des virgules, « ecrite » pour les défenseurs écrits), ralenties ; leur vitesse remonte vers 1 tant que l'attaque marque plus que la cible. VITE0 : vitesse de départ.
La défense : 10 choix (rester, 8 courses, aller au ballon), récompense −(1 − images/1500) sur un but encaissé, +GAGNE quand elle prend le ballon, 0 au bout du temps."""
import sys, os, json, time, ctypes as ct, numpy as np, torch, torch.nn as nn
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from jeu_c import Jeu, phrase; from equipe_c import Tronc, Reseau, Valeur, charge, couches, lit, prend, num, E, GR, C, D2, LIBRE, MUET, FIXE
FRAPPERQ = bool(int(num('FRAPPERQ', 0)))   # FRAPPERQ=1 : un défenseur a un choix de plus, aller au ballon et le frapper dès qu'il est à portée (FRAPPERQ0 : préférence de départ, par rapport à « aller au ballon »)
class Defense(nn.Module):
    def __init__(s): super().__init__(); s.t = Tronc(); s.sans = nn.Linear(D2, 11 if FRAPPERQ else 10)
    def forward(s, d): return s.sans(s.t(*d[:5])[1])
def couchesq(P): return {**{k: getattr(P.t, k) for k in ('t1', 't2', 'o1', 'o2', 'h1', 'h2')}, 'sans': P.sans}
def chargeq(P, f):
    W = json.load(open(f))
    with torch.no_grad():
        for k, c in couchesq(P).items():
            w, b = torch.tensor(W[k][0]).view(len(W[k][1]), -1), list(W[k][1]); a = c.weight.shape[0] - len(b)
            if a > 0: w = torch.cat([w, w[-1:]]); b += [b[-1] + num('FRAPPERQ0', 0)]   # le choix « frapper » n'existait pas : au départ, aussi souvent que « aller au ballon », dont c'est la suite
            c.weight.copy_(w); c.bias.copy_(torch.tensor(b))
def ecrit(L, f): json.dump({k: [[round(float(v), 4) for v in c.weight.detach().numpy().ravel()], [round(float(v), 4) for v in c.bias.detach().numpy()]] for k, c in L.items()}, open(f + '.tmp', 'w')); os.replace(f + '.tmp', f)
class Eleve:
    """un camp : son réseau, sa valeur, et un tour d'apprentissage sur ses choix"""
    def __init__(s, J, P, noms, fait, lr): s.J, s.P, s.V, s.noms, s.fait, s.tour = J, P, Valeur(), noms, fait, 0; s.op = torch.optim.Adam(P.parameters(), lr, eps=1e-5); s.ov = torch.optim.Adam(s.V.parameters(), 5e-4); s.LOT, s.KL, s.ENT, s.LAM, s.EP = int(num('LOT', 8192)), num('KL', 0.02), num('ENT', 0.01), num('LAMBDA', 0.95), int(num('EPOQUES', 4))
    def enC(s): return s.fait({k: (c.weight.detach().numpy(), c.bias.detach().numpy()) for k, c in s.noms(s.P).items()})
    def apprend(s, A):
        s.tour += 1; P, V, J = s.P, s.V, s.J; d, K = lit(A); n = len(K); b = 32768
        with torch.no_grad(): v = torch.cat([V(prend(d, slice(i, i + b))) for i in range(0, n, b)]); l0 = torch.cat([torch.log_softmax(P(prend(d, slice(i, i + b))), 1).gather(1, K[i:i + b, None])[:, 0] for i in range(0, n, b)])
        R, Z = A[:, FIXE + 2].numpy().copy(), A[:, FIXE + 3].numpy().copy(); adv = np.empty(n, np.float32); p = lambda x: ct.c_void_p(x.ctypes.data); J.L.jeu_gae(p(v.numpy()), p(R), p(Z), ct.c_int64(n), ct.c_float(s.LAM), p(adv)); adv = torch.from_numpy(adv); ret = adv + v; adv = (adv - adv.mean()) / (adv.std() + 1e-6); chauffe = s.tour <= int(num('CHAUFFE', 3)); stop = chauffe
        for ep in range(s.EP):
            for j in torch.randperm(n).split(s.LOT):
                x = prend(d, j); lv = ((V(x) - ret[j]) ** 2).mean(); s.ov.zero_grad(); lv.backward(); s.ov.step()
                if stop: continue
                l = torch.log_softmax(P(x), 1); q = l.gather(1, K[j][:, None])[:, 0] - l0[j]; ra = q.exp(); ent = -(l.exp() * l.clamp(min=-50)).sum(1).mean(); pe = -torch.min(ra * adv[j], ra.clamp(0.8, 1.2) * adv[j]).mean() - s.ENT * ent; s.op.zero_grad(); pe.backward(); nn.utils.clip_grad_norm_(P.parameters(), 0.5); s.op.step()
                if float((ra - 1 - q).mean().detach()) > 1.5 * s.KL: stop = True
            if stop and not chauffe: break
def main():
    J = Jeu(coeurs=C); QUI = E.get('QUI', 'ad'); F = E.get('FORMES', '3x3,3x2,2x2'); N = int(num('PARTIES', 4000)); ECR, ANC = num('ECRIT', 0.1), num('ANCIEN', 0.3); fa, fd, S = sys.argv[1:4]; MUETQ = bool(int(num('MUETQ', 0)))
    a = Eleve(J, Reseau(), couches, J.equipe, num('LR', 2e-4)); fa != '-' and charge(a.P, fa); d = Eleve(J, Defense(), couchesq, J.defense, num('LRQ', 3e-4))
    if num('CIBLE', 0) > 0: return echelle(J, a, fd.split(','), F, N, S)
    if fd != '-': chargeq(d.P, fd)
    cout = dict(tirage=True, dedit=num('DEDIT', 0.01), choc=num('CHOC', 0.01), gagne=num('GAGNE', 0.1)); regle = lambda f, **k: J.reglages(f, 'varie', LIBRE, MUET, muetq=MUETQ, **k); rng = np.random.default_rng(GR); a0, d0 = a.enC(), d.enC(); PA, PD = [a0], [d0]; NS_ = int(num('NSUIVI', 1000)); t0 = time.time(); FIN = t0 + 60 * num('MINUTES', 10); g = (100 + GR) * 1000000000; chrono = [0., 0.]; tour = 0; vu = cop = t0; BAS, HAUT = num('BAS', 0.25), num('HAUT', 0.6); reussite = None; seuls = {'a': 0, 'd': 0, 'ad': 0}; hist = []
    def mesure():
        ea, ed = a.enC(), d.enC(); L = []; FF = list(dict.fromkeys(F.split(',')))[:3]; p = lambda b: f"{100 * b['buts'] / b['parties']:.0f}"
        if 'a' in QUI: L.append('attaque contre défenseurs écrits ' + ' '.join(f + ' ' + p(J.joue(ea, regle(f), 9700000, NS_)[0]) for f in FF))
        if 'd' in QUI: B = [J.joue(a0, regle(f, D=ed), 9700000, NS_)[0] for f in FF]; L.append('attaque du départ contre défense ' + ' '.join(f + ' ' + p(b) for f, b in zip(FF, B)) + f" (hors temps {100 * np.mean([b['temps'] / b['parties'] for b in B]):.0f} %)")
        B = [J.joue(ea, regle(f, D=ed), 9700000, NS_)[0] for f in FF]; m = {k: sum(b[k] for b in B) for k in B[0]}; L.append('entre elles ' + ' '.join(f + ' ' + p(b) for f, b in zip(FF, B)) + f" (hors temps {100 * m['temps'] / m['parties']:.0f} %, passes {m['passes'] / m['parties']:.1f}, contacts attaque {100 * m['avecContact'] / m['parties']:.0f} % défense {100 * m['avecContactq'] / m['parties']:.0f} %, demi-tours {100 * m['demi'] / max(1, m['courses']):.1f} % et {100 * m['demiq'] / max(1, m['coursesq']):.1f} %)"); J.libere(ea); J.libere(ed); return ' | '.join(L)
    print('départ · ' + mesure(), flush=True)
    while time.time() < FIN:
        t1 = time.time(); qui = QUI if len(QUI) == 1 or reussite is None else 'a' if reussite < BAS else 'd' if reussite > HAUT else 'ad'; seuls[qui] += 1; ea, ed = (a.enC() if 'a' in QUI else a0), (d.enC() if 'd' in QUI else d0); LA, LD = [], []; n1 = int(N * (1 - ANC - (ECR if 'a' in qui else 0))); vieux = lambda P: P[int(rng.integers(max(0, len(P) - 20), len(P)))] if rng.random() < 0.8 else P[int(rng.integers(len(P)))]
        def joue(x, y, n, garde):
            nonlocal g
            b, L = J.joue(x, regle(F, D=y, garde=garde, **cout), g, n, garde=True); g += n; A = np.concatenate(L); q = A[:, 0] > 1.5
            if garde < 2: LA.append(A[~q])
            if garde > 0: LD.append(A[q])
            return b['buts'] / b['parties']
        p = joue(ea, ed, n1, {'ad': 1, 'a': 0, 'd': 2}[qui]); reussite = p if reussite is None else 0.7 * reussite + 0.3 * p; hist.append(p); k = 1 if len(qui) == 1 else 2; n2 = int(N * ANC / k)
        for _ in range(2):
            if 'a' in qui and n2: joue(ea, vieux(PD), n2 // 2, 0)
            if 'd' in qui and n2: joue(vieux(PA), ed, n2 // 2, 2)
        if 'a' in qui and ECR: joue(ea, None, int(N * ECR), 0)
        if 'a' in QUI: J.libere(ea)
        if 'd' in QUI: J.libere(ed)
        t2 = time.time(); chrono[0] += t2 - t1; tour += 1
        if 'a' in qui: a.apprend(torch.from_numpy(np.concatenate(LA)))
        if 'd' in qui: d.apprend(torch.from_numpy(np.concatenate(LD)))
        chrono[1] += time.time() - t2
        if time.time() - cop > 60 * num('COPIE', 4): cop = time.time(); 'a' in QUI and PA.append(a.enC()); 'd' in QUI and PD.append(d.enC())
        if time.time() - vu > 60 * num('SUIVI', 5) or time.time() >= FIN:
            vu = time.time(); print(f"{(vu - t0) / 60:.0f} min · tour {tour} · jeu {chrono[0] / tour:.1f} s, apprentissage {chrono[1] / tour:.1f} s · tours attaque seule {seuls['a']}, défense seule {seuls['d']}, les deux {seuls['ad']} · au hasard {100 * np.mean(hist[-10:]):.1f} % · " + mesure(), flush=True); ecrit(couches(a.P), S + '-attaque.json'); ecrit(couchesq(d.P), S + '-defense.json')
def echelle(J, a, L, F, N, S):
    """l'attaque seule, contre des défenses fixes dont la vitesse suit ses progrès : elle garde ainsi toujours quelque chose à apprendre"""
    D = {f.split('/')[-1].replace('-defense', '').replace('.json', ''): None if f == 'ecrite' else J.defense(json.load(open(f))) for f in L}; noms = list(D); cible, v, rng = num('CIBLE', 0.4), num('VITE0', 0.3), np.random.default_rng(GR); FF = list(dict.fromkeys(F.split(','))); PAQ = int(num('PAQUETS', 8)); g = (100 + GR) * 1000000000; t0 = vu = time.time(); FIN = t0 + 60 * num('MINUTES', 10); tour = 0; hist = []; chrono = [0., 0.]; meilleur = -1.
    cout = dict(tirage=True, dedit=num('DEDIT', 0.01), choc=num('CHOC', 0.01)); NS_ = int(num('NSUIVI', 400)); test = [n for n in noms if D[n]][:int(num('NTEST', 4))]
    def mesure():
        e = a.enC(); R = {(f, n, w): (lambda b: 100 * b['buts'] / b['parties'])(J.joue(e, J.reglages(f, libre=True, D=D[n], vite=w), 9700000, NS_)[0]) for f in FF[:3] for n in test for w in (v, 1.)}; ec = [100 * J.joue(e, J.reglages(f, 'varie', True), 9700000, NS_)[0]['buts'] / NS_ for f in FF[:3]]; J.libere(e); m = lambda w: np.mean([x for (f, n, q), x in R.items() if q == w])
        return m(1.), ' | '.join(f"{f} " + ' '.join(f"{n} {R[f, n, 1.]:.0f}" for n in test) + f" écrits {z:.0f}" for f, z in zip(FF, ec)) + f" | moyenne à vitesse 1 : {m(1.):.1f} %, à vitesse {v:.2f} : {m(v):.1f} %"
    print('départ · ' + mesure()[1], flush=True)
    while time.time() < FIN:
        t1 = time.time(); e = a.enC(); LA = []; P = []
        for _ in range(PAQ):
            n = noms[int(rng.integers(len(noms)))]; w = float(np.clip(v + 0.12 * rng.standard_normal(), 0, 1)); b, X = J.joue(e, J.reglages(F, 'varie', LIBRE, MUET, D=D[n], vite=w, tirageq=bool(rng.random() < 0.5), **cout), g, N // PAQ, garde=True); g += N // PAQ; LA += X; P.append(b['buts'] / b['parties'])
        J.libere(e); p = float(np.mean(P)); hist.append(p); v = float(np.clip(v + num('PASV', 0.01) * (1 if p > cible + 0.03 else -1 if p < cible - 0.03 else 0), 0, 1)); t2 = time.time(); chrono[0] += t2 - t1; tour += 1; a.apprend(torch.from_numpy(np.concatenate(LA))); chrono[1] += time.time() - t2
        if time.time() - vu > 60 * num('SUIVI', 5) or time.time() >= FIN:
            vu = time.time(); m, tx = mesure(); print(f"{(vu - t0) / 60:.0f} min · tour {tour} · jeu {chrono[0] / tour:.1f} s, apprentissage {chrono[1] / tour:.1f} s · vitesse des défenseurs {v:.2f} · au hasard {100 * np.mean(hist[-10:]):.1f} % · {tx}", flush=True); ecrit(couches(a.P), S + '-attaque.json')
if __name__ == '__main__': main()
