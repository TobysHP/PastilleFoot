@echo off
rem Optimise ensemble les deux exercices de decision (Lignes de passe + Au pied ou dans l espace). Rapport : outils\optim-decision.log
cd /d "%~dp0"
title Pastille Foot - optimisation decision (2 exercices)
echo Optimisation conjointe Lignes de passe + Au pied ou dans l espace (max 30 min). Ne pas fermer cette fenetre.
node outils\optimise-un.js decision 30
echo Termine. Voir outils\optim-decision.log
pause
