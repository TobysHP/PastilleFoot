"""Plusieurs machines entraînent la même équipe à partir des mêmes poids, chacune avec ses propres parties ; on garde la moyenne de leurs poids (27 décembre 2026 : la moyenne de onze entraînements marque plus que chacun d'eux).
  python3 moyenne.py sortie préfixe1 préfixe2 …      préfixe-attaque.json, préfixe-defense.json, préfixe-etat.pt (s'ils existent)  →  sortie-attaque.json, sortie-defense.json, sortie-etat.pt"""
import sys, os, json, numpy as np
S, L = sys.argv[1], sys.argv[2:]
for q in ('attaque', 'defense'):
    W = [json.load(open(f'{x}-{q}.json')) for x in L if os.path.exists(f'{x}-{q}.json')]
    if W: json.dump({k: [np.mean([w[k][i] for w in W], 0).round(5).tolist() for i in (0, 1)] for k in W[0]}, open(f'{S}-{q}.json', 'w')); print(q, ':', len(W), 'réseaux')
F = [f'{x}-etat.pt' for x in L if os.path.exists(f'{x}-etat.pt')]
if F:
    import torch
    Z = [torch.load(f) for f in F]; torch.save({**{v: {k: torch.stack([z[v][k] for z in Z]).mean(0) for k in Z[0][v]} for v in ('va', 'vd', 'vt')}, 'atv': {f: float(np.mean([z['atv'][f] for z in Z])) for f in Z[0]['atv']}}, S + '-etat.pt')
