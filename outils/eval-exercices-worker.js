// Worker : évalue un jeu de réglages sur des parcours d'exercice (utilisé par optimise-exercices.js)
const { parentPort } = require('worker_threads');
global.window = global;
const DIR = require('path').resolve(__dirname, '..');
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
for (const f of ['engine', 'profiles', 'coach', 'ai', 'gestes', 'drills', 'drills2', 'drills3', 'decision', 'drills4']) require(DIR + '/js/' + f + '.js');
const P = PF.profiles;
const DEFLV = +process.env.OPT_DEF || 60, BASE = { ...PF.aiDefaults }, MATCHN = +process.env.OPT_MATCHN || 8;
// « matchDuel » : pas un exercice mais de vrais matchs (4 contre 4, 2 min) des réglages testés contre ceux de départ,
// côtés alternés. Score = 5 − écart de buts moyen par match (5 = aussi fort que le départ ; plus bas = mieux).
function matchDuel(w, seeds, level) {
  let diff = 0, n = 0;
  for (const s of seeds.slice(0, MATCHN)) for (const sw of [0, 1]) {
    Math.random = mulberry(s + 31);
    const mk = (nm) => { const p = { name: nm, poste: '', attr: {} }; for (const a of P.ATTRS) p.attr[a.k] = 50; P.setOverall(p, level); return p; };
    const m = PF.engine.createMatch([[0, 1, 2, 3].map((i) => mk('A' + i)), [0, 1, 2, 3].map((i) => mk('B' + i))], { minutes: 2 });
    m.wt = sw ? [BASE, w] : [w, BASE];
    const tA = sw ? 1 : 0, g = [0, 0];
    while (!m.over && m.tick < 2 * 3600) { PF.engine.step(m, PF.ai.think(m)); for (const e of m.events) if (e.type === 'goal') g[e.team]++; }
    diff += g[tA] - g[1 - tA]; n++;
  }
  return { score: Math.max(0, 5 - diff / n), ok: diff > 0 ? 1 : 0 };
}
parentPort.on('message', ({ id, w, seeds, drills, level }) => {
  PF.aiParams = w; const out = {};
  for (const k of drills) {
    if (k === 'matchDuel') { out[k] = matchDuel(w, seeds, level); continue; }
    let tot = 0, ok = 0;
    for (const s of seeds) {
      Math.random = mulberry(s + 17);
      const prof = { name: 'T', poste: '', attr: {} }; for (const a of P.ATTRS) prof.attr[a.k] = 50; P.setOverall(prof, level);
      // entraînement (peu de parcours) : arrêt si stagnation, pour aller plus vite
      const r = PF.drills.runHeadless(k, prof, s, seeds.length <= 6 ? 12 : 0, { defLevel: DEFLV }); tot += r.total; ok += r.ok ? 1 : 0;
    }
    out[k] = { score: tot / seeds.length, ok };
  }
  parentPort.postMessage({ id, out });
});
