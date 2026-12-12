# Entraîne le geste appris « amener le ballon dans une direction » sur les exemples de geste-conduite.js (collecte).
# Pour chaque situation, les 54 touches ont été essayées pendant une décision (3 images) : on connaît le chemin gagné et la situation d'arrivée.
# La valeur d'une touche = chemin gagné + GAMMA x la valeur de la meilleure touche suivante (on recalcule ITERS fois, comme pour la décision).
# Usage : python3 train-geste.py sortie.json fichier1.bin [...]   (variables : ITERS, PAS, LOT, H, DEPTH, GAMMA, DEPART)
import sys, os, json, time, copy, numpy as np, torch, torch.nn as nn
torch.manual_seed(1); torch.set_num_threads(int(os.environ.get('THREADS', '2')))
out, files = sys.argv[1], sys.argv[2:]
NO, NA = 7, 54; REC = NO + NA * (NO + 2)
ITERS = int(os.environ.get('ITERS', '150')); PAS = int(os.environ.get('PAS', '150')); LOT = int(os.environ.get('LOT', '512')); SUB = int(os.environ.get('SUB', '20000')); HH = int(os.environ.get('H', '128')); DEPTH = int(os.environ.get('DEPTH', '3')); GAMMA = float(os.environ.get('GAMMA', '0.92'))
D = np.concatenate([np.fromfile(f, np.float32).reshape(-1, REC) for f in files]); N = len(D)
O = torch.tensor(D[:, :NO]); X = torch.tensor(D[:, NO:].reshape(N, NA, NO + 2)); O2, R, DN = X[:, :, :NO].contiguous(), X[:, :, NO], X[:, :, NO + 1]
# symétrie gauche / droite par rapport à la direction demandée : la course k devient 8 - k (0 et 4 inchangées, 8 = rien), la façon de toucher ne change pas
perm = torch.tensor([kk * 9 + (m if m in (0, 4, 8) else 8 - m) for kk in range(6) for m in range(9)])
def flip(o): o = o.clone(); o[..., [1, 3, 5]] *= -1; return o
R = R - float(os.environ.get('PERTE', '0')) * DN       # PERTE : pénalité ajoutée quand le ballon est perdu (en plus des 10 déjà comptés à la collecte ; 1 = 3 px)
O = torch.cat([O, flip(O)]); O2 = torch.cat([O2, flip(O2)[:, perm]]); R = torch.cat([R, R[:, perm]]); DN = torch.cat([DN, DN[:, perm]]); N *= 2
print(f"{N//2} situations x {NA} touches", flush=True)
L = [nn.Linear(NO, HH), nn.ReLU()]
for _ in range(DEPTH - 1): L += [nn.Linear(HH, HH), nn.ReLU()]
net = nn.Sequential(*L, nn.Linear(HH, NA))
if os.environ.get('DEPART'):
    W = json.load(open(os.environ['DEPART'])); sd = net.state_dict()
    for i, l in enumerate(W['L']): sd[f'{2*i}.weight'] = torch.tensor(l['W']); sd[f'{2*i}.bias'] = torch.tensor(l['b'])
    net.load_state_dict(sd)
opt = torch.optim.Adam(net.parameters(), lr=float(os.environ.get('LR', '1e-3'))); hub = nn.SmoothL1Loss(); t0 = time.time()
for it in range(ITERS):
    sub = torch.randint(N, (SUB,))                     # à chaque tour, on recalcule les valeurs sur une part des situations et on apprend dessus
    with torch.no_grad():
        Os = O[sub]; Y = torch.empty(SUB, NA)
        for i in range(0, SUB, 4096): j = sub[i:i + 4096]; q2 = net(O2[j].reshape(-1, NO)).reshape(-1, NA, NA).max(2).values; Y[i:i + 4096] = R[j] + GAMMA * (1 - DN[j]) * q2
    tot = 0.0
    for _ in range(PAS):
        b = torch.randint(SUB, (LOT,)); loss = hub(net(Os[b]), Y[b]); opt.zero_grad(); loss.backward(); opt.step(); tot += loss.item()
    if it % 25 == 24 or it == ITERS - 1: print(f"  tour {it+1}/{ITERS} · écart {tot/PAS:.4f} · valeur moyenne de la meilleure touche {Y.max(1).values.mean():.2f} · {time.time()-t0:.0f} s", flush=True)
sd = net.state_dict(); lay = lambda i: {'W': [[round(float(v), 5) for v in r] for r in sd[f'{2*i}.weight'].tolist()], 'b': [round(float(v), 5) for v in sd[f'{2*i}.bias'].tolist()]}
json.dump({'meta': {'date': time.strftime('%Y-%m-%d %H:%M'), 'situations': N // 2, 'gamma': GAMMA}, 'L': [lay(i) for i in range(DEPTH + 1)]}, open(out, 'w'), separators=(',', ':'))
print('écrit', out)
