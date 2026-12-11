// Refait la carte de valeur du terrain en 5 contre 5 sans gardien, sur tous les cœurs de la machine, SANS toucher au jeu :
// le résultat est écrit dans js/valeur-5c5.js (à comparer en duel avant de remplacer js/valeur.js).
// Usage : node outils/carte-valeur-5c5.js [nb de matchs = 320]
const { spawn, spawnSync } = require('child_process'), path = require('path'), fs = require('fs'), os = require('os');
const N = +process.argv[2] || 320, NW = Math.max(1, os.cpus().length), per = Math.ceil(N / NW), tmp = path.join(__dirname, 'tmp'); fs.mkdirSync(tmp, { recursive: true });
const env = { ...process.env, CARTE_FMT: '5,0', CARTE_OUT: 'js/valeur-5c5.js' }, files = [], t0 = Date.now(); let left = NW;
console.log(`${NW} cœurs × ${per} matchs de 5 contre 5 sans gardien…`);
for (let i = 0; i < NW; i++) {
  const f = path.join(tmp, `carte5-${i}.json`); files.push(f);
  spawn(process.execPath, [path.join(__dirname, 'carte-valeur.js'), 'sim', String(per), String(50000 + i * 1000), f], { env, stdio: 'ignore' }).on('exit', () => {
    if (--left) return;
    const r = spawnSync(process.execPath, [path.join(__dirname, 'carte-valeur.js'), 'carte', ...files.filter((x) => fs.existsSync(x))], { env, encoding: 'utf8' });
    fs.writeFileSync(path.join(__dirname, 'carte-valeur-5c5.log'), (r.stdout || '') + (r.stderr || '') + `\nTerminé en ${Math.round((Date.now() - t0) / 1000)} s\n`);
    console.log(r.stdout || r.stderr);
  });
}
