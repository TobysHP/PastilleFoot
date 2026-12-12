// Écrit js/policy-poids.js (les poids chargés par la page) à partir d'un fichier de poids : node poids-js.js poids.json
const fs = require('fs'), path = require('path'), W = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), J = { meta: W.meta, enc: W.enc, trunk: W.trunk, shot: W.shot, carry: W.carry };
const dst = path.resolve(__dirname, '../../js/policy-poids.js');
fs.writeFileSync(dst, '/* Poids du réseau du nouveau joueur (js/policy.js). Fichier écrit par outils/reseau/poids-js.js : ne pas le modifier à la main. */\nwindow.PF.policyNet = ' + JSON.stringify(J) + ';\n');
console.log('écrit', dst, Math.round(fs.statSync(dst).size / 1024), 'ko');
