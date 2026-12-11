// Série « Décision » : attend la fin de l'optimisation Lignes de passe (en cours), puis optimise Au pied ou dans l'espace.
// Usage : node outils/serie-decision.js   (lancé par lancer-serie-decision.cmd)
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const LOG = path.join(__dirname, 'serie-decision.log'), first = path.join(__dirname, 'optim-lignesPasse.log');
const say = (t) => { const l = `[${new Date().toLocaleTimeString('fr-BE')}] ${t}`; console.log(l); fs.appendFileSync(LOG, l + '\n'); };
const fini = () => fs.existsSync(first) && /APPLIQUÉ/.test(fs.readFileSync(first, 'utf8').replace(/\0/g, ''));
(async () => {
  say('Série Décision : lignesPasse (en cours) → auPiedEspace');
  while (!fini()) await new Promise((r) => setTimeout(r, 20000));
  const v = fs.readFileSync(first, 'utf8').replace(/\0/g, '').match(/(NON APPLIQUÉ[^\n]*|APPLIQUÉ dans[^\n]*)/);
  say('■ lignesPasse terminé — ' + (v ? v[1] : '?'));
  await new Promise((r) => setTimeout(r, 8000));              // laisse le temps à l'écriture de js/ai.js
  say('▶ auPiedEspace (max 30 min)');
  spawnSync(process.execPath, [path.join(__dirname, 'optimise-un.js'), 'auPiedEspace', '30'], { stdio: 'inherit' });
  const w = fs.existsSync(path.join(__dirname, 'optim-auPiedEspace.log')) ? fs.readFileSync(path.join(__dirname, 'optim-auPiedEspace.log'), 'utf8').replace(/\0/g, '').match(/(NON APPLIQUÉ[^\n]*|APPLIQUÉ dans[^\n]*)/) : null;
  say('■ auPiedEspace terminé — ' + (w ? w[1] : '?'));
  say('Série Décision terminée.');
})();
