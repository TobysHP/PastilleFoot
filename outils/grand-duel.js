// Grand duel en parallèle : réglages actuels (APRÈS) contre une variante (AVANT), en 4 contre 4 puis en 6 contre 6.
// Usage : node outils/grand-duel.js <graines 4c4 par processus> <graines 6c6 par processus> clé=valeur … (réglages de la version AVANT)
// Résultat : outils/grand-duel.log
const { spawn } = require('child_process'), fs = require('fs'), path = require('path');
const DIR = path.resolve(__dirname, '..'), LOG = path.join(__dirname, 'grand-duel.log'), NP = 6;
const log = (s) => { const line = `[${new Date().toLocaleTimeString('fr-BE')}] ${s}`; console.log(line); fs.appendFileSync(LOG, line + '\n'); };
const n4 = +process.argv[2] || 30, n6 = +process.argv[3] || 12, ov = process.argv.slice(4);
function run(n, extra) {
  return Promise.all(Array.from({ length: NP }, (_, i) => new Promise((res) => {
    let out = ''; const c = spawn(process.execPath, [path.join(__dirname, 'duel.js'), String(n), 'g0=' + (i + 1) * 1000, ...ov, ...extra], { cwd: DIR });
    c.stdout.on('data', (d) => (out += d)); c.on('exit', () => res(out)); c.on('error', () => res(''));
  }))).then((outs) => {
    const T = { m: 0, w: 0, d: 0, l: 0, ga: 0, gb: 0, sa: 0, sb: 0, pa: 0, pb: 0 };
    for (const o of outs) {
      const a = o.match(/(\d+) matchs.*APRÈS (\d+) victoires · (\d+) nuls · AVANT (\d+) victoires/), b = o.match(/buts\/match : après ([\d.]+) · avant ([\d.]+) \| tirs : ([\d.]+) · ([\d.]+) \| passes : ([\d.]+) \((\d+) %\) · ([\d.]+)/);
      if (!a || !b) continue; const m = +a[1]; T.m += m; T.w += +a[2]; T.d += +a[3]; T.l += +a[4]; T.ga += m * b[1]; T.gb += m * b[2]; T.sa += m * b[3]; T.sb += m * b[4]; T.pa += m * b[5]; T.pb += m * b[7];
    }
    const f = (x) => (x / (T.m || 1)).toFixed(2);
    return `${T.m} matchs — APRÈS ${T.w} victoires · ${T.d} nuls · AVANT ${T.l} victoires | buts/match ${f(T.ga)} · ${f(T.gb)} | tirs ${f(T.sa)} · ${f(T.sb)} | passes ${f(T.pa)} · ${f(T.pb)}`;
  });
}
(async () => {
  log('Grand duel — AVANT = ' + (ov.join(' ') || '(mêmes réglages)'));
  log('4 contre 4 : ' + await run(n4, []));
  log('6 contre 6 : ' + await run(n6, ['fmt=6']));
  log('Grand duel terminé.');
})();
