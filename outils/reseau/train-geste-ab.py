# Entraîne le geste appris « amener le ballon vers un point B » (js/geste-vers.js) sur les exemples de geste-ab.js.
# Pour chaque situation, les 36 touches ont été essayées pendant une décision (3 images) : on connaît la situation d'arrivée, ou la fin du trajet.
# La note d'une touche = 1 si elle arrive en B, 0 si le ballon est perdu, sinon GAMMA x la note de la situation d'arrivée.
# La note de la situation d'arrivée :
#   - au premier tour d'un apprentissage parti de zéro : ce que vaut le geste écrit depuis là (réseau « V », appris sur les fichiers .v.bin) ;
#   - ensuite : la note de la meilleure touche du réseau lui-même, recalculée à chaque tour (comme pour la décision).
# NOTE=progres (retenu le 13 décembre) : la note d'une touche = le chemin gagné par le ballon vers B pendant la décision (px par image), plus GAMMA x la
#   note de la meilleure touche suivante ; arrivée en B : le chemin restant + PRIME ; ballon perdu : -PERTE. Une note qui préfère avancer tôt préfère
#   arriver vite. La version « 1 = arrivée, 0 = perdu » (NOTE=arrivee) s'est emballée : le réseau se donnait de bonnes notes en tournant en rond.
# Usage : python3 train-geste-ab.py sortie.json fichier1 [fichier2 ...]     (sans l'extension : .q.bin, et .v.bin s'il existe)
# Variables : ITERS, PAS, LOT, SUB, H, DEPTH, GAMMA, LR, DEPART (poids de départ), V0 (tours faits avec la note du geste écrit, 1 par défaut sans DEPART)
import sys, os, json, time, numpy as np, torch, torch.nn as nn
torch.manual_seed(1); torch.set_num_threads(int(os.environ.get('THREADS', '2')))
out, files = sys.argv[1], sys.argv[2:]
NK = 4; NO, NA = 8, 9 * NK; REC = NO + NA * (NO + 2)   # 9 courses x 4 façons de toucher (contact simple, amorti, frappe à 35 ou 60 %) ; plus de contact orienté depuis le 13 décembre
ITERS = int(os.environ.get('ITERS', '40')); PAS = int(os.environ.get('PAS', '200')); LOT = int(os.environ.get('LOT', '512')); SUB = int(os.environ.get('SUB', '20000'))
HH = int(os.environ.get('H', '128')); DEPTH = int(os.environ.get('DEPTH', '3')); GAMMA = float(os.environ.get('GAMMA', '0.985')); LR = float(os.environ.get('LR', '1e-3'))
NOTE = os.environ.get('NOTE', 'progres'); PRIME = float(os.environ.get('PRIME', '5')); PERTE = float(os.environ.get('PERTE', '10'))
HYB = os.environ.get('HYB') == '1'   # HYB=1 : une 55e sortie, « laisser le geste écrit jouer cette décision », notée par ce que vaut le geste écrit depuis ici
DEPART = os.environ.get('DEPART'); V0 = int(os.environ.get('V0', '0' if (DEPART or NOTE == 'progres') else '1'))
D = np.concatenate([np.fromfile(f + '.q.bin', np.float32).reshape(-1, REC) for f in files]); N = len(D)
O = torch.tensor(D[:, :NO]); X = torch.tensor(D[:, NO:].reshape(N, NA, NO + 2)); O2, TM, TV = X[:, :, :NO].contiguous(), X[:, :, NO], X[:, :, NO + 1]
# symétrie gauche / droite par rapport à l'axe ballon → B : la course k devient 8 - k (0 et 4 inchangées, 8 = rien), la façon de toucher ne change pas
perm = torch.tensor([kk * 9 + (m if m in (0, 4, 8) else 8 - m) for kk in range(NK) for m in range(9)])
def flip(o): o = o.clone(); o[..., [1, 3, 5]] *= -1; return o
# chemin gagné vers B pendant la décision, en px par image (la distance ballon → B est la 8e entrée, en unités de 150 px) ; à l'arrivée, il reste 25 px
RW = (O[:, None, 7] - O2[:, :, 7]) * 150 / 3 * (1 - TM) + TM * (TV * ((O[:, None, 7] * 150 - 25).clamp(min=0) / 3 + PRIME) - (1 - TV) * PERTE)
O = torch.cat([O, flip(O)]); O2 = torch.cat([O2, flip(O2)[:, perm]]); TM = torch.cat([TM, TM[:, perm]]); TV = torch.cat([TV, TV[:, perm]]); RW = torch.cat([RW, RW[:, perm]]); N *= 2
print(f"{N//2} situations x {NA} touches · fin du trajet dans la décision {TM.mean()*100:.1f} % (arrivée {(TM*TV).mean()*100:.2f} %)", flush=True)
def mlp(nout):
    L = [nn.Linear(NO, HH), nn.ReLU()]
    for _ in range(DEPTH - 1): L += [nn.Linear(HH, HH), nn.ReLU()]
    return nn.Sequential(*L, nn.Linear(HH, nout))
bce = nn.BCEWithLogitsLoss(); hub = nn.SmoothL1Loss(); t0 = time.time()
# --- le réseau « V » : ce que vaut le geste écrit depuis une situation ---
vnet = None
if V0 > 0:
    vf = [f + '.v.bin' for f in files if os.path.exists(f + '.v.bin')]
    V = np.concatenate([np.fromfile(f, np.float32).reshape(-1, NO + 1) for f in vf]); VO = torch.tensor(V[:, :NO]); VY = torch.tensor(V[:, NO:])
    VO = torch.cat([VO, flip(VO)]); VY = torch.cat([VY, VY]); nv = len(VO); cut = int(nv * 0.05); idx = torch.randperm(nv); te, tr = idx[:cut], idx[cut:]
    vnet = mlp(1); opt = torch.optim.Adam(vnet.parameters(), lr=1e-3); EV = int(os.environ.get('EV', '6000'))
    for i in range(EV):
        if i == EV * 2 // 3:
            for g in opt.param_groups: g['lr'] = 3e-4
        b = tr[torch.randint(len(tr), (1024,))]; loss = bce(vnet(VO[b]), VY[b]); opt.zero_grad(); loss.backward(); opt.step()
    with torch.no_grad(): e = (torch.sigmoid(vnet(VO[te])) - VY[te]).abs()
    print(f"note du geste écrit : {nv//2} exemples · erreur moyenne sur des exemples mis de côté {e.mean():.3f} (médiane {e.median():.3f}) · {time.time()-t0:.0f} s", flush=True)
# --- le réseau du geste : une note par touche ---
net = mlp(NA + (1 if HYB else 0))
if DEPART:
    W = json.load(open(DEPART)); sd = net.state_dict()
    for i, l in enumerate(W['L']): sd[f'{2*i}.weight'] = torch.tensor(l['W']); sd[f'{2*i}.bias'] = torch.tensor(l['b'])
    net.load_state_dict(sd)
opt = torch.optim.Adam(net.parameters(), lr=LR)
for it in range(ITERS):
    sub = torch.randint(N, (SUB,))                     # à chaque tour, on recalcule les notes sur une part des situations et on apprend dessus
    with torch.no_grad():
        Os = O[sub]; Y = torch.empty(SUB, NA + (1 if HYB else 0))
        if HYB: Y[:, NA] = torch.sigmoid(vnet(Os)).squeeze(1)
        for i in range(0, SUB, 4096):
            j = sub[i:i + 4096]; o2 = O2[j].reshape(-1, NO)
            if NOTE == 'progres': Y[i:i + 4096, :NA] = RW[j] + (1 - TM[j]) * GAMMA * net(o2).reshape(-1, NA, NA).max(2).values
            else:
                nxt = torch.sigmoid(vnet(o2)).reshape(-1, NA) if it < V0 else torch.sigmoid(net(o2)).reshape(-1, NA, NA).max(2).values
                Y[i:i + 4096, :NA] = TM[j] * TV[j] + (1 - TM[j]) * GAMMA * nxt
    tot = 0.0
    for _ in range(PAS * (3 if it < V0 else 1)):
        b = torch.randint(SUB, (LOT,)); loss = hub(net(Os[b]), Y[b]) if NOTE == 'progres' else bce(net(Os[b]), Y[b]); opt.zero_grad(); loss.backward(); opt.step(); tot += loss.item()
    if it % 25 == 24 or it == ITERS - 1 or it < V0: print(f"  tour {it+1}/{ITERS} · note moyenne de la meilleure touche {Y[:, :NA].max(1).values.mean():.3f}" + (f" · du geste écrit {Y[:, NA].mean():.3f} · une touche fait mieux de plus de 0,02 dans {((Y[:, :NA].max(1).values - Y[:, NA]) > 0.02).float().mean()*100:.0f} % des situations" if HYB else '') + f" · {time.time()-t0:.0f} s", flush=True)
sd = net.state_dict(); lay = lambda i: {'W': [[round(float(v), 5) for v in r] for r in sd[f'{2*i}.weight'].tolist()], 'b': [round(float(v), 5) for v in sd[f'{2*i}.bias'].tolist()]}
json.dump({'meta': {'date': time.strftime('%Y-%m-%d %H:%M'), 'situations': N // 2, 'note': NOTE, 'hybride': HYB, 'gamma': GAMMA, 'iters': ITERS, 'depart': os.path.basename(DEPART) if DEPART else 'geste écrit'}, 'L': [lay(i) for i in range(DEPTH + 1)]}, open(out, 'w'), separators=(',', ':'))
print('écrit', out)
