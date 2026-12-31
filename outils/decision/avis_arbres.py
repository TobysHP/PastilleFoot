"""Apprendre des avis du professeur par des arbres (31 décembre 2026). Avec les mêmes observations et les mêmes avis, des arbres de décision prévoient ce que vaut chaque option deux à trois fois mieux que notre réseau (31 % des écarts contre 12 %). Ils servent d'intermédiaire : le professeur note quelques milliers de moments (avis_prof.py), les arbres en tirent une règle générale, et le réseau, seul à jouer, l'apprend sur autant de moments qu'on veut.
  python3 avis_arbres.py base-attaque.json base-defense.json sortie récolte1.npz récolte2.npz …      → sortie-s<seuil>-attaque.json, jugées en plein jeu contre la base
Seul le porteur change (les partenaires choisissent déjà aussi bien que les avis). ARBRES (600), SEUILS (« 10,20,40 », en millièmes de but : on ne change un choix que s'il vaut nettement mieux), COPIES (6000 parties de 30 s où le réseau apprend), PASSESC (8), LRC (1e-3), DEFS : défenses en plus, MATCHS (3000), AVECP (1 : les arbres voient aussi ce que le réseau pense de chaque option). Une partie sur dix n'est jamais apprise."""
import os, sys, time, copy, json, numpy as np
for k, v in dict(LIBRE=1, DEUX=1, MARGES=1, FRAPPER=1, LANCER=1).items(): os.environ[k] = str(v)
import torch, torch.nn as nn, lightgbm as lgb; torch.set_flush_denormal(True)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from equipe_c import *; from jeu_c import Jeu
G = FIXE + 1; NB = 15; NO = NB + 1 + NK; COLS = np.concatenate([np.arange(NB), np.arange(KF, KF + 1 + NK)]); AP = int(num('AVECP', 1)); F = G + NC + 1 + 2 * AP   # le porteur : 9 gestes, 3 partenaires × 2, frapper, NK lancers
def lignes(gl, op, lo):
    """une ligne par option : la situation, ce qu'on sait de l'option, son numéro, et ce que le réseau en pense"""
    n = len(gl); r = np.empty((n, NO, F), np.float32); r[:, :, :G] = gl[:, None]; r[:, :, G:G + NC] = np.nan; r[:, NB + 1:, G:G + NC] = op; r[:, :, G + NC] = np.arange(NO)[None]
    if AP: z = lo - lo.max(1, keepdims=True); r[:, :, G + NC + 1] = z; r[:, :, G + NC + 2] = (z[:, :, None] < z[:, None, :]).sum(2)
    return r.reshape(n * NO, F)
def main():
    base, fd, S, FI = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:]; t0 = time.time(); J = Jeu(); J.pas = 8; lj = lambda f: json.load(open(f)); P0 = Reseau(); charge(P0, base)
    def pref(X):   # ce que le réseau pense de chaque option, dans l'ordre des avis (X : lignes complètes)
        with torch.no_grad(): return torch.cat([torch.log_softmax(P0(lit(torch.from_numpy(X[i:i + 16384]))[0]), 1) for i in range(0, len(X), 16384)]).numpy()[:, COLS]
    gl, op, lo, V, K0, TE = [], [], [], [], [], []; d0 = 0
    for f in FI:
        try: z = np.load(f); s = z['X'][:, 0] > .5; X = z['X'][s].astype(np.float32); q = z['q'][s]; A, B = z['A'][s][:, :NO].astype(np.float32), z['B'][s][:, :NO].astype(np.float32); assert (z['n'][s] == NO).all()
        except Exception as e: print('illisible', f, repr(e)[:80]); continue
        a = np.zeros((len(X), FIXE + 7 + NK * NC), np.float32); a[:, :FIXE + 2] = X[:, :FIXE + 2]; a[:, FIXE + 7:] = X[:, FIXE + 2:]; gl.append(X[:, :G]); op.append(X[:, FIXE + 2:].reshape(-1, NK, NC)); lo.append(pref(a)); V.append(np.stack([A, B])); TE.append(((q[:, 2].astype(np.int64) + d0) * 2654435761 % 1000) < 100); d0 += int(z['q'][:, 2].max()) + 1
    gl, op, lo, V, te = np.concatenate(gl), np.concatenate(op), np.concatenate(lo), np.concatenate(V, 1), np.concatenate(TE); M = V.mean(0); M = M - M.mean(1, keepdims=True); tr, tt = np.nonzero(~te)[0], np.nonzero(te)[0]; k0 = lo.argmax(1)
    d = lgb.Dataset(lignes(gl[tr], op[tr], lo[tr]), M[tr].ravel() * 20, categorical_feature=[G + NC], params=dict(max_bin=63)); d.construct(); b = lgb.train(dict(objective='l2', num_leaves=63, learning_rate=.08, feature_fraction=.35, bagging_fraction=.6, bagging_freq=1, min_data_in_leaf=60, lambda_l2=5, num_threads=os.cpu_count(), max_bin=63, verbose=-1), d, int(num('ARBRES', 600))); del d
    def vaut(g, o, l): p = np.concatenate([b.predict(lignes(g[i:i + 20000], o[i:i + 20000], l[i:i + 20000])).reshape(-1, NO) for i in range(0, len(g), 20000)]) / 20; return p - p.mean(1, keepdims=True)
    p = vaut(gl[tt], op[tt], lo[tt]); ii = np.arange(len(tt)); Mt, k = M[tt], k0[tt]; a, c = V[0][tt], V[1][tt]; pos = ((c[ii, a.argmax(1)] - c[ii, k]) + (a[ii, c.argmax(1)] - a[ii, k])) / 2; print(f"{len(tr)} avis du porteur appris, {len(tt)} jamais vus · {time.time() - t0:.0f} s : {100 * (1 - ((p - Mt) ** 2).sum() / (Mt ** 2).sum()):.1f} % des écarts expliqués ; possible {1000 * pos.mean():.1f} millièmes par choix", flush=True)
    for s in (0, 10, 20, 40, 80): k1 = p.argmax(1); g = p[ii, k1] - p[ii, k]; ch = g > s / 1000; x = np.where(ch, Mt[ii, k1] - Mt[ii, k], 0); print(f"  change si mieux de {s} : {100 * ch.mean():.0f} % des choix, gain {1000 * x.mean():+.2f} ± {1000 * x.std() / len(x) ** .5:.2f} (prévu {1000 * np.where(ch, g, 0).mean():+.2f})", flush=True)
    # le réseau apprend sur ses propres parties, porteur seulement ; ailleurs, il garde exactement ses préférences
    a0 = J.equipe(lj(base)); D = [J.defense(lj(f)) for f in [fd] + [z for z in E.get('DEFS', '').split(',') if z]]; L = []; nm = int(num('COPIES', 6000))
    for i in range(2 * len(D)): x, y = D[i % len(D)], D[(i + 1) % len(D)]; _, l = J.match((a0, x), (a0, y), J.reglages_match(3, 1800, entier=False, hasard=1, ouvert=.6, avance=True, tire=(i % 2, i % 2), garde=(1, 0)), 9100000000 + i * 100000, nm // len(D) // 2 + 1, garde=True); L += l
    C = np.concatenate(L); del L; C = C[C[:, 0] < 1.5]; por = C[:, 0] > .5; rg = np.random.default_rng(4); C = np.concatenate([C[por], C[~por][rg.random((~por).sum()) < .25]]); m = int(por.sum()); lc = pref(C[:m]); v = vaut(C[:m, :G], C[:m, FIXE + 7:].reshape(-1, NK, NC), lc); T = torch.from_numpy(C); del C; d, _ = lit(T); print(f"{m} choix du porteur notés par les arbres, {len(T) - m} de partenaires · {time.time() - t0:.0f} s", flush=True)
    with torch.no_grad(): z0 = torch.cat([P0(prend(d, slice(k, k + 16384))) for k in range(0, len(T), 16384)])
    kc = lc.argmax(1); jj = np.arange(m); k1 = v.argmax(1); g = v[jj, k1] - v[jj, kc]; r = J.reglages_match(3, 1800, entier=False, hasard=1, ouvert=.6, avance=True); nj = int(num('MATCHS', 3000)); cols = torch.from_numpy(COLS)
    for s in (E.get('SEUILS') or '10,20,40').split(','):
        ch = torch.from_numpy(np.nonzero(g > float(s) / 1000)[0]); cible = cols[torch.from_numpy(np.where(g > float(s) / 1000, k1, kc))]; zc = z0.clone(); zc[ch, cible[ch]] = z0[ch].max(1)[0] + 2; zc = torch.log_softmax(zc, 1); torch.manual_seed(1); P = copy.deepcopy(P0); lr, NP = num('LRC', 1e-3), int(num('PASSESC', 8)); o = torch.optim.Adam(P.parameters(), lr, eps=1e-5); pd = torch.ones(len(T)); pd[ch] = 2.
        for ep in range(NP):
            for j in torch.randperm(len(T)).split(4096):
                for h in o.param_groups: h['lr'] = lr * (1 - ep / NP)
                l = ((zc[j].exp() * (zc[j] - torch.log_softmax(P(prend(d, j)), 1)).clamp(-50, 50)).sum(1) * pd[j]).mean(); o.zero_grad(); l.backward(); nn.utils.clip_grad_norm_(P.parameters(), 1.); o.step()
        with torch.no_grad(): k2 = torch.cat([P(prend(d, slice(k, k + 16384))) for k in range(0, len(T), 16384)]).argmax(1)
        inv = np.full(KF + 1 + NK, -1); inv[COLS] = np.arange(NO); e2 = inv[k2[:m].numpy()]; nom = f"{S}-s{s}-attaque.json"; sauve(P, nom); e = J.equipe(lj(nom)); t = []; tot = [0, 0]
        for i, x in enumerate(D): bi, _ = J.match((e, x), (a0, x), r, 9300000 + i * 10000, nj); u, w = bi['buts']; tot[0] += u; tot[1] += w; t.append(f"{100 * u / nj:.1f} à {100 * w / nj:.1f}")
        n = nj * len(D); print(f"seuil {s} · {time.time() - t0:.0f} s · {100 * len(ch) / m:.0f} % des choix du porteur à changer, {100 * float((k2[ch] == cible[ch]).float().mean()):.0f} % de ceux-là appris, {100 * float((k2[m:] == z0[m:].argmax(1)).float().mean()):.0f} % des partenaires inchangés, gain prévu {1000 * float((v[jj, e2] - v[jj, kc]).mean()):+.2f} (visé {1000 * np.where(g > float(s) / 1000, g, 0).mean():+.2f}) · en plein jeu contre la base, même défense, buts pour cent parties : {100 * tot[0] / n:.1f} à {100 * tot[1] / n:.1f} (± {100 * max(tot) ** .5 / n:.1f}) ; par défense : {' ; '.join(t)}", flush=True); J.libere(e)
if __name__ == '__main__': main()
