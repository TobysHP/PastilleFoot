# boussole-6 · manche 3

| Équipe | contre 8 défenses apprises : 2x1, 3x1, 3x2, 3x3 | contre les défenseurs écrits | la pire de chaque (3x2) | sortir du pressing, marquer (1 000 moments de match chacun, défense `match-5`) | match contre départ | contre elle-même, par minute |
|---|---|---|---|---|---|---|
| départ | 4.4, 7.0, 11.1, 1.6 % | 17.7, 27.8, 16.4, 10.8 % | 5 et 6 % | 29.5 et 11.7 % | 57-85-58 (49.8 %), 0.55 à 0.56 | 0.50 but, 11.6 passes, 10.1 pertes, mêlée 4 %, au calme 39 %, 29.3 frappes, 106.9 lancers, 14.3 dégagements, au ballon d'un coéquipier 1 %, partenaire libre 5.5 % |
| suit | 3.2, 4.3, 10.8, 1.8 % | 17.7, 24.6, 14.8, 11.5 % | 1 et 2 % | 38.9 et 17.4 % | 78-90-32 (61.5 %), 0.80 à 0.38 | 0.74 but, 13.0 passes, 8.9 pertes, mêlée 4 %, au calme 42 %, 23.3 frappes, 72.8 lancers, 12.5 dégagements, au ballon d'un coéquipier 2 %, partenaire libre 6.4 % |
| suit-vraie | 1.9, 3.0, 11.3, 0.9 % | 17.1, 24.2, 15.1, 10.8 % | 3 et 1 % | 31.0 et 13.6 % | 69-87-44 (56.2 %), 0.55 à 0.39 | 0.40 but, 11.3 passes, 9.0 pertes, mêlée 3 %, au calme 44 %, 25.1 frappes, 73.9 lancers, 10.0 dégagements, au ballon d'un coéquipier 2 %, partenaire libre 6.8 % |
| fixe | 1.7, 3.1, 3.7, 0.5 % | 10.1, 15.8, 8.2, 6.1 % | 1 et 3 % | 7.8 et 11.8 % | 27-126-47 (45.0 %), 0.19 à 0.34 | 0.07 but, 0.9 passes, 9.3 pertes, mêlée 0 %, au calme 31 %, 2.9 frappes, 14.2 lancers, 2.2 dégagements, au ballon d'un coéquipier 0 %, partenaire libre 13.9 % |

- suit contre suit-vraie : 139-176-85 (56.8 %), 0.68 à 0.48, lancers [30303, 29849]
- suit contre fixe : 165-201-34 (66.4 %), 0.56 à 0.15, lancers [31118, 8299]
- suit-vraie contre fixe : 103-271-26 (59.6 %), 0.31 à 0.10, lancers [28935, 8187]

```
suit :
24 min · tour 24 · jeu 11.1 s, apprentissage 46.7 s, 492 mille choix · part de 274 images avant le but, réussit 35 %, vrais moments 8.7 % ; note 17.1, correction 71.1 millièmes · but en partant k images avant celui du professeur (jamais vus) : 60 : 74 · 120 : 71 · 180 : 46 · 240 : 26 · 360 : 12 · 456 : 8 % | sortir 38.8 % (perdu 44), marquer 14.1 % (perdu 66) | contre départ 101-164-135 (45.8 %), 0.53 à 0.65 | contre elle-même, par minute : 0.60 but, 13.1 passes, 8.6 pertes, au calme 42 %
suit :
25 min · tour 24 · jeu 10.9 s, apprentissage 48.0 s, 471 mille choix · part de 268 images avant le but, réussit 36 %, vrais moments 8.8 % ; note 19.0, correction 75.3 millièmes · but en partant k images avant celui du professeur (jamais vus) : 60 : 76 · 120 : 73 · 180 : 48 · 240 : 28 · 360 : 11 · 456 : 7 % | sortir 35.3 % (perdu 47), marquer 14.6 % (perdu 67) | contre départ 116-152-132 (48.0 %), 0.60 à 0.62 | contre elle-même, par minute : 0.54 but, 12.2 passes, 8.3 pertes, au calme 40 %
suit-vraie :
25 min · tour 30 · jeu 7.7 s, apprentissage 39.6 s, 480 mille choix · part de 256 images avant le but, réussit 34 %, vrais moments 6.6 % ; note 14.1, correction 59.9 millièmes · but en partant k images avant celui du professeur (jamais vus) : 60 : 71 · 120 : 71 · 180 : 46 · 240 : 26 · 360 : 7 · 456 : 5 % | sortir 26.5 % (perdu 52), marquer 13.8 % (perdu 72) | contre départ 72-233-95 (47.1 %), 0.26 à 0.32 | contre elle-même, par minute : 0.27 but, 11.0 passes, 9.3 pertes, au calme 43 %
suit-vraie :
25 min · tour 57 · jeu 6.0 s, apprentissage 19.0 s, 463 mille choix · part de 256 images avant le but, réussit 34 %, vrais moments 6.4 % ; note 17.1, correction 73.2 millièmes · but en partant k images avant celui du professeur (jamais vus) : 60 : 73 · 120 : 66 · 180 : 48 · 240 : 21 · 360 : 7 · 456 : 5 % | sortir 27.0 % (perdu 53), marquer 11.2 % (perdu 71) | contre départ 93-219-88 (50.6 %), 0.34 à 0.33 | contre elle-même, par minute : 0.35 but, 10.3 passes, 8.3 pertes, au calme 44 %
fixe :
25 min · tour 29 · jeu 7.8 s, apprentissage 42.4 s, 464 mille choix · part de 260 images avant le but, réussit 38 %, vrais moments 3.2 % ; note 13.4, perdu par choix 18.0 millièmes · but en partant k images avant celui du professeur (jamais vus) : 60 : 74 · 120 : 67 · 180 : 47 · 240 : 21 · 360 : 2 · 456 : 4 % | sortir 5.1 % (perdu 66), marquer 11.0 % (perdu 54) | contre départ 22-343-35 (48.4 %), 0.07 à 0.10 | contre elle-même, par minute : 0.08 but, 1.5 passes, 10.5 pertes, au calme 36 %
fixe :
25 min · tour 26 · jeu 9.6 s, apprentissage 45.3 s, 461 mille choix · part de 260 images avant le but, réussit 37 %, vrais moments 2.5 % ; note 12.7, perdu par choix 15.1 millièmes · but en partant k images avant celui du professeur (jamais vus) : 60 : 75 · 120 : 71 · 180 : 46 · 240 : 24 · 360 : 1 · 456 : 3 % | sortir 6.5 % (perdu 65), marquer 10.8 % (perdu 55) | contre départ 12-342-46 (45.8 %), 0.03 à 0.12 | contre elle-même, par minute : 0.08 but, 1.0 passes, 9.0 pertes, au calme 30 %
```
