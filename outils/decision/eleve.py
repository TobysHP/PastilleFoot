"""Réseau de décision du 2 contre 1 (23 décembre 2026) : apprend à prédire, pour chacune des 55 options, la note que lui donne la simulation (outils/decision/duo.js, DONNEES).
python3 -I eleve.py sortie.json données.npy [autres.npy …]      ÉPOQUES, LARGEUR : variables d'environnement
Cible : 0 si l'option perd le ballon, un peu plus si elle le garde, la note du but (1 − images/1000) si elle marque. Vu dans le repère où le ballon est en bas : quand l'état a été retourné, les options le sont aussi."""
import sys, os, json, math, numpy as np, torch
torch.manual_seed(1); torch.set_num_threads(2)
W, GY = 760., None
EP = int(os.environ.get('EPOQUES', 12)); L = [int(v) for v in os.environ.get('LARGEUR', '256,256').split(',')]; F_W, F_H, F_GY = [float(v) for v in os.environ['TERRAIN'].split(',')]
A = np.concatenate([np.load(f) for f in sys.argv[2:]]); S = A[:, :22].astype(np.float32); V = A[:, 22:].astype(np.float32) / 1000
perm = np.array([[0, 1, 3, 2, 4][c] * 11 + (g if g < 3 else 3 + (8 - (g - 3)) % 8) for c in range(5) for g in range(11)])
neg = S[:, 21] < 0; V[neg] = V[neg][:, perm]
def vue(S):   # le même calcul que PF.choix.vue (js/choix-reseau.js)
    p = [S[:, i] for i in range(22)]; bx, by, bvx, bvy = p[0], p[1], p[2] / 100, p[3] / 100; X = [(F_W - bx) / 300, by / 200, bvx / 3, bvy / 3]; J = []
    for k in range(4):
        x, y, vx, vy = p[4 + 4 * k], p[5 + 4 * k], p[6 + 4 * k] / 100, p[7 + 4 * k] / 100; J.append((x, y)); dx, dy = x - bx, y - by; X += [dx / 200, dy / 200, np.hypot(dx, dy) / 200, vx / 3, vy / 3, (F_W - x) / 300, y / 200]
    X.append(p[20])
    def seg(ax, ay, cx, cy, qx, qy):   # le point q par rapport au trajet a → c : avancement, écart signé
        ux, uy = cx - ax, cy - ay; l = np.hypot(ux, uy) + 1e-3; ux, uy = ux / l, uy / l; ex, ey = qx - ax, qy - ay; return [(ex * ux + ey * uy) / 200, (ux * ey - uy * ex) / 100]
    A_, O, K, Q = J; X += seg(bx, by, O[0], O[1], Q[0], Q[1]) + seg(bx, by, F_W, 0, Q[0], Q[1]) + seg(O[0], O[1], F_W, 0, Q[0], Q[1]) + seg(bx, by, F_W, 0, K[0], K[1]) + seg(O[0], O[1], F_W, 0, K[0], K[1])
    X += [np.hypot(O[0] - Q[0], O[1] - Q[1]) / 200]
    return np.clip(np.stack(X, 1), -5, 5).astype(np.float32)
X = torch.from_numpy(vue(S)); Y = torch.from_numpy(np.where(V > 0, V, np.maximum(0, (V + 1) * 0.25)).astype(np.float32)); n = len(X); bloc = np.arange(n) // 2000; test = torch.from_numpy(bloc % 20 == 7); IT = test.nonzero()[:, 0]; IA = (~test).nonzero()[:, 0]
T = [X.shape[1]] + L + [55]; couches = [torch.nn.Linear(T[i], T[i + 1]) for i in range(len(T) - 1)]; mod = []
for i, c in enumerate(couches): mod += [c] + ([torch.nn.Tanh()] if i < len(couches) - 1 else [])
N = torch.nn.Sequential(*mod); LOT = 1024; tot = EP * (len(IA) // LOT); opt = torch.optim.AdamW(N.parameters(), 2e-3, weight_decay=1e-4); sch = torch.optim.lr_scheduler.OneCycleLR(opt, 3e-3, total_steps=tot + 1); bce = torch.nn.functional.binary_cross_entropy_with_logits
def bilan():
    with torch.no_grad(): o = N(X[IT]); y = Y[IT]; k = o.argmax(1); peut = y.max(1).values > 0.3; pris = y.gather(1, k[:, None])[:, 0]; return f"perte {bce(o, y):.4f} · quand une option marque ({peut.float().mean():.2f}), le choix marque {(pris[peut] > 0.3).float().mean():.3f} · note {pris.mean():.3f} contre {y.max(1).values.mean():.3f}"
print(n, 'décisions', T, flush=True)
for e in range(EP):
    P = IA[torch.randperm(len(IA))]
    for i in range(len(IA) // LOT):
        j = P[i * LOT:(i + 1) * LOT]; l = bce(N(X[j]), Y[j]); opt.zero_grad(); l.backward(); opt.step(); sch.step()
    if e % 3 == 2 or e == EP - 1: print(e + 1, bilan(), flush=True)
th = []
for c in couches: th.append((c.weight.detach().numpy(), c.bias.detach().numpy()))
json.dump({'tailles': T, 'couches': [[[round(float(v), 4) for v in w.ravel()], [round(float(v), 4) for v in b]] for w, b in th]}, open(sys.argv[1], 'w'))
json.dump({'S': S[:5].tolist(), 'X': X[:5].tolist(), 'o': N(X[:5]).tolist()}, open(sys.argv[1] + '.verif', 'w'))
