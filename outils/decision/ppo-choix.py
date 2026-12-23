"""Entraînement direct du réseau de décision (23 décembre 2026) : il joue seul des milliers de 2 contre 1, tire ses options au hasard selon ses préférences, et garde ce qui mène au but (PPO sur les 55 options). Aucune simulation, aucun professeur.
Récompense : au but, 1 − images/1500 ; ballon perdu ou temps écoulé, 0. Le jeu est celui de duo.js (OUVRIER=1).
python3 ppo-choix.py depart.json sortie.json       MINUTES, COEURS, PARTIES (par tour et par cœur), LR, ENT, BETA (préférences de départ multipliées), KL, GRAINE, LAMBDA"""
import sys, os, json, time, subprocess, numpy as np, torch
E = os.environ; num = lambda k, d: float(E.get(k) or d); torch.manual_seed(int(num('GRAINE', 1)))
C = int(num('COEURS', os.cpu_count())); torch.set_num_threads(C); ICI = os.path.dirname(os.path.abspath(__file__)); TMP = f"/dev/shm/choix-{os.getpid()}"; os.makedirs(TMP, exist_ok=True)
D = json.load(open(sys.argv[1])); T = D['tailles']; FIN = time.time() + 60 * num('MINUTES', 10); N = int(num('PARTIES', 500)); LAM = num('LAMBDA', 0.95); CLIP = 0.2; KL = num('KL', 0.015); ENT = num('ENT', 0.003); LR = num('LR', 1e-4)
def reseau(T):
    m = []; 
    for i in range(len(T) - 1): m += [torch.nn.Linear(T[i], T[i + 1])] + ([torch.nn.Tanh()] if i < len(T) - 2 else [])
    return torch.nn.Sequential(*m)
P = reseau(T); lin = [c for c in P if isinstance(c, torch.nn.Linear)]
with torch.no_grad():
    for c, (w, b) in zip(lin, D['couches']): c.weight.copy_(torch.tensor(w).view_as(c.weight)); c.bias.copy_(torch.tensor(b))
    lin[-1].weight *= num('BETA', 3); lin[-1].bias *= num('BETA', 3)
V = reseau([T[0], 256, 256, 1]); op = torch.optim.Adam(P.parameters(), LR, eps=1e-5); ov = torch.optim.Adam(V.parameters(), 5e-4)
def sauve(f):
    json.dump({'tailles': T, 'couches': [[[round(float(v), 4) for v in c.weight.detach().numpy().ravel()], [round(float(v), 4) for v in c.bias.detach().numpy()]] for c in lin]}, open(f, 'w'))
env = {**E, 'OUVRIER': '1'}; env.pop('DECIDE', None); env.pop('PLANS', None); O = [subprocess.Popen(['node', ICI + '/duo.js'], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, env=env) for _ in range(C)]
def joue(tour):
    with torch.no_grad(): np.concatenate([np.concatenate([c.weight.numpy(), c.bias.numpy()[:, None]], 1).ravel() for c in lin]).astype(np.float64).tofile(TMP + '/p.bin')
    for i, o in enumerate(O): o.stdin.write(f"{TMP}/p.bin {','.join(map(str, T))} {(100 + int(num('GRAINE', 1))) * 10000000 + (tour * C + i) * N} {N} {TMP}/{i}.bin\n"); o.stdin.flush()
    b = sum(int(o.stdout.readline().split()[0]) for o in O); return b / (N * C), torch.from_numpy(np.concatenate([np.fromfile(f"{TMP}/{i}.bin", np.float32).reshape(-1, 47) for i in range(C)]))
def mesure(f, g=9700000, n=1000):
    e = {**E, 'DECIDE': f}; e.pop('OUVRIER', None); e.pop('PLANS', None); k = n // C; r = [subprocess.Popen(['node', ICI + '/duo.js', str(k), str(g + i * k)], stdout=subprocess.PIPE, text=True, env=e) for i in range(C)]; r = [json.loads(p.communicate()[0]) for p in r]
    return sum(x['buts'] for x in r) / sum(x['n'] for x in r), sum(x['inter'] for x in r) / sum(x['n'] for x in r)
sauve(sys.argv[2]); best = mesure(sys.argv[2])[0]; print(f'départ : {100 * best:.1f} % seul', flush=True); tour = 0; vu = time.time(); moy = []
while time.time() < FIN:
    but, A = joue(tour); tour += 1; X, K, R, Z = A[:, :44], A[:, 44].long(), A[:, 45], A[:, 46]; n = len(A); moy.append(but)
    with torch.no_grad(): v = V(X)[:, 0]; lp = torch.log_softmax(P(X), 1); l0 = lp.gather(1, K[:, None])[:, 0]
    vn, rn, zn = v.numpy(), R.numpy(), Z.numpy(); adv = np.zeros(n, np.float32); g = 0.
    for i in range(n - 1, -1, -1):
        if zn[i]: g = rn[i] - vn[i]
        else: g = vn[i + 1] - vn[i] + LAM * g
        adv[i] = g
    ret = torch.from_numpy(adv) + v; adv = torch.from_numpy(adv); adv = (adv - adv.mean()) / (adv.std() + 1e-6); stop = tour <= 5   # cinq premiers tours : seul l'estimateur apprend
    for e in range(4):
        q = torch.randperm(n)
        for j in q.split(4096):
            lv = ((V(X[j])[:, 0] - ret[j]) ** 2).mean(); ov.zero_grad(); lv.backward(); ov.step()
            if stop: continue
            l = torch.log_softmax(P(X[j]), 1); d = l.gather(1, K[j][:, None])[:, 0] - l0[j]; ra = d.exp(); ent = -(l.exp() * l).sum(1).mean()
            perte = -torch.min(ra * adv[j], ra.clamp(1 - CLIP, 1 + CLIP) * adv[j]).mean() - ENT * ent; op.zero_grad(); perte.backward(); torch.nn.utils.clip_grad_norm_(P.parameters(), 0.5); op.step()
            if (ra - 1 - d).mean() > KL: stop = True
    if time.time() - vu > 60 * num('SUIVI', 5) or time.time() >= FIN:
        vu = time.time(); sauve(TMP + '/m.json'); s, it = mesure(TMP + '/m.json'); print(f"tour {tour} · en jouant au hasard {100 * np.mean(moy):.1f} % · seul {100 * s:.1f} % · passes interceptées {100 * it:.1f} % · hésitation {-(lp.exp() * lp).sum(1).mean():.2f}", flush=True); moy = []
        if s > best: best = s; sauve(sys.argv[2])
for o in O: o.stdin.close()
print(f'meilleur : {100 * best:.1f} %')
