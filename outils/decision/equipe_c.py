"""Entraînement du jeu en équipe avec le jeu en C (26 décembre 2026) : même apprentissage que equipe.py (PPO, récompense d'équipe : 1 − images/1500 au but, 0 sinon), trente fois plus de parties par seconde.
  python3 equipe_c.py depart.json sortie.json
MINUTES ; PARTIES (par tour, en tout) ; FORMES=3x2,3x1,2x1 ; DEF=varie ; LIBRE, DEUX, MUET ; DEDIT, CHOC (coûts) ; NIVEAU ; LR, ENT, KL, BETA, LAMBDA, EPOQUES, LOT, GRAINE ; SUIVI (minutes entre deux mesures), NSUIVI (situations par format).
Le suivi se mesure en C ; le verdict, toujours avec le code du labo (equipe.js mesure)."""
import sys, os, json, time, ctypes as ct, numpy as np, torch, torch.nn as nn, torch.nn.functional as Fn
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from jeu_c import Jeu, CLES, SANS, LANCE, phrase
E = os.environ; num = lambda k, d: float(E.get(k) or d); GR = int(num('GRAINE', 1)); torch.manual_seed(GR); C = int(num('COEURS', os.cpu_count())); torch.set_num_threads(C); NS0, NT0, NS, NT, NO, MT, MO = 22, 20, 36, 21, 13, 5, 6; FIXE = 2 + NS + MT * NT + MO * NO; D1, D2 = int(num('D1', 64)), int(num('D2', 256)); LIBRE, DEUX, MUET, MARGES, FRAPPER, LANCER = (bool(int(num(k, d))) for k, d in (('LIBRE', 1), ('DEUX', 1), ('MUET', 0), ('MARGES', 0), ('FRAPPER', 0), ('LANCER', 0))); FRAPPER = FRAPPER or LANCER; KF = 9 + 2 * MT; NK, NC = 16, 11   # LANCER=1 : seize choix de plus, frapper fort dans une direction, murs compris (colonnes KF + 1 à KF + 16) ; le réseau voit pour chacune où va le ballon et qui l'aurait le premier (LANCER0 : préférence de départ)
#   # MARGES=1 : l'attaque voit la marge de chaque passe et les courses au ballon (14 entrées de plus, 1 par partenaire) ; FRAPPER=1 : le porteur a un choix de plus, frapper tout de suite (colonne KF ; FRAPPER0 : préférence de départ)
SO = 10 if LIBRE else 9
class Tronc(nn.Module):
    def __init__(s, marges=False): super().__init__(); L = nn.Linear; s.ns, s.nt = (NS, NT) if marges else (NS0, NT0); s.t1, s.t2, s.o1, s.o2, s.h1, s.h2 = L(s.nt, D1), L(D1, D1), L(NO, D1), L(D1, D1), L(s.ns + 2 * D1, D2), L(D2, D2)
    def forward(s, S, T, O, mt, mo, dec=0): h = torch.tanh; S, T = S[:, :s.ns], T[..., :s.nt]; t = h(s.t2(h(s.t1(T)))); o = h(s.o2(h(s.o1(O)))); return t, h(s.h2(h(s.h1(torch.cat([S, t.masked_fill(~mt[..., None], -9).amax(1) * mt.any(1)[:, None], o.masked_fill(~mo[..., None], -9).amax(1)], 1)) + dec)))   # sans partenaire : zéros, comme dans le labo
class Reseau(nn.Module):
    """avec le ballon et sans : deux troncs (DEUX) ; les lignes du lot sont triées par rôle pour ne calculer que le tronc utile"""
    def __init__(s):
        super().__init__(); L = nn.Linear; s.E = None; s.av = Tronc(MARGES);   # E : un style par défense (STYLE, envers_c.py), un décalage de la première couche ; la dernière case du lot dit laquelle
        s.sa = Tronc(MARGES) if DEUX else None; s.port, s.sans, s.p1, s.p2 = L(D2, 10 if FRAPPER else 9), L(D2, SO), L(D2 + D1, 64), L(64, 2)
        if LANCER: s.l1, s.l2, s.l3 = L(D2, 64), L(NC, 64), L(64, 1)
    def forward(s, d):
        S, T, O, mt, mo, porteur = d[:6]; n = T.shape[1]; m = KF + 1 + (NK if LANCER else 0) if FRAPPER else max(9 + 2 * n, SO); z = torch.full((len(S), m), -1e9); i = porteur.nonzero()[:, 0]; j = (~porteur).nonzero()[:, 0]
        if len(i): t, x = s.av(S[i], T[i], O[i], mt[i], mo[i], 0 if s.E is None else s.E[d[-1][i], 0]); ps = s.p2(torch.tanh(s.p1(torch.cat([x[:, None].expand(-1, n, -1), t], 2)))).masked_fill(~mt[i][..., None], -1e9).flatten(1); g = s.port(x); z = z.index_put((i,), torch.cat([Fn.pad(torch.cat([g[:, :9], ps], 1), (0, KF - 9 - 2 * n), value=-1e9), g[:, 9:]] + ([s.l3(torch.tanh(s.l1(x)[:, None] + s.l2(d[6][i])))[..., 0]] if LANCER else []), 1) if FRAPPER else Fn.pad(torch.cat([g, ps], 1), (0, m - 9 - 2 * n), value=-1e9))
        if len(j): x = (s.sa if DEUX else s.av)(S[j], T[j], O[j], mt[j], mo[j], 0 if s.E is None else s.E[d[-1][j], 1])[1]; z = z.index_put((j,), Fn.pad(s.sans(x), (0, m - SO), value=-1e9))
        return z
class Valeur(nn.Module):
    def __init__(s, marges=False): super().__init__(); s.t = Tronc(marges); s.v = nn.Linear(D2, 1)
    def forward(s, d): return s.v(s.t(*d[:5])[1])[:, 0]
def couches(P):
    L = {k: getattr(P.av, k) for k in CLES[:6]}; L.update({k: getattr(P, k) for k in CLES[6:]})
    if DEUX: L.update({'b_' + k: getattr(P.sa, k) for k in CLES[:6]})
    if LANCER: L.update({k: getattr(P, k) for k in LANCE})
    return L
def charge(P, f):
    J = json.load(open(f)); 
    if len(J['sans'][1]) < SO: k = SO - len(J['sans'][1]); J['sans'][0] += [0.] * (D2 * k); J['sans'][1] += [num('PRENDRE', 3)] * k
    with torch.no_grad():
        if LANCER and 'l1' not in J: P.l3.weight.zero_(); P.l3.bias.fill_(num('LANCER0', 1.5))   # les lancers n'existaient pas
        for k, c in couches(P).items():
            if k in LANCE and k not in J: continue
            w, b = J[k] if k in J else J[k[2:]]; n, m = c.weight.shape; w = torch.tensor(w).view(len(b), -1); a = m - w.shape[1]
            if a > 0: j = w.shape[1] - (2 * D1 if 'h1' in k else 0); w = torch.cat([w[:, :j], torch.zeros(len(b), a), w[:, j:]], 1)   # des poids d'avant les marges ou les courses : les nouvelles entrées partent de zéro
            if len(b) < n: w = torch.cat([w, torch.zeros(n - len(b), m)]); b = list(b) + [num('FRAPPER0', 0)] * (n - len(b))   # le choix « frapper » n'existait pas
            c.weight.copy_(w); c.bias.copy_(torch.tensor(b))
def decale(W, e): e = np.asarray(e).reshape(2, -1); return {**W, **{k: (W[k][0], np.asarray(W[k][1]) + e[i]) for i, k in enumerate(('h1', 'b_h1'))}}   # les poids de l'attaque dans un style
poids = lambda P: {k: (c.weight.detach().numpy(), c.bias.detach().numpy()) for k, c in couches(P).items()}
def sauve(P, f): json.dump({k: [[round(float(v), 4) for v in w.ravel()], [round(float(v), 4) for v in b]] for k, (w, b) in poids(P).items()}, open(f + '.tmp', 'w')); os.replace(f + '.tmp', f)
def lit(A): n = len(A); nt, no = A[:, FIXE], A[:, FIXE + 1]; mT, mO = max(1, int(nt.max())), int(no.max()); return (A[:, 2:2 + NS], A[:, 2 + NS:2 + NS + MT * NT].reshape(n, MT, NT)[:, :mT], A[:, 2 + NS + MT * NT:FIXE].reshape(n, MO, NO)[:, :mO], torch.arange(mT)[None] < nt[:, None], torch.arange(mO)[None] < no[:, None], (A[:, 0] > 0.5) & (A[:, 0] < 1.5)) + ((A[:, FIXE + 7:].reshape(n, NK, NC),) if LANCER else ()), A[:, 1].long()
prend = lambda d, j: tuple(x[j] for x in d)
def pesees(P, d, k, lots):
    """log-probabilité du choix joué, et combien chaque ligne tire sur les préférences (à multiplier par l'avantage) : une ligne où le réseau est sûr de lui n'apprend presque rien"""
    with torch.no_grad(): Z = [(l.gather(1, k[s][:, None])[:, 0], l.exp().pow(2).sum(1)) for s in lots for l in [torch.log_softmax(P(prend(d, s)), 1)]]
    l0, c = torch.cat([z[0] for z in Z]), torch.cat([z[1] for z in Z]); p = l0.exp(); return l0, ((1 - p) ** 2 + c - p ** 2).clamp(min=0).sqrt()
def tire(x, n, lot, sol=.2):
    """n pas de « lot » lignes, tirées selon leur importance x, avec le poids qui rend la moyenne juste (30 décembre 2026 : 2 048 lignes ainsi choisies valent plus que 8 192 au hasard, 5 % des lignes portant 40 % de ce qu'il y a à apprendre)"""
    q = sol + (1 - sol) * x / x.mean().clamp(min=1e-9); j = torch.multinomial(q, n * lot, replacement=True); return list(zip(j.split(lot), (q.mean() / q[j]).split(lot)))
def main():
    J = Jeu(niveau=int(num('NIVEAU', 100)), coeurs=C); FORMES, DEF = E.get('FORMES', '3x2,3x1,2x1'), E.get('DEF', 'varie'); P, V = Reseau(), Valeur(MARGES); charge(P, sys.argv[1]); B = num('BETA', 1)
    if E.get('VALEUR') and os.path.exists(E['VALEUR']): V.load_state_dict(torch.load(E['VALEUR']))
    with torch.no_grad():
        for c in (P.port, P.sans, P.p2): c.weight *= B; c.bias *= B
    LR, EP, LOT, KL, ENT, LAM, N = num('LR', 2e-4), int(num('EPOQUES', 4)), int(num('LOT', 8192)), num('KL', 0.02), num('ENT', 0.001), num('LAMBDA', 0.95), int(num('PARTIES', 4000)); op = torch.optim.Adam(P.parameters(), LR, eps=1e-5); ov = torch.optim.Adam(V.parameters(), 5e-4)
    r = J.reglages(FORMES, DEF, LIBRE, MUET, True, num('DEDIT', 0.01), num('CHOC', 0.01)); suivis = {f: J.reglages(f, DEF, LIBRE, MUET) for f in dict.fromkeys(FORMES.split(','))}; NSU = int(num('NSUIVI', 2000)); t0 = time.time(); FIN = t0 + 60 * num('MINUTES', 10); chrono = [0., 0.]; moy = []; tour = 0; best = -1.; choix = 0
    def mesure():
        e = J.equipe(poids(P)); R = {f: J.joue(e, q, 9700000, NSU)[0] for f, q in suivis.items()}; J.libere(e); return float(np.mean([b['buts'] / b['parties'] for b in R.values()])), ' | '.join(f"{f} {phrase(b)}" for f, b in R.items())
    best, tx = mesure(); sauve(P, sys.argv[2]); print(f'départ : {100 * best:.1f} % en moyenne · {tx}', flush=True); vu = time.time()
    while time.time() < FIN:
        t1 = time.time(); e = J.equipe(poids(P)); b, L = J.joue(e, r, (100 + GR) * 1000000000 + tour * N, N, garde=True); J.libere(e); A = torch.from_numpy(np.concatenate(L)); del L; t2 = time.time(); chrono[0] += t2 - t1; tour += 1; moy.append(b['buts'] / b['parties']); d, K = lit(A); n = len(K); choix += n
        with torch.no_grad(): v = torch.cat([V(prend(d, slice(i, i + 32768))) for i in range(0, n, 32768)]); l0 = torch.cat([torch.log_softmax(P(prend(d, slice(i, i + 32768))), 1).gather(1, K[i:i + 32768, None])[:, 0] for i in range(0, n, 32768)])
        R, Z = A[:, FIXE + 2].numpy().copy(), A[:, FIXE + 3].numpy().copy(); adv = np.empty(n, np.float32); p = lambda x: x.ctypes.data; J.L.jeu_gae(ct.c_void_p(p(v.numpy())), ct.c_void_p(p(R)), ct.c_void_p(p(Z)), ct.c_int64(n), ct.c_float(LAM), ct.c_void_p(p(adv))); adv = torch.from_numpy(adv); ret = adv + v; adv = (adv - adv.mean()) / (adv.std() + 1e-6); stop = tour <= int(num('CHAUFFE', 3)); 
        for ep in range(EP):
            kl = []
            for j in torch.randperm(n).split(LOT):
                x = prend(d, j); lv = ((V(x) - ret[j]) ** 2).mean(); ov.zero_grad(); lv.backward(); ov.step()
                if stop: continue
                l = torch.log_softmax(P(x), 1); q = l.gather(1, K[j][:, None])[:, 0] - l0[j]; ra = q.exp(); ent = -(l.exp() * l.clamp(min=-50)).sum(1).mean(); pe = -torch.min(ra * adv[j], ra.clamp(0.8, 1.2) * adv[j]).mean() - ENT * ent; op.zero_grad(); pe.backward(); nn.utils.clip_grad_norm_(P.parameters(), 0.5); op.step(); kl.append(float((ra - 1 - q).mean().detach()))
                if kl[-1] > 1.5 * KL: stop = True
            if stop and tour > int(num('CHAUFFE', 3)): break
        chrono[1] += time.time() - t2
        if time.time() - vu > 60 * num('SUIVI', 5) or time.time() >= FIN:
            vu = time.time(); s, tx = mesure(); print(f"{(time.time() - t0) / 60:.0f} min · tour {tour} · {tour * N / 1000:.0f} mille parties · jeu {chrono[0] / tour:.1f} s, apprentissage {chrono[1] / tour:.1f} s par tour · au hasard {100 * np.mean(moy):.1f} % · {100 * s:.1f} % en moyenne · {tx}", flush=True); moy = []
            if s > best: best = s; sauve(P, sys.argv[2])
            if E.get('VALEUR'): torch.save(V.state_dict(), E['VALEUR'])
    print(f'meilleur : {100 * best:.1f} %')
if __name__ == '__main__': main()
