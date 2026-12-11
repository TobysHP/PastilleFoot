# Pastille Foot · Labo IA — pistes et décisions à garder en tête

## À faire plus tard (noté, pas encore lancé)

### Prescan (prise d'information avant de recevoir) — idée du concepteur, 10 déc. — IMPLÉMENTÉ (v1, 10 déc. après-midi)
v1 : chaque joueur sans ballon évalue toutes les 10 à 40 images (selon sa vision) ses options depuis son point de réception
probable ; le meilleur plan oriente son contrôle, reçoit un bonus à la première décision, et le passeur l'ajoute à la valeur
d'une passe (réglage look). Réglages : psOn, psEvery, psOrient, psBonus, look.

Un joueur sans ballon doit **en permanence** avoir un plan pour le moment où il le recevra :
il « prescanne » et sait déjà ce qu'il fera du ballon.
- Relais / passe en mouvement : il reçoit en sachant déjà qu'il repassera derrière, dans la porte suivante.
- Centre et frappe : il sait que son intention sera de tirer.
- Passer-suivre : contrôle orienté vers la zone suivante, puis passe.

Conséquences : le contrôle (orienté ou non) et le placement de réception découlent de ce plan,
au lieu d'être décidés au contact. À intégrer avec l'optimisation de la **prise de décision**.
(Aujourd'hui, les exercices imposent le plan via `planDir` ; en match, `planNext` donne une ébauche.)

### Coups d'avance (après le prescan) — idée du concepteur, 10 déc.
Le porteur ne choisit pas seulement la meilleure option pour lui maintenant : il connaît les intentions de ses
coéquipiers (prescan) et choisit l'option la meilleure dans 2 étapes. Exemple : la passe la plus sûre vers un
joueur qui n'aura ensuite aucune solution sûre n'a pas de sens. Les meilleurs joueurs liraient 2 ou 3 coups
d'avance (profondeur de lecture = attribut). Pour l'instant : un coup d'avance.
Implémentation naturelle : valeur d'une passe = P(réussite) × valeur de la meilleure option du receveur après réception.

### Décortiquer la passe — 10 déc.
Une passe = à qui + comment (au pied / dans l'espace, quel point, quelle vitesse). Le « comment » est central dès le début.
La décision doit estimer la réussite avec le même calcul de course que le juge, appliqué à ce que le joueur perçoit.

### Passe en une touche — 10 déc.
Quand le prescan prévoit une passe, le receveur contrôle d'abord (souvent en ramenant le ballon trop en arrière)
puis passe : perte de temps. À faire : remise / passe en une touche quand l'angle le permet (redirection ≤ ~105°),
sinon contrôle orienté VERS la ligne de passe (pas d'amorti vers l'arrière). Exercice dédié (triangle, une-deux).

### Jeu avec les bandes (murs rebondissants) — idée du concepteur, 10 déc.
Le ballon rebondit sur les bords du terrain (BOUNCE 0.5) : en faire un outil de jeu.
- Demi-tour contre le mur (utiliser le rebond pour se retourner).
- Conduite le long de la bande (le mur protège un côté).
- Passe à ricochet (une-deux avec le mur, contourner un adversaire par la bande).
Exercices dédiés à créer, puis à intégrer dans la décision.

### Réglages par geste
Un jeu de réglages par geste (passe courte, profondeur, longue, centre, frappe, reprise, contrôle simple,
contrôle orienté, conduite) au-dessus d'un socle commun ; la décision choisit le geste, le geste a sa propre
exécution. Chaque geste s'entraîne sur plusieurs exercices. Évite qu'optimiser un exercice en casse un autre.

### Optimisation de la prise de décision
Choisir le bon geste au bon moment, séparément de l'exécution. Le toro (3 contre 1) en relève.

### Autres pistes
- Contrôle orienté : le joueur arrive du mauvais côté du ballon (doit contourner la trajectoire ou laisser filer).
- Lecture du but (où tirer selon le gardien) : appliquée au contrôle puis tir ; à retenter en reprise et face-à-face.
- Passe en profondeur : le coureur s'écarte encore ~36 px de sa ligne ; réoptimiser avec le nouveau juge.
- Conduite : pondérer vitesse / plots touchés selon le style voulu (plus agressif accepté le 10 déc.).
- Matchs : sans gardien, personne ne protège le but vide ; taille du terrain selon le format.
- Une-deux contre le mur : exercice à revoir (le joueur touche les plots en suivant le ballon).

## Décisions prises
- Niveau 100 = référence parfaite ; joueur à 100 par défaut dans les exercices.
- Conduite par anticipation uniquement.
- Conduite optimisée (10 déc.) appliquée sur choix visuel malgré 1,8 % < 2 %.
- Passe en profondeur : juge corrigé (écart à la ligne, temps depuis l'appel) ; anciens réglages conservés.
- Défenseur des exercices (protection, toro) : contourne le corps du porteur et tacle (10 déc.).
