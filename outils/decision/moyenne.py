"""Plusieurs machines entraînent la même équipe à partir des mêmes poids, chacune avec ses propres parties ; on garde la moyenne de leurs poids (27 décembre 2026 : la moyenne de onze entraînements marque plus que chacun d'eux). Une machine deux fois plus rapide compte deux fois plus (tours faits, dans l'état ; 30 décembre 2026).
ELAN=m (0) : garde aussi une part m du pas de la manche d'avant, comme une bille qui roule ; DEPUIS : préfixe des poids du début de la manche (attaque), AVANT : préfixe de la moyenne d'avant, dont l'état garde le dernier pas (30 décembre 2026 : aller trois fois plus loin que la moyenne marque encore plus, et deux pas de suite vont dans le même sens).
  python3 moyenne.py sortie préfixe1 préfixe2 …      préfixe-attaque.json, préfixe-defense.json, préfixe-etat.pt (s'ils existent)  →  sortie-attaque.json, sortie-defense.json, sortie-etat.pt"""
import sys, os, json, numpy as np, torch
S, L = sys.argv[1], sys.argv[2:]; Z = {x: torch.load(f'{x}-etat.pt') for x in L if os.path.exists(f'{x}-etat.pt')}; T = {x: float(Z[x]['atv'].get('tours', 1)) if x in Z else 1. for x in L}; print('tours :', *(f'{t:.0f}' for t in T.values()))
ELAN, PAS = float(os.environ.get('ELAN') or 0), None
for q in ('attaque', 'defense'):
    X = [x for x in L if os.path.exists(f'{x}-{q}.json')]; W = [json.load(open(f'{x}-{q}.json')) for x in X]; t = [T[x] for x in X]
    if not W: continue
    M = {k: [np.average([w[k][i] for w in W], 0, t) for i in (0, 1)] for k in W[0]}; print(q, ':', len(W), 'réseaux')
    if ELAN and q == 'attaque':
        B = {k: [np.array(x) for x in v] for k, v in json.load(open(os.environ['DEPUIS'])).items()}; e = os.environ.get('AVANT', '') + '-etat.pt'; P0 = torch.load(e).get('pas') if os.path.exists(e) else None
        PAS = {k: [M[k][i] - B[k][i] + (ELAN * P0[k][i].numpy() if P0 else 0) for i in (0, 1)] for k in M}; n_ = lambda X: float(np.sqrt(sum((x ** 2).sum() for v in X.values() for x in v))); print(f"élan {ELAN} : pas de la manche {n_({k: [M[k][i] - B[k][i] for i in (0, 1)] for k in M}):.2f}, pas fait {n_(PAS):.2f}"); M = {k: [B[k][i] + PAS[k][i] for i in (0, 1)] for k in M}
    json.dump({k: [x.round(5).tolist() for x in v] for k, v in M.items()}, open(f'{S}-{q}.json', 'w'))
if Z:
    P = torch.tensor([T[x] for x in Z]); P = P / P.sum(); Z = list(Z.values()); m = lambda X: (torch.stack(X) * P.view(-1, *[1] * X[0].dim())).sum(0); torch.save({**{v: {k: m([z[v][k] for z in Z]) for k in Z[0][v]} for v in ('va', 'vd', 'vt')}, 'atv': {f: float(np.average([z['atv'][f] for z in Z], weights=P.numpy())) for f in Z[0]['atv']}, **({'pas': {k: [torch.from_numpy(x).float() for x in v] for k, v in PAS.items()}} if PAS else {})}, S + '-etat.pt')
