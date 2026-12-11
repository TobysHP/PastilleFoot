@echo off
rem Session du soir (environ 2 h 45) : se rendre disponible + 2 contre 1, passes en une touche, validation en match. Journal : outils\soir.log
cd /d "%~dp0"
title Pastille Foot - session du soir
echo Session du soir en cours (environ 2 h 45). Ne pas fermer cette fenetre.
node outils\soir.js
echo.
echo Termine. Resume : outils\soir.log
pause
