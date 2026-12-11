@echo off
rem Optimise l exercice profondeur (tous les coeurs, arret automatique). Rapport : outils\optim-profondeur.log
cd /d "%~dp0"
title Pastille Foot - optimisation profondeur
echo Optimisation de profondeur en cours (max 40 min). Ne pas fermer cette fenetre.
node outils\optimise-un.js profondeur 40 > outils\optim-profondeur.log 2>&1
echo Termine. Voir outils\optim-profondeur.log
pause
