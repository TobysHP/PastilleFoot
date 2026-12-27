"""Une équipe qui imagine des plans et les fait noter par un réseau (note_c.py), sans aucune simulation : exercices « marquer » et « sortir du pressing » (défense match-5), puis premier but contre une autre équipe. python3 note_match.py note.pt attaque.json defense.json [n]
RECHERCHES : « nom:plans:tours:marge;… » : plans tirés au hasard, tours de recherche joueur par joueur à partir des 4 meilleurs, avance qu'il faut sur le réseau seul (millièmes) ; ADVERSAIRE (match-4) ; TOUS, TIENT : images entre deux plans (24), durée d'un plan (48)."""
import sys, os, time, numpy as np, torch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from jeu_c import *; from note_c import *
P = os.path.dirname(os.path.abspath(__file__)) + '/poids/'
def ouvre_note(f): z = torch.load(f); R = Note(*z['tailles']); R.load_state_dict(z['poids']); return R.eval()
def tire(c, K, rng):
    """K plans au hasard par situation, comme tire_plan dans jeu.c"""
    n = len(c); r = .15 + .7 * rng.random((n, K, 1)); u = rng.random((n, K, 4)); w = rng.random((n, K, 4)); k = np.where(w < .1333, 9, np.where(w > .96, 0, rng.integers(1, 9, (n, K, 4)))); v = rng.random((n, K)); a = np.select([v < .3, v < .4, v < .5, v < .75], [rng.integers(1, 9, (n, K)), np.full((n, K), 19), np.zeros((n, K), int), 20 + rng.integers(16, size=(n, K))], 9 + rng.integers(6, size=(n, K))); por = np.arange(4)[None, None] == c[:, None, None]; k = np.where(por, a[..., None], k); k = np.where(u < r, -1, k); k[..., 3] = np.where(c[:, None] == 3, k[..., 3], -1); return k
def joueur(R, plans=48, tours=0, marge=0., graine=0):
    rng = np.random.default_rng(graine)
    def choisit(m, x):
        with torch.no_grad():
            z = Situation(m, x); n = z.n; c = m[:, 2].astype(int); l = R.lis(z); k = torch.from_numpy(np.concatenate([-np.ones((n, 1, 4), int), tire(c, plans, rng)], 1)); q = R.note(l, z.code(k)); q0 = q[:, 0]
            if tours:
                b = q.topk(4, 1).indices; k = k.gather(1, b[..., None].expand(n, 4, 4)); q = q.gather(1, b); por = torch.from_numpy(c)
                for _ in range(tours):
                    for p in range(4):
                        opt = torch.arange(-1, 36); kk = k[:, :, None].expand(n, 4, 37, 4).clone(); kk[..., p] = opt; v = R.note(l, z.code(kk.reshape(n, 148, 4))).view(n, 4, 37); est = (por == p)[:, None, None]; bon = torch.where(est, (opt < 15) | (opt > 18), (opt < 10) if p < 3 else (opt < 0)); v = v.masked_fill(~bon.expand_as(v), -9); j = v.argmax(2); q = v.gather(2, j[..., None])[..., 0]; k = kk.gather(2, j[..., None, None].expand(n, 4, 1, 4))[:, :, 0]
            j = q.argmax(1); r = k[torch.arange(n), j]; r[(q[torch.arange(n), j] - q0) < marge / 1000] = -1; return r.numpy()
    return choisit
def main():
    R = ouvre_note(sys.argv[1]); J = Jeu(); J.pas = 8; a = J.equipe(lit(sys.argv[2])); d = J.defense(lit(sys.argv[3])); n = int(sys.argv[4]) if len(sys.argv) > 4 else 400; eq = lambda x: (J.equipe(lit(P + x + '-attaque.json')), J.defense(lit(P + x + '-defense.json'))); m6 = eq('match-6'); d5 = J.defense(lit(P + 'match-5-defense.json')); rb = J.reglages_match(3, 1800, entier=False, hasard=.8, ouvert=.6, avance=True); BM = J.banque(m6, m6, rb, 9790000, 1600, xa=100., xd=1e9, dmax=1e9); BS = J.banque(m6, m6, rb, 9790000, 1600); e = (a, d5); r = J.reglages_match(3, 3600, entier=False, hasard=0, avance=True); adv = eq(os.environ.get('ADVERSAIRE', 'match-4')); T = dict(tous_les=num('TOUS', 24), tient=num('TIENT', 48)); I = lambda B: B[np.linspace(0, len(B) - 1, n).astype(int)]
    for z in ('réseau seul:0:0:0;' + os.environ.get('RECHERCHES', '48:48:0:0;48 marge 5:48:0:5;200:200:0:0;200 marge 10:200:0:10;recherche:48:2:0;recherche marge 10:48:2:10')).split(';'):
        nom, p, t, mg = z.split(':'); f = joueur(R, int(p), int(t), float(mg)) if int(p) else (lambda m, x: -np.ones((len(m), 4), int)); t0 = time.time(); M_ = J.groupe(e, e, rb, f, n, 9791000, banque=I(BM), duree=720, perte=1, **T); S_ = J.groupe(e, e, rb, f, n, 9791000, banque=I(BS), duree=600, xs=50., perte=1, **T); V = J.groupe((a, d), adv, r, f, n, 5000000, duree=3600, **T); b = lambda X: np.bincount(X[:, 0], minlength=5); m, s, v = b(M_), b(S_), b(V)
        print('SOMME', nom.replace(' ', '-'), n, m[1], m[2], s[1], s[2], v[1], v[3], V[:, 2].sum(), V[:, 1].sum()); print(f"   {nom} : marquer {100 * m[1] / n:.1f} % (perdu {100 * m[2] / n:.0f}) · sortir {100 * s[1] / n:.1f} % (perdu {100 * s[2] / n:.0f}) · premier but en 60 s : {v[1]} marqués, {v[3]} encaissés sur {n} · {3600 * V[:, 2].sum() / V[:, 1].sum():.1f} pertes par minute · plans suivis {100 * V[:, 3].sum() / max(1, V[:, 4].sum()):.0f} % · {time.time() - t0:.0f} s", flush=True)
if __name__ == '__main__': main()
