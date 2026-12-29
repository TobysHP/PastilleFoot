"""Toutes les versions entre elles (29 décembre 2026) : battre la version d'avant ne prouve pas un progrès, une équipe peut désapprendre à battre les anciennes. Copie en C.
  python3 tournoi.py nombre match-4 match-10 match-11 calcul-attaque:calcul-defense …      (« match-N » : outils/decision/poids ; sinon attaque:defense, sous calcul/resultats ou chemin entier, sans « -attaque.json »)"""
import sys, os, itertools, numpy as np; ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, ICI); from jeu_c import *
J=Jeu(); J.pas=8; W = ICI + '/poids/'; C = ICI + '/../../calcul/resultats/'; N=int(sys.argv[1]); r=J.reglages_match(3,7200,avance=True)
def eq(z):
    if ':' in z: a,d=z.split(':'); f=lambda x:x if x[0]=='/' else (W if x.startswith('match-') else C)+x; return J.equipe(lit(f(a)+'-attaque.json')),J.defense(lit(f(d)+'-defense.json'))
    return J.equipe(lit(W+z+'-attaque.json')),J.defense(lit(W+z+'-defense.json'))
T=sys.argv[2:]; E={t:eq(t) for t in T}; S={t:{} for t in T}; B={}
for a,b in itertools.combinations(T,2):
    x,_=J.match(E[a],E[b],r,8400000,N); v=x['victoires']; s=100*(v[0]+x['nuls']/2)/N; S[a][b]=s; S[b][a]=100-s; B[a,b]=[y/N for y in x['buts']]; print(f"{a} – {b} : {s:.1f} % ({v[0]}-{x['nuls']}-{v[1]}), buts {B[a,b][0]:.2f} à {B[a,b][1]:.2f}",flush=True)
w=max(map(len,T)); print(' '*w,' '.join(f'{t[-10:]:>10s}' for t in T),'   moyenne')
for a in T: print(f'{a:>{w}s}',' '.join(f"{S[a].get(b,50):10.1f}" for b in T),f"{np.mean([S[a][b] for b in T if b!=a]):10.1f}")
