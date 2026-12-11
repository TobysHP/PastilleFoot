# Analyse des passes imposées en match (fichiers .jsonl écrits par outils/temps-passe-match.js).
# Usage : python3 outils/temps-passe-analyse.py a.jsonl b.jsonl …
# Donne : la part de passes qui partent selon l'angle et la pression, le temps réel comparé à la table du laboratoire (TX de js/ai.js),
# et le modèle « chance que la passe parte » = sigmoïde((images du presseur − txP × images de frappe − txLat) / txScale).
import json, sys, re, numpy as np
src = open(__file__.replace('outils/temps-passe-analyse.py', 'js/ai.js')).read()
TX = json.loads(re.sub(r'(\w+):', r'"\1":', re.search(r'/\*TEMPS\*/(.*?)/\*FIN\*/', src).group(1)))
def lab(a, v):
    V, A, T = TX['V'], TX['A'], TX['T']; v = min(max(v, V[0]), V[-1])
    i = max(0, min(len(V) - 2, int(np.searchsorted(V, v, side='right')) - 1)); j = max(0, min(len(A) - 2, int(np.searchsorted(A, a, side='right')) - 1))
    fv = (v - V[i]) / (V[i + 1] - V[i]); fa = min(1, max(0, (a - A[j]) / (A[j + 1] - A[j])))
    return (T[i][j] * (1 - fa) + T[i][j + 1] * fa) * (1 - fv) + (T[i + 1][j] * (1 - fa) + T[i + 1][j + 1] * fa) * fv
files = [[json.loads(l) for l in open(f)] for f in sys.argv[1:]]
for F in files:
    for r in F: r['lab'] = lab(r['ang'], r['bv'])
rows = [r for F in files for r in F]
tr = [r for F in files for r in F[:int(len(F) * 0.8)]]; te = [r for F in files for r in F[int(len(F) * 0.8):]]   # test : les derniers 20 % de chaque fichier
def line(name, X):
    if not X: return
    part = [r for r in X if r['out'] == 'partie']
    print(f"{name:32s} {len(X):5d} passes · parties {100 * len(part) / len(X):3.0f} % · temps réel {np.mean([r['t'] for r in part]) / 60 if part else 0:.2f} s · table {np.mean([r['lab'] for r in part]) / 60 if part else 0:.2f} s")
print(len(rows), 'passes imposées')
for a, b in [(0, 15), (15, 45), (45, 90), (90, 135), (135, 181)]: line(f'angle {a}–{b}°', [r for r in rows if a <= r['ang'] < b])
for a, b in [(0, 15), (15, 30), (30, 60), (60, 121)]: line(f'presseur à {a / 60:.2f}–{b / 60:.2f} s', [r for r in rows if a <= r['tp'] < b])
P = [r for r in te if r['out'] == 'partie' and r['tp'] >= 30]
print('erreur moyenne de la table sur les matchs de test : %.2f s (%d passes)' % (np.mean([abs(r['lab'] - r['t']) for r in P]) / 60, len(P)))
X = np.array([[r['tp'], r['lab']] for r in tr]); y = np.array([1.0 if r['out'] == 'partie' else 0.0 for r in tr]); mu = X.mean(0); sd = X.std(0); Z = np.c_[np.ones(len(X)), (X - mu) / sd]; b = np.zeros(3)
for _ in range(5000): p = 1 / (1 + np.exp(-Z @ b)); b -= 0.5 * Z.T @ (p - y) / len(y)
c1 = b[1] / sd[0]; c2 = b[2] / sd[1]; c0 = b[0] - b[1] * mu[0] / sd[0] - b[2] * mu[1] / sd[1]
print('réglages à mettre dans js/ai.js : txP %.3f · txLat %.1f · txScale %.1f' % (-c2 / c1, -c0 / c1, 1 / c1))
yt = np.array([1.0 if r['out'] == 'partie' else 0.0 for r in te]); pt = np.array([1 / (1 + np.exp(-(c0 + c1 * r['tp'] + c2 * r['lab']))) for r in te])
print('erreur de prédiction sur le test (Brier) : %.3f · en répondant toujours « elle part » : %.3f' % (np.mean((pt - yt) ** 2), np.mean((1 - yt) ** 2)))
