# Entraîne le réseau du nouveau joueur sur les exemples de collecte.js.
#   tir      : exemple définitif (but ou non).
#   conduite : sa valeur est GAMMA x la note du meilleur geste dans la situation d'arrivée, donnée par la version précédente du réseau ;
#              on recommence ITERS fois, la valeur remonte d'un cran à chaque tour (on part du but et on remonte).
# Aides à l'apprentissage (sorties non utilisées en jeu) : images avant la frappe, et « le gardien touche le ballon ».
# Usage : python3 train.py sortie.json fichier1.jsonl [...]   (variables : ITERS, PAS, LOT, HE, HT, DEPTH, GAMMA, DEPART=poids.json, JS=chemin de policy-poids.js)
import sys, os, json, time, copy, numpy as np, torch, torch.nn as nn
torch.manual_seed(1); np.random.seed(1); torch.set_num_threads(int(os.environ.get('THREADS', '2')))
out, files = sys.argv[1], sys.argv[2:]
ITERS = int(os.environ.get('ITERS', '30')); HE = int(os.environ.get('HE', '32')); HT = int(os.environ.get('HT', '96')); DEPTH = int(os.environ.get('DEPTH', '3'))
GAMMA = float(os.environ.get('GAMMA', '0.995')); PAS = int(os.environ.get('PAS', '300')); LOT = int(os.environ.get('LOT', '2048'))
NS, ND, NSELF, NENT = 19, int(os.environ.get('ND', '8')), 8, 9   # PAS pas d'apprentissage de LOT exemples entre deux recalculs de la valeur des conduites

rows = [json.loads(l) for f in files for l in open(f)]
EMAX = max(1, max(max(len(r['o']['e']), len(r.get('o2', {'e': []})['e'])) for r in rows))
def pack(os_):
    S = np.zeros((len(os_), NSELF), np.float32); Eb = np.zeros((len(os_), EMAX, NENT), np.float32); M = np.zeros((len(os_), EMAX), np.float32)
    for i, o in enumerate(os_):
        if o is None: continue
        S[i] = o['s']
        for j, e in enumerate(o['e']): Eb[i, j] = e; M[i, j] = 1
    return S, Eb, M
def flip(S, Eb):
    S = S.copy(); Eb = Eb.copy(); S[:, [1, 3, 5, 7]] *= -1; Eb[:, :, [1, 3, 5]] *= -1; return S, Eb
def flipa(A): return np.where(A < NS, NS - 1 - A, NS + (ND - (A - NS)) % ND)
S, Eb, M = pack([r['o'] for r in rows]); S2, Eb2, M2 = pack([r.get('o2') for r in rows])
A = np.array([r['a'] for r in rows]); R = np.array([r['r'] for r in rows], np.float32); D = np.array([r['d'] for r in rows], np.float32)
TK = np.array([r['x']['tk'] if 'x' in r else -1 for r in rows], np.float32); GK = np.array([1.0 if 'x' in r and r['x']['fin'] == 'gardien' else 0.0 for r in rows], np.float32)
EP = np.array([r['ep'] for r in rows]); test = (EP % 10) == 0
# symétrie haut / bas : chaque exemple sert deux fois
Sf, Ebf = flip(S, Eb); S2f, Eb2f = flip(S2, Eb2)
cat = lambda a, b: torch.tensor(np.concatenate([a, b]))
S, Eb, M, S2, Eb2, M2 = cat(S, Sf), cat(Eb, Ebf), cat(M, M), cat(S2, S2f), cat(Eb2, Eb2f), cat(M2, M2)
A = torch.tensor(np.concatenate([A, flipa(A)])).long(); R, D, TK, GK = cat(R, R), cat(D, D), cat(TK, TK), cat(GK, GK); test = torch.tensor(np.concatenate([test, test]))
print(f"{len(rows)} exemples ({int((np.array([r['a'] for r in rows]) < NS).sum())} tirs), {len(set(EP))} situations, étapes {sorted(set(r['g'] for r in rows))}", flush=True)

class Net(nn.Module):
    def __init__(s):
        super().__init__()
        s.enc = nn.Sequential(nn.Linear(NENT, HE), nn.ReLU(), nn.Linear(HE, HE), nn.ReLU())
        L = [nn.Linear(NSELF + 2 * HE, HT), nn.ReLU()]
        for _ in range(DEPTH - 1): L += [nn.Linear(HT, HT), nn.ReLU()]
        s.trunk = nn.Sequential(*L); s.shot = nn.Linear(HT, NS); s.carry = nn.Linear(HT, ND); s.tk = nn.Linear(HT, NS); s.gk = nn.Linear(HT, NS)
    def forward(s, S, Eb, M):
        h = s.enc(Eb) * M.unsqueeze(-1); x = s.trunk(torch.cat([S, h.sum(1), h.max(1).values], 1))
        return torch.cat([s.shot(x), s.carry(x)], 1), s.tk(x), s.gk(x)
net = Net()
if os.environ.get('DEPART'):
    W = json.load(open(os.environ['DEPART'])); sd = net.state_dict()
    def put(seq, layers, step=2):
        for i, L in enumerate(layers): sd[f'{seq}.{i*step}.weight'] = torch.tensor(L['W']); sd[f'{seq}.{i*step}.bias'] = torch.tensor(L['b'])
    put('enc', W['enc']); put('trunk', W['trunk'])
    for k in ('shot', 'carry', 'tk', 'gk'):
        if k in W: sd[k + '.weight'] = torch.tensor(W[k]['W']); sd[k + '.bias'] = torch.tensor(W[k]['b'])
    net.load_state_dict(sd)
opt = torch.optim.Adam(net.parameters(), lr=float(os.environ.get('LR', '1e-3'))); bce = nn.BCEWithLogitsLoss(reduction='none')
tr = (~test).nonzero().squeeze(1); t0 = time.time()
for it in range(ITERS):
    tgt = copy.deepcopy(net)
    with torch.no_grad():
        q2 = torch.cat([torch.sigmoid(tgt(S2[i:i + 65536], Eb2[i:i + 65536], M2[i:i + 65536])[0]).max(1).values for i in range(0, len(S), 65536)])
        Y = torch.where(D > 0.5, R, GAMMA * q2)
    tot = 0.0; nb = 0
    for i in range(PAS):
        b = tr[torch.randint(len(tr), (LOT,))]; nb += len(b); q, tk, gk = net(S[b], Eb[b], M[b]); a = A[b].unsqueeze(1)
        loss = bce(q.gather(1, a).squeeze(1), Y[b]).mean()
        sh = A[b] < NS
        if sh.any():
            ai = a[sh]; hit = TK[b][sh] >= 0
            if hit.any(): loss = loss + 0.05 * ((tk[sh].gather(1, ai).squeeze(1)[hit] - TK[b][sh][hit] / 60) ** 2).mean()
            loss = loss + 0.2 * bce(gk[sh].gather(1, ai).squeeze(1), GK[b][sh]).mean()
        opt.zero_grad(); loss.backward(); opt.step(); tot += loss.item() * len(b)
    if it % 5 == 4 or it == ITERS - 1: print(f"  tour {it+1}/{ITERS} · perte {tot/nb:.4f} · valeur moyenne des conduites {Y[(D < 0.5) & ~test].mean():.3f} · {time.time()-t0:.0f} s", flush=True)

# --- contrôle sur les situations mises de côté : les tirs (exemples définitifs), annoncé contre réel ---
with torch.no_grad():
    ts = (test & (A < NS)).nonzero().squeeze(1); p = torch.sigmoid(net(S[ts], Eb[ts], M[ts])[0]).gather(1, A[ts].unsqueeze(1)).squeeze(1).numpy(); y = R[ts].numpy()
print(f"Tirs mis de côté : {len(y)//2}, réel {100*y.mean():.1f} %, annoncé {100*p.mean():.1f} %")
bins = [0, .03, .15, .3, .5, .7, .9, 1.01]
for a, b in zip(bins, bins[1:]):
    m = (p >= a) & (p < b)
    if m.sum(): print(f"  annoncé {a*100:.0f} à {b*100:.0f} % : {m.sum()//2} tirs, réel {100*y[m].mean():.1f} %")
sd = net.state_dict(); lay = lambda k: {'W': [[round(float(v), 5) for v in r] for r in sd[k + '.weight'].tolist()], 'b': [round(float(v), 5) for v in sd[k + '.bias'].tolist()]}
W = {'meta': {'date': time.strftime('%Y-%m-%d %H:%M'), 'exemples': len(rows), 'he': HE, 'ht': HT, 'depth': DEPTH, 'gamma': GAMMA, 'note': os.environ.get('NOTE', '')},
     'enc': [lay('enc.0'), lay('enc.2')], 'trunk': [lay(f'trunk.{2*i}') for i in range(DEPTH)], 'shot': lay('shot'), 'carry': lay('carry'), 'tk': lay('tk'), 'gk': lay('gk')}
json.dump(W, open(out, 'w'), separators=(',', ':'))
if os.environ.get('JS'):
    J = {k: W[k] for k in ('meta', 'enc', 'trunk', 'shot', 'carry')}
    open(os.environ['JS'], 'w').write("/* Poids du réseau du nouveau joueur (js/policy.js). Fichier écrit par outils/reseau/train.py : ne pas le modifier à la main. */\nwindow.PF.policyNet = " + json.dumps(J, separators=(',', ':')) + ";\n")
print("écrit", out, f"({os.path.getsize(out)//1024} ko)")
