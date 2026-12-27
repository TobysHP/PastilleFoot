"""L'équipe apprend de l'avis du simulateur, en match (27 décembre 2026).
  python3 avis_c.py attaque.json defense.json sortie      → sortie-attaque.json, sortie-defense.json (inchangée)
À une part des moments de choix, toutes les options d'un joueur sont simulées M fois sur H images (match_avis dans jeu.c), les autres jouant leur préféré. Le réseau apprend à donner plus de poids aux options qui valent mieux : gain = Σ π(option) × valeur(option), moins BETA × l'écart au réseau de départ. Comme le gain est proportionnel aux valeurs, leur bruit s'annule en moyenne.
MINUTES ; MATCHS (par tour), DUREE (images par match), PART (part des moments étudiés), PORTE (part du porteur ; 0 : seulement ses partenaires) ; H, M ; TIENT : images pendant lesquelles l'option étudiée d'un joueur sans ballon est gardée ; LR ; BETA ; DOUX (température des préférences pendant l'apprentissage) ; GARDE (avis gardés) ; APPRIS (avis relus par tour, tirés parmi les gardés), PASSAGES ; DEFS : défenses en plus, séparées par des virgules ; HASARD, OUVERT : départs, comme match_c.py ; SUIVI (minutes), NSUIVI ; GRAINE.
AVISGARDE : fichier où écrire les avis (.npy), pour apprendre plus tard ou ailleurs ; AVISLUS : fichiers d'avis déjà faits, séparés par des virgules."""
import sys, os, json, time, copy, glob, numpy as np, torch, torch.nn as nn
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from jeu_c import Jeu, phrase_match; from equipe_c import Reseau, charge, couches, lit, prend, num, E, GR, C, KF, NK, FIXE; from duel_c import ecrit
NQ = 36
def valeurs(X, LG, colonnes):
    """les valeurs des options dans l'ordre des colonnes du réseau : (moitié paire, moitié impaire, valides)"""
    n = len(X); A, B, V = np.zeros((n, colonnes), np.float32), np.zeros((n, colonnes), np.float32), np.zeros((n, colonnes), bool); no = X[:, LG].astype(int); nt = X[:, FIXE].astype(int); por = X[:, 0] > 0.5
    for f, W in ((X[:, LG + 1:LG + 1 + NQ], A), (X[:, LG + 1 + NQ:LG + 1 + 2 * NQ], B)): W[~por, :10] = f[~por, :10]; W[por, :9] = f[por, :9]
    V[~por, :10] = True; V[por, :9] = True
    for i in por.nonzero()[0]:   # le porteur : finir et conduire, puis deux passes par partenaire, puis frapper et les lancers, rangés à partir de la colonne KF
        k = 2 * nt[i]; r = no[i] - 9 - k; V[i, 9:9 + k] = True; V[i, KF:KF + r] = True
        for f, W in ((X[i, LG + 1:], A), (X[i, LG + 1 + NQ:], B)): W[i, 9:9 + k] = f[9:9 + k]; W[i, KF:KF + r] = f[9 + k:9 + k + r]
    return A, B, V
def main():
    J = Jeu(coeurs=C); fa, fd, S = sys.argv[1:4]; J.pas = int(num('PAS', 8)); LG = J.L.jeu_long(); P = Reseau(); charge(P, fa); P0 = copy.deepcopy(P); D = json.load(open(fd)); d0 = J.defense(D); PORTE = num('PORTE', 0)
    enC = lambda Q: J.equipe({k: (c.weight.detach().numpy(), c.bias.detach().numpy()) for k, c in couches(Q).items()}); depart = (enC(P0), d0); plus = [d0] + [J.defense(json.load(open(z))) for z in E.get('DEFS', '').split(',') if z]
    PR = list(P.sa.parameters()) + list(P.sans.parameters()); PR = PR if PORTE == 0 else list(P.parameters()); op = torch.optim.Adam(PR, num('LR', 3e-4), eps=1e-5); rng = np.random.default_rng(GR); g = (700 + GR) * 1000000000; t0 = vu = time.time(); FIN = t0 + 60 * num('MINUTES', 20); H, M, TEMP, BETA, LOT = int(num('H', 100)), int(num('M', 4)), num('DOUX', 1), num('BETA', 0.1), int(num('LOT', 2048)); sac = [np.load(z) for z in E.get('AVISLUS', '').split(',') if z]; suivi = []; total = sum(map(len, sac)); tour = 0; ns = int(num('NSUIVI', 100)); ch = [0., 0.]; sg = num('SIGMA', 0.023); ecrits = []
    def reg(d=7200, **k): return J.reglages_match(3, d, avance=True, **k)
    def mesure(): m = (enC(P), d0); b, _ = J.match(m, depart, reg(), 9700000, ns); c, _ = J.match(m, m, reg(), 9700000, ns); J.libere(m[0]); v = b['victoires']; return f"contre départ : {v[0]}-{b['nuls']}-{v[1]}, buts {b['buts'][0] / ns:.2f} à {b['buts'][1] / ns:.2f} | entre elles : {phrase_match(c)[phrase_match(c).index('buts par match'):]}"
    def garde(): ecrit(couches(P), S + '-attaque.json'); json.dump(D, open(S + '-defense.json', 'w'))
    def apprend(X, passages):
        d, _ = lit(torch.from_numpy(X[:, :LG].copy())); a, b, v = valeurs(X, LG, KF + 1 + NK); q = torch.from_numpy((a + b) / 2); v = torch.from_numpy(v); q = q - (q * v).sum(1, keepdim=True) / v.sum(1, keepdim=True); q = (q / sg).clamp(-5, 5) * v; n = len(X); s = []
        with torch.no_grad(): l0 = torch.cat([torch.log_softmax(P0(prend(d, slice(k, k + 16384))) / TEMP, 1) for k in range(0, n, 16384)])
        for _ in range(passages):
            for j in torch.randperm(n).split(LOT): l = torch.log_softmax(P(prend(d, j)) / TEMP, 1); p = l.exp(); gain = (p * q[j]).sum(1).mean(); ec = (p * (l - l0[j]).masked_fill(~v[j], 0)).sum(1).mean(); f = -gain + BETA * ec; op.zero_grad(); f.backward(); nn.utils.clip_grad_norm_(PR, 0.5); op.step(); s.append((gain.item(), ec.item()))
        return np.mean(s[-8:], 0)
    def juge(X):   # avis neufs : ce que gagne le choix d'aujourd'hui sur celui du départ, et ce que gagnerait le meilleur (choisi sur une moitié, jugé sur l'autre)
        d, _ = lit(torch.from_numpy(X[:, :LG].copy())); a, b, v = valeurs(X, LG, KF + 1 + NK); i = np.arange(len(X))
        with torch.no_grad(): k0, k1 = (Q(d).argmax(1).numpy() for Q in (P0, P))
        q = (a + b) / 2; bo = np.where(v, a, -9).argmax(1); return np.array([(q[i, k1] - q[i, k0]).mean(), (b[i, bo] - b[i, k0]).mean(), (k1 != k0).mean(), len(X)])
    print('départ · ' + mesure(), flush=True)
    if sac: X = np.concatenate(sac); print(len(X), 'avis relus ;', 'gain, écart', apprend(X, int(num('PASSAGES0', 10))).round(3), mesure(), flush=True)
    while time.time() < FIN:
        t1 = time.time(); moi = enC(P); h = int(rng.random() < 0.5); x = plus[0] if rng.random() < 0.5 else plus[int(rng.integers(len(plus)))]; X = J.avis_match((moi, d0), (moi, x), reg(int(num('DUREE', 900)), entier=False, tire=(h, h), hasard=num('HASARD', 0.8), ouvert=num('OUVERT', 0.6)), reg(), g, int(num('MATCHS', 48)), num('PART', 0.1), PORTE, int(num('TIENT', 24)), H, M); g += 10000; J.libere(moi); t2 = time.time(); ch[0] += t2 - t1; tour += 1
        suivi.append(juge(X)); total += len(X); sac.append(X); E.get('AVISGARDE') and ecrits.append(X)
        while sum(map(len, sac)) > num('GARDE', 200000): sac.pop(0)
        ap = apprend((lambda Z: Z[rng.permutation(len(Z))[:int(num('APPRIS', 16000))]])(np.concatenate(sac)), int(num('PASSAGES', 1))) if total >= num('DEBUT', 2000) else (0, 0); ch[1] += time.time() - t2
        if time.time() - vu > 60 * num('SUIVI', 5) or time.time() >= FIN: vu = time.time(); garde(); ecrits and np.save(E['AVISGARDE'], np.concatenate(ecrits).astype(np.float32)); z = np.array(suivi[-max(1, len(suivi) // 3):]); w = z[:, 3:] / z[:, 3].sum(); r = (z[:, :3] * w).sum(0); print(f"{(vu - t0) / 60:.0f} min · tour {tour} · {total} avis ({ch[0]:.0f} s de simulation, {ch[1]:.0f} s d'apprentissage) · sur avis neufs : gain du réseau {1000 * r[0]:+.2f} millièmes de but par choix (le meilleur choix : {1000 * r[1]:+.2f}), {100 * r[2]:.0f} % de choix changés · gain, écart {ap[0]:.3f} {ap[1]:.3f} · {mesure()}", flush=True)
if __name__ == '__main__': main()
