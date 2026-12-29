# boussole-6 · manche 1

| Équipe | contre 8 défenses apprises : 2x1, 3x1, 3x2, 3x3 | contre les défenseurs écrits | la pire de chaque (3x2) | sortir du pressing, marquer (1 000 moments de match chacun, défense `match-5`) | match contre départ | contre elle-même, par minute |
|---|---|---|---|---|---|---|
| départ | 4.4, 7.0, 11.1, 1.6 % | 17.7, 27.8, 16.4, 10.8 % | 5 et 6 % | 29.5 et 11.7 % | 57-85-58 (49.8 %), 0.55 à 0.56 | 0.50 but, 11.6 passes, 10.1 pertes, mêlée 4 %, au calme 39 %, 29.3 frappes, 106.9 lancers, 14.3 dégagements, au ballon d'un coéquipier 1 %, partenaire libre 5.5 % |
| suit | 2.5, 6.2, 11.2, 1.4 % | 18.0, 24.2, 14.8, 11.8 % | 3 et 3 % | 35.0 et 14.5 % | 65-96-39 (56.5 %), 0.65 à 0.48 | 0.53 but, 12.0 passes, 10.0 pertes, mêlée 4 %, au calme 39 %, 27.2 frappes, 95.3 lancers, 12.8 dégagements, au ballon d'un coéquipier 2 %, partenaire libre 6.2 % |
| suit-vraie | 2.6, 4.8, 10.3, 1.0 % | 16.6, 22.5, 14.1, 9.7 % | 2 et 2 % | 33.5 et 14.3 % | 65-84-51 (53.5 %), 0.53 à 0.45 | 0.42 but, 12.0 passes, 10.1 pertes, mêlée 4 %, au calme 40 %, 31.9 frappes, 108.9 lancers, 12.3 dégagements, au ballon d'un coéquipier 2 %, partenaire libre 6.2 % |
| fixe | 2.6, 5.0, 7.1, 0.8 % | 14.1, 24.2, 10.5, 7.2 % | 2 et 2 % | 13.4 et 11.7 % | 42-103-55 (46.8 %), 0.30 à 0.40 | 0.18 but, 5.2 passes, 10.9 pertes, mêlée 1 %, au calme 39 %, 13.0 frappes, 40.8 lancers, 7.0 dégagements, au ballon d'un coéquipier 1 %, partenaire libre 9.5 % |

- suit contre suit-vraie : 111-186-103 (51.0 %), 0.54 à 0.46, lancers [40176, 41385]
- suit contre fixe : 142-194-64 (59.8 %), 0.56 à 0.26, lancers [44445, 16206]
- suit-vraie contre fixe : 127-210-63 (58.0 %), 0.46 à 0.22, lancers [54440, 15608]

```
suit :
26 min · tour 54 · jeu 6.6 s, apprentissage 20.3 s, 481 mille choix · part de 266 images avant le but, réussit 34 %, vrais moments 8.4 % ; note 18.3, correction 77.5 millièmes · but en partant k images avant celui du professeur (jamais vus) : 60 : 72 · 120 : 69 · 180 : 44 · 240 : 24 · 360 : 11 · 456 : 7 % | sortir 36.2 % (perdu 46), marquer 15.5 % (perdu 62) | contre départ 141-160-99 (55.2 %), 0.62 à 0.47 | contre elle-même, par minute : 0.55 but, 12.0 passes, 9.1 pertes, au calme 39 %
suit :
26 min · tour 52 · jeu 6.9 s, apprentissage 21.2 s, 475 mille choix · part de 266 images avant le but, réussit 35 %, vrais moments 8.3 % ; note 16.8, correction 62.0 millièmes · but en partant k images avant celui du professeur (jamais vus) : 60 : 74 · 120 : 70 · 180 : 44 · 240 : 25 · 360 : 7 · 456 : 10 % | sortir 32.4 % (perdu 51), marquer 13.7 % (perdu 67) | contre départ 132-165-103 (53.6 %), 0.53 à 0.47 | contre elle-même, par minute : 0.51 but, 12.2 passes, 9.4 pertes, au calme 38 %
suit-vraie :
26 min · tour 27 · jeu 10.3 s, apprentissage 43.1 s, 473 mille choix · part de 254 images avant le but, réussit 36 %, vrais moments 7.4 % ; note 16.0, correction 51.1 millièmes · but en partant k images avant celui du professeur (jamais vus) : 60 : 72 · 120 : 68 · 180 : 48 · 240 : 26 · 360 : 10 · 456 : 8 % | sortir 32.4 % (perdu 51), marquer 13.2 % (perdu 67) | contre départ 99-184-117 (47.8 %), 0.43 à 0.53 | contre elle-même, par minute : 0.45 but, 12.4 passes, 9.8 pertes, au calme 39 %
suit-vraie :
25 min · tour 32 · jeu 7.6 s, apprentissage 37.5 s, 466 mille choix · part de 260 images avant le but, réussit 36 %, vrais moments 8.0 % ; note 16.3, correction 51.5 millièmes · but en partant k images avant celui du professeur (jamais vus) : 60 : 73 · 120 : 70 · 180 : 45 · 240 : 24 · 360 : 6 · 456 : 6 % | sortir 33.0 % (perdu 49), marquer 13.0 % (perdu 68) | contre départ 102-180-118 (48.0 %), 0.45 à 0.49 | contre elle-même, par minute : 0.47 but, 12.1 passes, 9.6 pertes, au calme 40 %
fixe :
24 min · tour 48 · jeu 7.6 s, apprentissage 21.7 s, 453 mille choix · part de 266 images avant le but, réussit 34 %, vrais moments 4.1 % ; note 11.6, perdu par choix 20.6 millièmes · but en partant k images avant celui du professeur (jamais vus) : 60 : 72 · 120 : 71 · 180 : 44 · 240 : 21 · 360 : 3 · 456 : 2 % | sortir 9.0 % (perdu 65), marquer 11.3 % (perdu 58) | contre départ 66-243-91 (46.9 %), 0.27 à 0.35 | contre elle-même, par minute : 0.13 but, 3.2 passes, 9.9 pertes, au calme 34 %
fixe :
25 min · tour 47 · jeu 8.0 s, apprentissage 22.3 s, 447 mille choix · part de 260 images avant le but, réussit 35 %, vrais moments 4.6 % ; note 12.9, perdu par choix 20.0 millièmes · but en partant k images avant celui du professeur (jamais vus) : 60 : 76 · 120 : 71 · 180 : 43 · 240 : 23 · 360 : 4 · 456 : 2 % | sortir 13.7 % (perdu 60), marquer 11.7 % (perdu 62) | contre départ 77-209-114 (45.4 %), 0.31 à 0.43 | contre elle-même, par minute : 0.17 but, 4.4 passes, 11.3 pertes, au calme 39 %
```
