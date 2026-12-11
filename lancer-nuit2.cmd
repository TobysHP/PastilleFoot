@echo off
rem Session de nuit n2 : conduite face aux adversaires, passes en une touche, decision, validation en match. Journal : outils\nuit2.log
cd /d "%~dp0"
title Pastille Foot - session de nuit 2
echo Session de nuit en cours (environ 6 h). Ne pas fermer cette fenetre.
node outils\nuit2.js
echo.
echo Termine. Resume : outils\nuit2.log
pause
