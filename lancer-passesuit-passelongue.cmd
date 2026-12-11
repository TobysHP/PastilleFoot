@echo off
rem Optimise passer-suivre puis passe longue (tous les coeurs, arret automatique, application seulement si progres)
cd /d "%~dp0"
title Pastille Foot - optimisation passer-suivre et passe longue
echo Optimisation de passeSuit ...
node outils\optimise-un.js passeSuit 40 > outils\optim-passeSuit.log 2>&1
echo Optimisation de passeLongue ...
node outils\optimise-un.js passeLongue 40 > outils\optim-passeLongue.log 2>&1
echo Termine.
pause
