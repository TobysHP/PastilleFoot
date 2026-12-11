@echo off
rem Optimise l exercice passeSuit (tous les coeurs, arret automatique). Rapport : outils\optim-passeSuit.log
cd /d "%~dp0"
title Pastille Foot - optimisation passeSuit
echo Optimisation de passeSuit en cours (max 40 min). Ne pas fermer cette fenetre.
node outils\optimise-un.js passeSuit 40 > outils\optim-passeSuit.log 2>&1
echo Termine. Voir outils\optim-passeSuit.log
pause
