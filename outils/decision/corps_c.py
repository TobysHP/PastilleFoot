"""La passe au corps à corps (27 décembre 2026). En match, le porteur a un adversaire collé au ballon les deux tiers du temps ; une passe tentée là n'arrivait que 6 fois sur 100, alors qu'un partenaire est presque toujours libre.
Le réseau de passe sous pression apprend à partir de vraies mêlées de match (match_duels dans jeu.c), et continue d'apprendre dans les situations ordinaires pour ne pas les oublier. Jeu en C ; le verdict se mesure avec le code du labo.
  python3 corps_c.py attaque.json defense.json sortie.json
MINUTES ; MATCHS (par tour) ; ORDINAIRE : parties d'atelier par tour (gestes en situation, passe sous pression seule) ; TOUSLES : images de mêlée par essai ; PRES ; PERTE ; GAMG (décote par image) ; LRG, KLG, EPOQUES, LOT, SIGMAG ; PAS ; GDEPART : gestes de départ ; W : 1 passe, 2 passe sous pression ; NEUF=1 : la moitié des neurones cachés en plus (NEUF=128 : largeur) ; GRAINE, SUIVI."""
import sys, os, json, time, numpy as np, torch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from jeu_c import Jeu, NOMSG, lit; from gestes_c import Gestes, Reseau
E = os.environ; num = lambda k, d: float(E.get(k) or d); C = int(num('COEURS', os.cpu_count())); torch.set_num_threads(C); GR = int(num('GRAINE', 1)); torch.manual_seed(GR); rng = np.random.default_rng(GR)
def phrase(b): n = max(1, b[0]); return f"{n:.0f} essais, réussis {100 * b[1] / n:.1f} %, autre partenaire {100 * b[2] / n:.1f}, perdus avant de partir {100 * b[3] / n:.1f}, en route {100 * b[4] / n:.1f}, trop longs {100 * b[5] / n:.1f} ; partie en {b[6] / max(1, n - b[3] - b[5]):.0f} images"
def main():
    J = Jeu(coeurs=C); J.pas = int(num('PAS', 8)); fa, fd, S = sys.argv[1:4]; T = (J.equipe(lit(fa)), J.defense(lit(fd))); W = int(num('W', 2)); q = W   # rang du geste dans NOMSG : 1 passe, 2 pression
    G = Gestes(J, num('LRG', 3e-4), num('KLG', 0.02), num('GAMG', 0.99), epoques=int(num('EPOQUES', 3)), lot=int(num('LOT', 4096)), chauffe=int(num('CHAUFFE', 5)), sigma=num('SIGMAG', -0.9)); E.get('GDEPART') and G.charge(E['GDEPART'])
    r = J.reglages_match(3, 3600, avance=True); f = dict(w=W, perte=num('PERTE', -0.3), pres=num('PRES', 15), gam=num('GAMG', 0.99)); NM, NO = int(num('MATCHS', 24)), int(num('ORDINAIRE', 300)); g = (300 + GR) * 1000000000; t0 = vu = time.time(); FIN = t0 + 60 * num('MINUTES', 10); tour = 0; B = []; chrono = [0., 0.]
    def suivi():
        b, _ = J.duels(T, T, r, 9795000, 60, tous_les=60., **f); o, _ = J.joue_gestes(T[0], J.reglages('3x2,3x3', libre=True, D=T[1], avance=True), np.full((4, 5), 1e-9), 9870001, 1500); return phrase(b) + f" | situations ordinaires de l'atelier : passe sous pression {100 * o['reussis'][q] / max(1, o['reussis'][q] + o['rates'][q]):.0f} % sur {o['essais'][q]}, buts {100 * o['buts'] / o['parties']:.1f} %"
    print('départ · ' + suivi(), flush=True)
    while time.time() < FIN:
        t1 = time.time(); b, L = J.duels(T, T, r, g, NM, sig=G.sigmas(), tous_les=num('TOUSLES', 25), **f); g += NM; B.append(b); LL = [L[L[:, 0] == q]]
        if NO: s = np.array(G.sigmas()); s[[k for k in range(4) if k != q]] = 1e-9; _, X = J.joue_gestes(T[0], J.reglages(('3x1', '3x2', '3x3')[tour % 3], libre=True, D=T[1], avance=True, vite=float(rng.uniform(.8, 1))), s, g, NO); g += NO; LL.append(X[X[:, 0] == q])
        chrono[0] += time.time() - t1; t1 = time.time(); tour += 1; G.apprend(np.concatenate(LL)); chrono[1] += time.time() - t1
        if time.time() - vu > 60 * num('SUIVI', 2) or time.time() >= FIN: vu = time.time(); G.sauve(S); z = np.sum(B[-10:], 0); print(f"{(vu - t0) / 60:.1f} min · tour {tour} · jeu {chrono[0] / tour:.1f} s, apprentissage {chrono[1] / tour:.1f} s, {sum(map(len, LL)) / 1000:.0f} mille images · à l'entraînement {100 * z[1] / z[0]:.1f} % · hasard {np.round(np.array(G.sigmas()[q]).mean(), 2)} · " + suivi(), flush=True)
    G.sauve(S)
if __name__ == '__main__': main()
