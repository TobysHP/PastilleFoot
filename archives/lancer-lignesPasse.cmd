@echo off
rem Optimise la decision « Lignes de passe » (tous les coeurs, arret automatique). Rapport : outils\optim-lignesPasse.log
cd /d "%~dp0"
title Pastille Foot - optimisation lignesPasse
echo Optimisation de la decision Lignes de passe en cours (max 20 min). Ne pas fermer cette fenetre.
node outils\optimise-un.js lignesPasse 20
echo Termine. Voir outils\optim-lignesPasse.log
pause
