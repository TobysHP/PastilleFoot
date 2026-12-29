# boussole-6 · manche 2

| Équipe | contre 8 défenses apprises : 2x1, 3x1, 3x2, 3x3 | contre les défenseurs écrits | la pire de chaque (3x2) | sortir du pressing, marquer (1 000 moments de match chacun, défense `match-5`) | match contre départ | contre elle-même, par minute |
|---|---|---|---|---|---|---|
| départ | 4.4, 7.0, 11.1, 1.6 % | 17.7, 27.8, 16.4, 10.8 % | 5 et 6 % | 29.5 et 11.7 % | 57-85-58 (49.8 %), 0.55 à 0.56 | 0.50 but, 11.6 passes, 10.1 pertes, mêlée 4 %, au calme 39 %, 29.3 frappes, 106.9 lancers, 14.3 dégagements, au ballon d'un coéquipier 1 %, partenaire libre 5.5 % |
| suit | 3.3, 5.3, 12.3, 1.3 % | 18.0, 25.0, 15.6, 11.2 % | 2 et 3 % | 39.3 et 16.7 % | 70-89-41 (57.2 %), 0.65 à 0.43 | 0.66 but, 12.7 passes, 9.4 pertes, mêlée 4 %, au calme 40 %, 25.2 frappes, 82.8 lancers, 13.6 dégagements, au ballon d'un coéquipier 2 %, partenaire libre 6.2 % |
| suit-vraie | 2.9, 3.6, 12.3, 1.5 % | 17.7, 23.0, 14.0, 8.9 % | 2 et 3 % | 33.9 et 14.1 % | 54-97-49 (51.2 %), 0.50 à 0.43 | 0.37 but, 11.4 passes, 9.6 pertes, mêlée 3 %, au calme 41 %, 28.0 frappes, 82.1 lancers, 10.8 dégagements, au ballon d'un coéquipier 2 %, partenaire libre 6.3 % |
| fixe | 1.8, 4.8, 4.9, 1.0 % | 16.2, 18.8, 10.5, 5.6 % | 2 et 3 % | 10.8 et 11.3 % | 31-116-53 (44.5 %), 0.25 à 0.38 | 0.10 but, 2.3 passes, 9.9 pertes, mêlée 1 %, au calme 35 %, 7.8 frappes, 22.2 lancers, 3.6 dégagements, au ballon d'un coéquipier 0 %, partenaire libre 14.5 % |

- suit contre suit-vraie : 144-174-82 (57.8 %), 0.63 à 0.40, lancers [30816, 33024]
- suit contre fixe : 174-190-36 (67.2 %), 0.58 à 0.15, lancers [35047, 8945]
- suit-vraie contre fixe : 106-270-24 (60.2 %), 0.32 à 0.08, lancers [32294, 9502]

```
suit :
25 min · tour 24 · jeu 11.0 s, apprentissage 47.5 s, 478 mille choix · part de 270 images avant le but, réussit 34 %, vrais moments 8.6 % ; note 18.0, correction 70.1 millièmes · but en partant k images avant celui du professeur (jamais vus) : 60 : 75 · 120 : 70 · 180 : 46 · 240 : 27 · 360 : 8 · 456 : 6 % | sortir 37.2 % (perdu 48), marquer 13.4 % (perdu 67) | contre départ 111-162-127 (48.0 %), 0.52 à 0.60 | contre elle-même, par minute : 0.53 but, 12.1 passes, 9.2 pertes, au calme 41 %
suit :
25 min · tour 24 · jeu 10.9 s, apprentissage 47.4 s, 477 mille choix · part de 270 images avant le but, réussit 33 %, vrais moments 8.6 % ; note 16.3, correction 50.2 millièmes · but en partant k images avant celui du professeur (jamais vus) : 60 : 74 · 120 : 69 · 180 : 46 · 240 : 24 · 360 : 10 · 456 : 6 % | sortir 33.0 % (perdu 50), marquer 15.6 % (perdu 66) | contre départ 102-171-127 (46.9 %), 0.53 à 0.63 | contre elle-même, par minute : 0.68 but, 11.9 passes, 10.0 pertes, au calme 39 %
suit-vraie :
25 min · tour 52 · jeu 6.5 s, apprentissage 21.2 s, 425 mille choix · part de 248 images avant le but, réussit 37 %, vrais moments 5.2 % ; note 14.6, correction 47.9 millièmes · but en partant k images avant celui du professeur (jamais vus) : 60 : 71 · 120 : 68 · 180 : 45 · 240 : 26 · 360 : 7 · 456 : 6 % | sortir 29.2 % (perdu 53), marquer 11.6 % (perdu 71) | contre départ 94-198-108 (48.2 %), 0.45 à 0.49 | contre elle-même, par minute : 0.42 but, 11.1 passes, 9.6 pertes, au calme 42 %
suit-vraie :
25 min · tour 24 · jeu 10.7 s, apprentissage 48.1 s, 406 mille choix · part de 260 images avant le but, réussit 34 %, vrais moments 6.7 % ; note 15.8, correction 63.0 millièmes · but en partant k images avant celui du professeur (jamais vus) : 60 : 72 · 120 : 67 · 180 : 43 · 240 : 26 · 360 : 9 · 456 : 7 % | sortir 29.9 % (perdu 49), marquer 12.9 % (perdu 66) | contre départ 78-206-116 (45.2 %), 0.30 à 0.42 | contre elle-même, par minute : 0.29 but, 10.6 passes, 10.0 pertes, au calme 42 %
fixe :
25 min · tour 46 · jeu 7.5 s, apprentissage 23.6 s, 450 mille choix · part de 257 images avant le but, réussit 36 %, vrais moments 3.1 % ; note 13.0, perdu par choix 13.1 millièmes · but en partant k images avant celui du professeur (jamais vus) : 60 : 74 · 120 : 70 · 180 : 44 · 240 : 18 · 360 : 3 · 456 : 3 % | sortir 5.3 % (perdu 64), marquer 10.2 % (perdu 59) | contre départ 15-327-58 (44.6 %), 0.04 à 0.15 | contre elle-même, par minute : 0.07 but, 2.1 passes, 10.6 pertes, au calme 33 %
fixe :
24 min · tour 27 · jeu 9.3 s, apprentissage 42.5 s, 419 mille choix · part de 257 images avant le but, réussit 36 %, vrais moments 4.1 % ; note 14.2, perdu par choix 17.6 millièmes · but en partant k images avant celui du professeur (jamais vus) : 60 : 75 · 120 : 68 · 180 : 46 · 240 : 22 · 360 : 3 · 456 : 3 % | sortir 6.9 % (perdu 64), marquer 12.3 % (perdu 54) | contre départ 23-329-48 (46.9 %), 0.07 à 0.14 | contre elle-même, par minute : 0.08 but, 2.4 passes, 10.1 pertes, au calme 37 %
```
