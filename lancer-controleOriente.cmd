@echo off
rem Optimise l exercice controleOriente (tous les coeurs, arret automatique). Rapport : outils\optim-controleOriente.log
cd /d "%~dp0"
title Pastille Foot - optimisation controleOriente
echo Optimisation de controleOriente en cours (max 40 min). Ne pas fermer cette fenetre.
node outils\optimise-un.js controleOriente 40 > outils\optim-controleOriente.log 2>&1
echo Termine. Voir outils\optim-controleOriente.log
pause
