// Écrit les poids du réseau de conduite chargés par la page : node poids-js.js poids.json   → js/conduite-poids.js
const fs = require('fs'), path = require('path'), W = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), dst = path.resolve(__dirname, '../../js/conduite-poids.js');
fs.writeFileSync(dst, '/* Poids du réseau de conduite (js/conduite-reseau.js). Fichier écrit par outils/conduite/poids-js.js : ne pas le modifier à la main. */\nwindow.PF.conduiteNet = ' + JSON.stringify({ meta: W.meta, tailles: W.tailles, theta: W.theta }) + ';\n');
console.log('écrit', dst, Math.round(fs.statSync(dst).size / 1024), 'ko');
