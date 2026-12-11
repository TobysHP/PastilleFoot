@echo off
rem Serie Decision : attend la fin de Lignes de passe, puis optimise Au pied ou dans l espace. Journal : outils\serie-decision.log
cd /d "%~dp0"
title Pastille Foot - serie Decision
node outils\serie-decision.js
echo.
echo Termine. Resume : outils\serie-decision.log
pause
