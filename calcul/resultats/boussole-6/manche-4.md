# boussole-6 · manche 4

| Équipe | contre 8 défenses apprises : 2x1, 3x1, 3x2, 3x3 | contre les défenseurs écrits | la pire de chaque (3x2) | sortir du pressing, marquer (1 000 moments de match chacun, défense `match-5`) | match contre départ | contre elle-même, par minute |
|---|---|---|---|---|---|---|
| départ | 4.4, 7.0, 11.1, 1.6 % | 17.7, 27.8, 16.4, 10.8 % | 5 et 6 % | 29.5 et 11.7 % | 57-85-58 (49.8 %), 0.55 à 0.56 | 0.50 but, 11.6 passes, 10.1 pertes, mêlée 4 %, au calme 39 %, 29.3 frappes, 106.9 lancers, 14.3 dégagements, au ballon d'un coéquipier 1 %, partenaire libre 5.5 % |
| suit | 2.8, 4.0, 12.7, 2.0 % | 16.3, 23.6, 14.8, 10.6 % | 3 et 4 % | 40.0 et 20.0 % | 101-64-35 (66.5 %), 0.94 à 0.43 | 0.84 but, 13.3 passes, 8.3 pertes, mêlée 4 %, au calme 43 %, 22.9 frappes, 79.3 lancers, 11.6 dégagements, au ballon d'un coéquipier 1 %, partenaire libre 7.3 % |
| suit-vraie | 2.5, 3.0, 10.2, 1.5 % | 16.7, 23.4, 13.5, 9.8 % | 1 et 2 % | 29.6 et 14.6 % | 64-91-45 (54.8 %), 0.60 à 0.45 | 0.48 but, 11.5 passes, 8.8 pertes, mêlée 3 %, au calme 44 %, 26.5 frappes, 85.5 lancers, 9.8 dégagements, au ballon d'un coéquipier 2 %, partenaire libre 7.3 % |
| fixe | 1.5, 3.3, 3.4, 1.0 % | 10.0, 16.0, 7.3, 5.6 % | 1 et 3 % | 5.8 et 10.8 % | 19-128-53 (41.5 %), 0.17 à 0.37 | 0.08 but, 0.6 passes, 9.8 pertes, mêlée 0 %, au calme 33 %, 2.4 frappes, 12.3 lancers, 1.7 dégagements, au ballon d'un coéquipier 0 %, partenaire libre 14.3 % |

- suit contre suit-vraie : 152-154-94 (57.2 %), 0.79 à 0.51, lancers [32454, 33454]
- suit contre fixe : 186-199-15 (71.4 %), 0.73 à 0.11, lancers [36796, 5446]
- suit-vraie contre fixe : 119-262-19 (62.5 %), 0.37 à 0.06, lancers [28796, 4836]

```
suit :
25 min · tour 29 · jeu 8.2 s, apprentissage 42.3 s, 494 mille choix · part de 270 images avant le but, réussit 36 %, vrais moments 9.2 % ; note 19.8, correction 97.0 millièmes · but en partant k images avant celui du professeur (jamais vus) : 60 : 75 · 120 : 70 · 180 : 46 · 240 : 26 · 360 : 12 · 456 : 9 % | sortir 41.3 % (perdu 44), marquer 16.5 % (perdu 64) | contre départ 130-136-134 (49.5 %), 0.71 à 0.73 | contre elle-même, par minute : 0.61 but, 13.3 passes, 8.2 pertes, au calme 43 %
suit :
25 min · tour 28 · jeu 8.4 s, apprentissage 42.2 s, 504 mille choix · part de 276 images avant le but, réussit 35 %, vrais moments 8.6 % ; note 18.4, correction 102.9 millièmes · but en partant k images avant celui du professeur (jamais vus) : 60 : 76 · 120 : 68 · 180 : 47 · 240 : 24 · 360 : 12 · 456 : 11 % | sortir 38.0 % (perdu 44), marquer 17.4 % (perdu 60) | contre départ 152-129-119 (54.1 %), 0.78 à 0.71 | contre elle-même, par minute : 0.68 but, 12.2 passes, 7.9 pertes, au calme 43 %
suit-vraie :
26 min · tour 41 · jeu 5.3 s, apprentissage 30.5 s, 485 mille choix · part de 256 images avant le but, réussit 35 %, vrais moments 5.7 % ; note 15.7, correction 73.1 millièmes · but en partant k images avant celui du professeur (jamais vus) : 60 : 73 · 120 : 68 · 180 : 46 · 240 : 24 · 360 : 9 · 456 : 7 % | sortir 28.6 % (perdu 54), marquer 14.0 % (perdu 71) | contre départ 79-219-102 (47.1 %), 0.34 à 0.40 | contre elle-même, par minute : 0.34 but, 11.6 passes, 8.9 pertes, au calme 44 %
suit-vraie :
25 min · tour 39 · jeu 5.5 s, apprentissage 31.5 s, 481 mille choix · part de 256 images avant le but, réussit 36 %, vrais moments 5.1 % ; note 15.9, correction 74.2 millièmes · but en partant k images avant celui du professeur (jamais vus) : 60 : 73 · 120 : 64 · 180 : 47 · 240 : 25 · 360 : 8 · 456 : 5 % | sortir 29.9 % (perdu 51), marquer 14.1 % (perdu 71) | contre départ 94-201-105 (48.6 %), 0.39 à 0.43 | contre elle-même, par minute : 0.42 but, 10.9 passes, 9.2 pertes, au calme 44 %
fixe :
25 min · tour 32 · jeu 6.9 s, apprentissage 37.8 s, 445 mille choix · part de 260 images avant le but, réussit 36 %, vrais moments 3.2 % ; note 13.2, perdu par choix 12.6 millièmes · but en partant k images avant celui du professeur (jamais vus) : 60 : 72 · 120 : 64 · 180 : 45 · 240 : 19 · 360 : 2 · 456 : 2 % | sortir 4.6 % (perdu 67), marquer 10.6 % (perdu 53) | contre départ 21-352-27 (49.2 %), 0.06 à 0.07 | contre elle-même, par minute : 0.06 but, 0.5 passes, 9.9 pertes, au calme 31 %
fixe :
25 min · tour 32 · jeu 6.9 s, apprentissage 38.2 s, 467 mille choix · part de 260 images avant le but, réussit 36 %, vrais moments 2.8 % ; note 13.2, perdu par choix 11.9 millièmes · but en partant k images avant celui du professeur (jamais vus) : 60 : 73 · 120 : 69 · 180 : 42 · 240 : 21 · 360 : 3 · 456 : 2 % | sortir 3.1 % (perdu 65), marquer 10.6 % (perdu 55) | contre départ 13-361-26 (48.4 %), 0.04 à 0.07 | contre elle-même, par minute : 0.06 but, 0.6 passes, 9.3 pertes, au calme 33 %
```
