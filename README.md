# Pastille Foot · Labo IA

Un jeu de foot en disques, vu de dessus, où seuls des agents jouent. Ce dépôt contient le laboratoire qui sert à
mettre au point leur intelligence : les exercices (gestes techniques et situations de jeu), les matchs, les aides à la
décision affichées à l'écran et les outils d'optimisation.

- `index.html` + `js/` : le labo. Il s'ouvre directement dans un navigateur, sans installation.
- `outils/` : scripts Node (aucune dépendance) — optimiseur, duels entre versions, mesures.
- `calcul/` : les calculs lancés sur les machines de GitHub.

## Lancer un calcul

1. Décrire le calcul dans `calcul/demande.json` : exercice à optimiser, garde-fous, réglages ouverts, nombre de
   recherches en parallèle, durée.
2. Envoyer le fichier : le calcul démarre tout seul (onglet **Actions**), une recherche par machine.
3. À la fin, le bilan est écrit dans `calcul/resultats/<nom>/bilan.md`. Il compare toutes les recherches sur des
   parcours jamais vus, vérifie les garde-fous, les autres exercices et un duel de match, et propose des réglages.
   Rien n'est appliqué automatiquement.

En local : `node outils/ci.js job 0` lance une recherche, `node outils/ci.js bilan` fait le bilan.
