@echo off
rem Optimise la conduite face a des adversaires mobiles (evitement). Rapport : outils\optim-conduiteAdversaires.log
cd /d "%~dp0"
title Pastille Foot - optimisation conduite face aux adversaires
echo Optimisation de la conduite face aux adversaires (max 40 min). Ne pas fermer cette fenetre.
node outils\optimise-un.js conduiteAdversaires 40
echo Termine. Voir outils\optim-conduiteAdversaires.log
pause
