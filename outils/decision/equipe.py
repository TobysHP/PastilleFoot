"""Apprentissage du jeu en équipe (24 décembre 2026, js/equipe-jeu.js) : un même réseau décide pour chaque joueur, qui entend les annonces de ses partenaires.
  python3 equipe.py imite sortie.json          part de l'ancien réseau de décision (2 contre 1) : PARTIES par cœur, EPOQUES
  python3 equipe.py joue depart.json sortie.json     joue et garde ce qui marque (PPO) : MINUTES, PARTIES (par tour et par cœur), LR, ENT, KL, BETA, LAMBDA, GRAINE, SUIVI
Récompense, la même pour toute l'équipe : au but, 1 − images/1500 ; sinon 0. NA, ND, DEF : voir equipe.js."""
import sys, os, json, time, select, subprocess, numpy as np, torch, torch.nn as nn, torch.nn.functional as Fn
E = os.environ; num = lambda k, d: float(E.get(k) or d); GR = int(num('GRAINE', 1)); torch.manual_seed(GR); C = int(num('COEURS', os.cpu_count())); torch.set_num_threads(C)
ICI = os.path.dirname(os.path.abspath(__file__)); TMP = f'/dev/shm/equipe-{os.getpid()}'; os.makedirs(TMP, exist_ok=True); NS, NT, NO, MT, MO = 22, 20, 13, 4, 6; FIXE = 2 + NS + MT * NT + MO * NO; LONG = FIXE + 7
D1, D2 = 64, 256; SO = 10 if int(num('LIBRE', 0)) else 9; DEUX = bool(int(num('DEUX', 0)))   # DEUX=1 : un réseau pour le joueur qui a le ballon, un autre pour ceux qui ne l'ont pas
class Reseau(nn.Module):
    def __init__(s, valeur=False):
        super().__init__(); s.v = valeur; L = nn.Linear; s.t1, s.t2, s.o1, s.o2 = L(NT, D1), L(D1, D1), L(NO, D1), L(D1, D1); s.h1, s.h2 = L(NS + 2 * D1, D2), L(D2, D2)
        if DEUX and not valeur: s.b_t1, s.b_t2, s.b_o1, s.b_o2, s.b_h1, s.b_h2 = L(NT, D1), L(D1, D1), L(NO, D1), L(D1, D1), L(NS + 2 * D1, D2), L(D2, D2)
        if valeur: s.val = L(D2, 1)
        else: s.port, s.sans, s.p1, s.p2 = L(D2, 9), L(D2, SO), L(D2 + D1, 64), L(64, 2); [nn.init.normal_(c.weight, 0, 0.01) for c in (s.port, s.sans, s.p2)]
    def tronc(s, d, b=''):
        S, T, O, mt, mo, _ = d; h = torch.tanh; c = lambda k: getattr(s, b + k); t = h(c('t2')(h(c('t1')(T)))); o = h(c('o2')(h(c('o1')(O)))); pt = t.masked_fill(~mt[..., None], -9).amax(1); po = o.masked_fill(~mo[..., None], -9).amax(1); return t, h(c('h2')(h(c('h1')(torch.cat([S, pt, po], 1)))))
    def forward(s, d):
        T, mt, porteur, h = d[1], d[3], d[5], torch.tanh; t, x = s.tronc(d)
        if s.v: return s.val(x)[:, 0]
        n = T.shape[1]; ps = s.p2(h(s.p1(torch.cat([x[:, None].expand(-1, n, -1), t], 2)))).masked_fill(~mt[..., None], -1e9).flatten(1); a = torch.cat([s.port(x), ps], 1); b = torch.cat([s.sans(s.tronc(d, 'b_')[1] if DEUX else x), torch.full_like(ps, -1e9)], 1); m = max(a.shape[1], b.shape[1]); a, b = [Fn.pad(z, (0, m - z.shape[1]), value=-1e9) for z in (a, b)]; return torch.where(porteur[:, None], a, b)
def lit(A):
    A = torch.from_numpy(A); n = len(A); nt, no = A[:, FIXE], A[:, FIXE + 1]; mT, mO = max(1, int(nt.max())), int(no.max()); T = A[:, 2 + NS:2 + NS + MT * NT].view(n, MT, NT)[:, :mT]; O = A[:, 2 + NS + MT * NT:FIXE].view(n, MO, NO)[:, :mO]
    return (A[:, 2:2 + NS], T, O, torch.arange(mT)[None] < nt[:, None], torch.arange(mO)[None] < no[:, None], A[:, 0] > 0.5), A[:, 1].long(), A[:, FIXE + 2], A[:, FIXE + 3]
prend = lambda d, j: tuple(x[j] for x in d)
CL = ['t1', 't2', 'o1', 'o2', 'h1', 'h2', 'port', 'sans', 'p1', 'p2'] + (['b_t1', 'b_t2', 'b_o1', 'b_o2', 'b_h1', 'b_h2'] if DEUX else [])
def sauve(P, f): json.dump({k: [[round(float(v), 4) for v in getattr(P, k).weight.detach().numpy().ravel()], [round(float(v), 4) for v in getattr(P, k).bias.detach().numpy()]] for k in CL}, open(f, 'w'))
def charge(P, f):
    J = json.load(open(f))
    if len(J['sans'][1]) < SO: J['sans'][0] += [0.] * (D2 * (SO - len(J['sans'][1]))); J['sans'][1] += [num('PRENDRE', 0)] * (SO - len(J['sans'][1]))   # « aller au ballon » : option nouvelle, neutre au départ
    with torch.no_grad():
        for k in CL: J.setdefault(k, J.get(k[2:]) if k[:2] == 'b_' else None); c = getattr(P, k); c.weight.copy_(torch.tensor(J[k][0]).view_as(c.weight)); c.bias.copy_(torch.tensor(J[k][1]))
O_ = []
def ouvrier(): return subprocess.Popen(['node', ICI + '/equipe.js', 'ouvrier'], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
def ouvriers(): O_.extend(ouvrier() for _ in range(C))
ATTENTE = num('ATTENTE', 600)   # secondes : un ouvrier muet plus longtemps est arrêté et remplacé, ses parties sont laissées de côté
def parties(f, tour, n, mode='tirage'):
    for i, o in enumerate(O_): o.stdin.write(f"{f} {(100 + GR) * 10000000 + (tour * C + i) * n} {n} {TMP}/{i}.bin {mode}\n"); o.stdin.flush()
    b, L, fin = 0, [], time.time() + ATTENTE
    for i, o in enumerate(O_):
        l = o.stdout.readline() if select.select([o.stdout], [], [], max(1, fin - time.time()))[0] else ''
        if l.strip(): b += int(l.split()[0]); L.append(np.fromfile(f'{TMP}/{i}.bin', np.float32).reshape(-1, LONG))
        else: print(f'OUVRIER BLOQUÉ, remplacé : tour {tour}, parties à partir de {(100 + GR) * 10000000 + (tour * C + i) * n}', flush=True); o.kill(); o.wait(); O_[i] = ouvrier()
    if not L: raise SystemExit('tous les ouvriers sont bloqués')
    return b / (n * len(L)), np.concatenate(L)
def mesure(f, g=9700000, n=1000):
    k = n // C; r = [subprocess.Popen(['node', ICI + '/equipe.js', 'mesure', f, str(k), str(g + i * k)], stdout=subprocess.PIPE, text=True) for i in range(C)]; r = [json.loads(p.communicate(timeout=3600)[0]) for p in r]; m = lambda k: sum(x[k] for x in r) / len(r); N = sum(x['n'] for x in r)
    return sum(x['buts'] for x in r) / N, f"{100 * sum(x['buts'] for x in r) / N:.1f} % seul · {sum(x['passes'] for x in r) / N:.2f} passes · hors temps {100 * sum(x['temps'] for x in r) / N:.1f} % · demi-tours {100 * m('demiTours'):.1f} % · parties avec contact {100 * m('avecChoc'):.0f} % · {m('img'):.0f} images"
if sys.argv[1] == 'imite':
    ouvriers(); A = []; n = int(num('PARTIES', 4000))
    for t in range(max(1, n // 500)): b, a = parties('-', t, 500, 'ancien'); A.append(a)
    d, K, _, _ = lit(np.concatenate(A)); P = Reseau(); EP = int(num('EPOQUES', 10)); N = len(K); op = torch.optim.AdamW(P.parameters(), 1e-3); tot = EP * (N // 1024) + 1; sc = torch.optim.lr_scheduler.OneCycleLR(op, 3e-3, total_steps=tot); print(N, 'choix à imiter', flush=True)
    for e in range(EP):
        for j in torch.randperm(N)[:N // 1024 * 1024].split(1024): l = Fn.cross_entropy(P(prend(d, j)), K[j]); op.zero_grad(); l.backward(); op.step(); sc.step()
        with torch.no_grad(): j = torch.randperm(N)[:20000]; o = P(prend(d, j)).argmax(1) == K[j]; c = d[5][j]; print(f'époque {e + 1} · même choix : porteur {100 * o[c].float().mean():.0f} %, sans ballon {100 * o[~c].float().mean():.0f} %', flush=True)
    sauve(P, sys.argv[2]); print(mesure(sys.argv[2])[1])
else:
    P, V = Reseau(), Reseau(True); charge(P, sys.argv[2]); B = num('BETA', 1); FIN = time.time() + 60 * num('MINUTES', 10); N = int(num('PARTIES', 500)); LAM = num('LAMBDA', 0.95); KL = num('KL', 0.02); ENT = num('ENT', 0.001)
    with torch.no_grad():
        for c in (P.port, P.sans, P.p2): c.weight *= B; c.bias *= B
    op = torch.optim.Adam(P.parameters(), num('LR', 2e-4), eps=1e-5); ov = torch.optim.Adam(V.parameters(), 5e-4); ouvriers(); sauve(P, sys.argv[3]); best, tx = mesure(sys.argv[3]); print('départ :', tx, flush=True); tour = 0; vu = time.time(); moy = []
    while time.time() < FIN:
        sauve(P, TMP + '/p.json'); b, A = parties(TMP + '/p.json', tour, N); tour += 1; moy.append(b); d, K, R, Z = lit(A); n = len(K)
        with torch.no_grad(): v = torch.cat([V(prend(d, slice(i, i + 32768))) for i in range(0, n, 32768)]); l0 = torch.cat([torch.log_softmax(P(prend(d, slice(i, i + 32768))), 1).gather(1, K[i:i + 32768, None])[:, 0] for i in range(0, n, 32768)])
        vn, rn, zn = v.numpy(), R.numpy(), Z.numpy(); adv = np.zeros(n, np.float32); g = 0.
        for i in range(n - 1, -1, -1): g = rn[i] - vn[i] if zn[i] else rn[i] + vn[i + 1] - vn[i] + LAM * g; adv[i] = g
        ret = torch.from_numpy(adv) + v; adv = torch.from_numpy(adv); adv = (adv - adv.mean()) / (adv.std() + 1e-6); stop = tour <= 5
        for e in range(4):
            for j in torch.randperm(n).split(4096):
                x = prend(d, j); lv = ((V(x) - ret[j]) ** 2).mean(); ov.zero_grad(); lv.backward(); ov.step()
                if stop: continue
                l = torch.log_softmax(P(x), 1); q = l.gather(1, K[j][:, None])[:, 0] - l0[j]; ra = q.exp(); ent = -(l.exp() * l.clamp(min=-50)).sum(1).mean(); pe = -torch.min(ra * adv[j], ra.clamp(0.8, 1.2) * adv[j]).mean() - ENT * ent; op.zero_grad(); pe.backward(); nn.utils.clip_grad_norm_(P.parameters(), 0.5); op.step()
                if (ra - 1 - q).mean() > KL: stop = True
        if time.time() - vu > 60 * num('SUIVI', 5) or time.time() >= FIN:
            vu = time.time(); sauve(P, TMP + '/m.json'); s, tx = mesure(TMP + '/m.json'); print(f'tour {tour} · au hasard {100 * np.mean(moy):.1f} % · {tx}', flush=True); moy = []
            if s > best: best = s; sauve(P, sys.argv[3])
    print(f'meilleur : {100 * best:.1f} %')
for o in O_: o.stdin.close()
