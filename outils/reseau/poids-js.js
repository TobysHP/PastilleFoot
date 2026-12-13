// Écrit les poids chargés par la page à partir d'un fichier de poids : node poids-js.js poids.json [n]
// Sans n : js/policy-poids.js (réseau par défaut). Avec n : js/policy-poids-<n>.js, le réseau de l'exercice de l'étape n.
const fs = require('fs'), path = require('path'), W = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), J = { meta: W.meta, enc: W.enc, trunk: W.trunk, shot: W.shot, carry: W.carry };
const id = process.argv[3], dst = path.resolve(__dirname, '../../js/policy-poids' + (id ? '-' + id : '') + '.js');
fs.writeFileSync(dst, '/* Poids du réseau du nouveau joueur (js/policy.js). Fichier écrit par outils/reseau/poids-js.js : ne pas le modifier à la main. */\n' + (id ? '(window.PF.policyNets = window.PF.policyNets || {})[' + (+id) + ']' : 'window.PF.policyNet') + ' = ' + JSON.stringify(J) + ';\n');
console.log('écrit', dst, Math.round(fs.statSync(dst).size / 1024), 'ko');
