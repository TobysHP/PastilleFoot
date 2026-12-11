@echo off
rem Enchaine les trois optimisations : passer-suivre, profondeur, controle oriente
cd /d "%~dp0"
title Pastille Foot - optimisations passing
for %%e in (passeSuit profondeur controleOriente) do (
  echo Optimisation de %%e ...
  node outils\optimise-un.js %%e 40 > outils\optim-%%e.log 2>&1
)
echo Termine.
pause
