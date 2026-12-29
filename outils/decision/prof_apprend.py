"""Apprendre des parties du professeur rapide (28 décembre 2026, prof_c.py) :
  1. la note d'une situation : ce qu'elle vaut quand l'équipe joue comme le professeur (1 au but, moins 1 % tous les quarts de seconde, 0 si le ballon est perdu avant) → sortie-note.pt, un réseau Valeur (equipe_c.py), pour envers_c.py (NOTE) ;
  2. des élèves, qui partent du réseau de base et refont ses choix → sortie-<variante>-attaque.json.
  python3 prof_apprend.py base-attaque.json sortie récolte1.npz récolte2.npz …
SUIVANT=1 : la note dit plutôt qui marquera le prochain but : +1 l'équipe qui a le ballon, −1 l'autre (une perte n'arrête rien) ; elle sert alors de juge au professeur lui-même (jeu.c, note_situation).
VARIANTES (« aucune » : seulement la note) : « nom:plan:gagnants:reste;… » : poids des choix du plan ; 1 : seulement en proportion de ce que la suite a rapporté de plus que la note ; poids de l'écart au réseau de base ailleurs. PASSESN (4), PASSES (4), LRN (5e-4), LR (3e-4), LOT (8192), GAMMA (0,99), LIGNESN (8 millions de lignes au plus). Une partie sur dix n'est jamais apprise."""
import os, sys, time, numpy as np
for k, v in dict(LIBRE=1, DEUX=1, MARGES=1, FRAPPER=1, LANCER=1).items(): os.environ[k] = str(v)
import torch, torch.nn as nn; torch.set_flush_denormal(True)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from equipe_c import *
def main():
    base, S, F = sys.argv[1], sys.argv[2], sys.argv[3:]; t0 = time.time(); M, V, G, d0 = [], [], [], 0
    for f in F:
        try: z = np.load(f); m, v = z['meta'], z['V']
        except Exception as e: print('illisible', f, e); continue
        m[:, 6] += d0; v[:, 0] += d0; d0 = int(m[:, 6].max()) + 1; M.append(m); V.append(v); G.append(f)
    pt = min(1., num('LIGNESN', 8e6) / sum(map(len, M))); K = [np.nonzero(rng_(500 + i).random(len(m)) < pt)[0] for i, m in enumerate(M)]; X = np.empty((sum(map(len, K)), FIXE + NK * NC), np.float16); i = 0   # LIGNESN lignes au plus, tirées au hasard : deux lignes voisines se ressemblent, et la mémoire d'une machine de GitHub n'en tient pas douze millions
    for f, k in zip(G, K): X[i:i + len(k)] = np.load(f)['X'][k]; i += len(k)
    M = [m[k] for m, k in zip(M, K)]; print(f"{100 * pt:.0f} % des lignes gardées", flush=True)
    M, V = np.concatenate(M), np.concatenate(V); n = len(X); SU = num('SUIVANT', 0) > 0; print(f"{len(np.unique(M[:, 6]))} parties, {int((V[:, 2] == 1).sum())} buts, {int((V[:, 2] == 2).sum())} pertes", flush=True); V = V[V[:, 2] == 1] if SU else V; part = M[:, 6].astype(np.int64); eq = M[:, 4].astype(int) // 4; g15 = num('GAMMA', .99); LOT = int(num('LOT', 8192))
    # la suite de chaque ligne : le premier événement de sa partie après elle
    ce, cl = V[:, 0].astype(np.int64) * 10000 + V[:, 1].astype(np.int64), part * 10000 + M[:, 5].astype(np.int64); o = np.argsort(ce, kind='stable'); r = np.searchsorted(ce[o], cl, side='right'); ok = r < len(o); e = o[np.minimum(r, len(o) - 1)]; ok &= V[e, 0].astype(np.int64) == part; dt = V[e, 1] - M[:, 5]; but = ok & (V[e, 2] == 1); y = np.where(but, np.where(V[e, 3] == eq, 1, -1) * g15 ** (dt / 15), 0).astype(np.float32); coupe = ~ok
    te = (part * 2654435761 % 1000) < 100; tr, tt = np.nonzero(~te)[0], np.nonzero(te)[0]; print(f"{n} lignes de {len(np.unique(part))} parties, {int((V[:, 2] == 1).sum())} buts, {int((V[:, 2] == 2).sum())} pertes, {100 * coupe.mean():.0f} % de lignes sans suite · {100 * (M[:, 3] == 2).mean():.0f} % de choix d'un plan, {100 * (M[:, 3] == 1).mean():.0f} % laissés au réseau dans un plan · {time.time() - t0:.0f} s", flush=True)
    def lot(j): j = np.asarray(j); a = np.zeros((len(j), FIXE + 7 + NK * NC), np.float32); a[:, :FIXE] = X[j, :FIXE]; a[:, FIXE:FIXE + 7] = M[j]; a[:, FIXE + 7:] = X[j, FIXE:]; return lit(torch.from_numpy(a))
    # 1. la note. Une possession coupée par la fin de la partie vaut, à la fin, ce que la note en dit (repris à chaque passe)
    N = Valeur(MARGES); op = torch.optim.Adam(N.parameters(), num('LRN', 5e-4), eps=1e-5); PN = int(num('PASSESN', 4)); fin = np.zeros(d0, np.float32); np.maximum.at(fin, part, M[:, 5]); der = coupe & (M[:, 5] >= fin[part] - 8); sg = np.where(eq == 0, 1, -1).astype(np.float32) if SU else np.ones(n, np.float32); Y = torch.from_numpy(y.copy())
    def note(j):
        with torch.no_grad(): return torch.cat([N(lot(j[i:i + 32768])[0]) for i in range(0, len(j), 32768)]).numpy()
    for ep in range(PN):
        for g in op.param_groups: g['lr'] = num('LRN', 5e-4) * (1 - ep / PN) ** .5
        for j in np.array_split(rng_(ep).permutation(tr), max(1, len(tr) // LOT)): d, _ = lot(j); l = ((N(d) - Y[j]) ** 2).mean(); op.zero_grad(); l.backward(); nn.utils.clip_grad_norm_(N.parameters(), 1.); op.step()
        i = np.nonzero(der)[0]; b, c = np.zeros(d0, np.float32), np.zeros(d0, np.float32); np.add.at(b, part[i], sg[i] * note(i)); np.add.at(c, part[i], 1); q = np.nonzero(coupe)[0]; Y[q] = torch.from_numpy((sg[q] * np.clip(b / np.maximum(c, 1), -1 if SU else 0, 1)[part[q]] * g15 ** ((fin[part[q]] - M[q, 5]) / 15)).astype(np.float32))
        v = note(tt); w = ~coupe[tt]; a, b_ = v[w], y[tt][w]; h = np.array_split(np.argsort(a), 10); print(f"note · passe {ep + 1} · {time.time() - t0:.0f} s · jamais vues : corrélation {np.corrcoef(a, b_)[0, 1]:.3f}, part expliquée {100 * (1 - ((b_ - a) ** 2).mean() / b_.var()):.1f} % · par dixième, prévu {' '.join(f'{100 * a[x].mean():.0f}' for x in h)}, vrai {' '.join(f'{100 * b_[x].mean():.0f}' for x in h)}", flush=True); torch.save(N.state_dict(), S + '-note.pt')
    if SU: d_ = {k: [c.weight.detach().numpy().ravel().round(5).tolist(), c.bias.detach().numpy().round(5).tolist()] for k, c in [(k, getattr(N.t, k)) for k in CLES[:6]] + [('v', N.v)]}; json.dump(d_, open(S + '-note.json', 'w'))   # pour jeu.c (jeu_c.py, noteur)
    if E.get('VARIANTES') == 'aucune': return
    # 2. les élèves
    plan = torch.from_numpy(M[:, 3] == 2); P0 = Reseau(); charge(P0, base); sup = tr if num('LIGNES', 0) <= 0 else rng_(9).permutation(tr)[:int(num('LIGNES', 0))]; av = np.zeros(n, np.float32)
    for i in range(0, n, 262144): j = np.arange(i, min(n, i + 262144)); av[j] = Y[j].numpy() - note(j)
    av = torch.from_numpy(av); s_ = float(av.std()); tz = tt[:200000]
    def bilan(P):
        a = [0.] * 6
        with torch.no_grad():
            for i in range(0, len(tz), 32768):
                j = tz[i:i + 32768]; d, k = lot(j); l, l0 = torch.log_softmax(P(d), 1), torch.log_softmax(P0(d), 1); w = plan[j].float(); u = 1 - w; a[0] += float((w * -l.gather(1, k[:, None])[:, 0]).sum()); a[1] += float((w * (l.argmax(1) == k)).sum()); a[2] += float(w.sum()); a[3] += float((u * (l.argmax(1) == l0.argmax(1))).sum()); a[4] += float(u.sum())
        return f"choix du plan refait {100 * a[1] / a[2]:.1f} %, surprise {a[0] / a[2]:.2f} ; ailleurs, même choix que la base {100 * a[3] / a[4]:.0f} %"
    print('base ·', bilan(P0), flush=True)
    for z in (E.get('VARIANTES') or 'eleve:1:0:1;gagnants:1:1:1').split(';'):
        nom, cp, cg, cr = z.split(':'); cp, cg, cr = float(cp), float(cg), float(cr); torch.manual_seed(1); P = Reseau(); charge(P, base); op = torch.optim.Adam(P.parameters(), num('LR', 3e-4), eps=1e-5); NP = int(num('PASSES', 4))
        for ep in range(NP):
            for g in op.param_groups: g['lr'] = num('LR', 3e-4) * (1 - ep / NP)
            for j in np.array_split(rng_(100 + ep).permutation(sup), max(1, len(sup) // LOT)):
                d, k = lot(j); l = torch.log_softmax(P(d), 1); w = plan[j].float()
                with torch.no_grad(): p0 = torch.log_softmax(P0(d), 1)
                p = w * (torch.exp(av[j] / s_).clamp(max=5) if cg else 1); pe = -cp * (p * l.gather(1, k[:, None])[:, 0]).mean() + cr * ((p0.exp() * (p0 - l).clamp(-50, 50)).sum(1) * (1 - w)).mean(); op.zero_grad(); pe.backward(); nn.utils.clip_grad_norm_(P.parameters(), 1.); op.step()
            print(f"{nom} · passe {ep + 1} · {time.time() - t0:.0f} s · {bilan(P)}", flush=True)
        sauve(P, f"{S}-{nom}-attaque.json")
def rng_(k): return np.random.default_rng(1000 + k)
if __name__ == '__main__': main()
