// Écrit les poids du geste appris « vers un point B » chargés par la page : node poids-geste-js.js poids.json   → js/geste-vers-poids.js
const fs = require('fs'), path = require('path'), W = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), dst = path.resolve(__dirname, '../../js/geste-vers-poids.js');
fs.writeFileSync(dst, '/* Poids du geste appris « amener le ballon vers un point B » (js/geste-vers.js). Fichier écrit par outils/reseau/poids-geste-js.js : ne pas le modifier à la main. */\nwindow.PF.gesteVersNet = ' + JSON.stringify({ meta: W.meta, L: W.L }) + ';\n');
console.log('écrit', dst, Math.round(fs.statSync(dst).size / 1024), 'ko');
