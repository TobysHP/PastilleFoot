// Écrit les poids du réseau de conduite chargés par la page : node poids-js.js poids.json [passe]   → js/conduite-poids.js (ou js/passe-poids.js)
const fs = require('fs'), path = require('path'), W = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), G = process.argv[3] === 'passe' ? 'passe' : ['tir', 'finition'].includes(process.argv[3]) ? process.argv[3] : 'conduite', dst = path.resolve(__dirname, '../../js/' + G + '-poids.js');
fs.writeFileSync(dst, '/* Poids du réseau de ' + G + ' (js/' + G + '-reseau.js). Fichier écrit par outils/conduite/poids-js.js : ne pas le modifier à la main. */\nwindow.PF.' + G + 'Net = ' + JSON.stringify({ meta: W.meta, tailles: W.tailles, theta: W.theta }) + ';\n');
console.log('écrit', dst, Math.round(fs.statSync(dst).size / 1024), 'ko');
