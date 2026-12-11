// Matchs simulés (4 contre 4, niveau 100) avec un fichier ai.js donné : buts, tirs, passes, réussite des passes.
// Usage : node outils/valide-match.js js/ai.js [nombre de matchs=12]
global.window = global;
const path = require('path'), dir = path.resolve(__dirname, '..'), AI = path.resolve(dir, process.argv[2] || 'js/ai.js'), N = +process.argv[3] || 12;
for (const f of ['engine', 'profiles', 'coach']) require(dir + '/js/' + f + '.js');
require(AI); require(dir + '/js/gestes.js'); require(dir + '/js/decision.js');
const P = PF.profiles;
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const tot = { goals: 0, passes: 0, ok: 0, shots: 0 };
for (let s = 1; s <= N; s++) {
  Math.random = mulberry(s);
  const mk = (n) => { const p = { name: n, poste: '', attr: {} }; for (const a of P.ATTRS) p.attr[a.k] = 50; P.setOverall(p, 100); return p; };
  const m = PF.engine.createMatch([[0, 1, 2, 3].map((i) => mk('A' + i)), [0, 1, 2, 3].map((i) => mk('B' + i))], { minutes: 2 });
  let last = null;
  while (!m.over && m.tick < 2 * 3600) {
    PF.engine.step(m, PF.ai.think(m));
    for (const e of m.events) { if (e.type === 'kick' && e.p.intent === 'pass') { tot.passes++; last = e.p; } if (e.type === 'kick' && e.p.intent === 'shoot') tot.shots++; if (e.type === 'goal') tot.goals++; }
    if (last && m.lastTouch && m.lastTouch !== last && m.lastTouch.lastTouchTick === m.tick) { if (m.lastTouch.team === last.team) tot.ok++; last = null; }
  }
}
console.log(`${path.basename(AI)} — ${N} matchs de 2 min : ${(tot.goals / N).toFixed(1)} buts, ${(tot.shots / N).toFixed(1)} tirs, ${(tot.passes / N).toFixed(1)} passes, ${(tot.ok / tot.passes * 100).toFixed(0)} % réussies`);
