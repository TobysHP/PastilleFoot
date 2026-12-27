"""Le lancer dans une direction (27 décembre 2026) : frapper fort, vite et droit dans l'une des seize directions, avec ou sans adversaire collé. Sert au choix « lancer dans l'espace ». Appris dans de vraies situations de match (match_vises dans jeu.c), PPO à l'échelle de l'image ; jeu en C, verdict avec le code du labo.
  python3 lancer_c.py attaque.json defense.json sortie.json [départ.json]      départ : un fichier { lancer: { tailles, theta } } ; sinon la passe sous pression du labo
MINUTES ; MATCHS (par tour) ; TOUSLES ; LRG, KLG, GAMG, EPOQUES, LOT, SIGMAG ; PAS ; GRAINE, SUIVI."""
import sys, os, json, time, numpy as np, torch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from jeu_c import Jeu, lit; from gestes_c import Gestes
E = os.environ; num = lambda k, d: float(E.get(k) or d); C = int(num('COEURS', os.cpu_count())); torch.set_num_threads(C); GR = int(num('GRAINE', 1)); torch.manual_seed(GR)
def phrase(b): n, k = max(1, b[0]), max(1, b[1]); return f"{n:.0f} essais : note {b[2] / n:.3f}, frappés {100 * k / n:.0f} %, écart moyen {b[3] / k:.0f}°, sous 15° {100 * b[6] / n:.0f} % des essais, en {b[4] / k:.0f} images, perdus avant {100 * b[5] / n:.0f} %, bloqués {100 * b[7] / n:.0f} %"
def main():
    J = Jeu(coeurs=C); J.pas = int(num('PAS', 8)); fa, fd, S = sys.argv[1:4]; T = (J.equipe(lit(fa)), J.defense(lit(fd))); W = lit(sys.argv[4])['lancer'] if len(sys.argv) > 4 else J.gestes['lancer'] if 'lancer' in J.gestes else J.gestes['pression']; J.geste(4, W['tailles'], W['theta'])
    G = Gestes(J, num('LRG', 5e-4), num('KLG', 0.02), num('GAMG', 0.985), epoques=int(num('EPOQUES', 3)), lot=int(num('LOT', 4096)), chauffe=int(num('CHAUFFE', 4)), sigma=num('SIGMAG', -0.8)); r = J.reglages_match(3, 3600, avance=True); NM = int(num('MATCHS', 24)); g = (500 + GR) * 1000000000; t0 = vu = time.time(); FIN = t0 + 60 * num('MINUTES', 10); tour = 0; B = []; best = -1.
    suivi = lambda: J.vises(T, T, r, 9796000, 80, tous_les=40.)[0]; b = suivi(); print('départ · ' + phrase(b), flush=True)
    while time.time() < FIN:
        b, L = J.vises(T, T, r, g, NM, sig=G.sigmas(), tous_les=num('TOUSLES', 20)); g += NM; B.append(b); L = L[L[:, 0] == 4]; tour += 1; G.apprend(L)
        if time.time() - vu > 60 * num('SUIVI', 1.5) or time.time() >= FIN:
            vu = time.time(); b = suivi(); z = np.sum(B[-10:], 0); print(f"{(vu - t0) / 60:.1f} min · tour {tour} · {len(L) / 1000:.0f} mille images · à l'entraînement {z[2] / z[0]:.3f} · hasard {np.mean(G.sigmas()[4]):.2f} · " + phrase(b), flush=True)
            if b[2] / b[0] > best: best = b[2] / b[0]; p = G.P[4]; json.dump({'lancer': {'tailles': p.tailles, 'theta': [round(float(x), 6) for x in p.theta()]}, 'meta': {'note': round(best, 4)}}, open(S, 'w'))
if __name__ == '__main__': main()
