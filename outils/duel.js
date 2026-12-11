// Duel : réglages actuels (APRÈS) contre une variante (AVANT), côtés alternés, mêmes graines, niveau 100.
global.window = global;
const path = require('path'), dir = path.resolve(__dirname, '..'), N = +process.argv[2] || 32;
for (const f of ['engine', 'profiles', 'coach', 'ai', 'gestes', 'decision']) require(dir + '/js/' + f + '.js');
// Usage : node outils/duel.js <nb de graines> [clé=valeur …] [avant=js/ai.js.sauvegarde] [fmt=6]
//   clé=valeur : réglages de la version AVANT ; avant=fichier : AVANT = tous les réglages de ce fichier ai.js ;
//   fmt=6 : 6 contre 6 avec gardiens, 3 min ; fmt=5 : 5 contre 5 sans gardien, 3 min (par défaut 4 contre 4, 2 min).
const OV = {}; let FMT = 4, AVANT = null, G0 = 0;   // g0=1000 : décale les graines (pour lancer plusieurs duels en parallèle)
for (const a of process.argv.slice(3)) { const [k, x] = a.split('='); if (k === 'avant') AVANT = x; else if (k === 'fmt') FMT = +x; else if (k === 'g0') G0 = +x; else if (k === 'terrain' || k === 'carte') {} else OV[k] = +x; }
if (AVANT) {   // lit les réglages par défaut d'un autre fichier ai.js, dans un processus à part
  const code = `global.window=global;const d=${JSON.stringify(dir)};for(const f of ['engine','profiles','coach'])require(d+'/js/'+f+'.js');require(${JSON.stringify(path.resolve(dir, AVANT))});console.log(JSON.stringify(PF.aiDefaults))`;
  Object.assign(OV, JSON.parse(require('child_process').execFileSync(process.execPath, ['-e', code], { encoding: 'utf8' })));
}
// fmt=6 : le format de référence, 6 contre 6 avec gardiens sur le terrain agrandi de 17 % (terrain=1 pour l'ancien terrain)
let TER = 0; for (const a of process.argv.slice(3)) if (a.startsWith('terrain=')) TER = +a.split('=')[1];
if (FMT === 6 || TER) PF.engine.setField(TER || PF.REF.terrain);
// carte=js/valeur-ref.js : l'équipe AVANT joue avec cette carte de valeur, l'équipe APRÈS avec celle du jeu (js/valeur.js)
for (const a of process.argv.slice(3)) if (a.startsWith('carte=')) { require(dir + '/js/valeur.js'); const main = PF.valueMap; require(path.resolve(dir, a.slice(6))); PF.valueMapAlt = PF.valueMap; PF.valueMap = main; OV.vmAlt = 1; }
const P = PF.profiles, AFTER = { ...PF.aiParams }, BEFORE = { ...AFTER, ...OV }, NP = FMT === 6 ? 6 : FMT === 5 ? 5 : 4, MIN = FMT >= 5 ? 3 : 2;   // fmt=5 : 5 contre 5 SANS gardien, 3 min (format de référence depuis le 11 déc.)
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const R = { gA: 0, gB: 0, wA: 0, wB: 0, d: 0, sA: 0, sB: 0, pA: 0, pB: 0, okA: 0, okB: 0, otA: 0, otB: 0 };
for (let s = 1; s <= N; s++) for (const sw of [0, 1]) {
  Math.random = mulberry(s + G0);
  const mk = (n) => { const p = { name: n, poste: '', attr: {} }; for (const a of P.ATTRS) p.attr[a.k] = 50; P.setOverall(p, 100); return p; };
  const ids = Array.from({ length: NP }, (_, i) => i);
  const m = PF.engine.createMatch([ids.map((i) => mk('A' + i)), ids.map((i) => mk('B' + i))], FMT === 6 ? { minutes: 3, roles: PF.engine.format(6, true) } : FMT === 5 ? { minutes: 3, roles: PF.engine.format(5, false) } : { minutes: 2 });
  m.wt = sw ? [BEFORE, AFTER] : [AFTER, BEFORE];
  const tA = sw ? 1 : 0; let last = null; const g = [0, 0];
  while (!m.over && m.tick < MIN * 3600 + 600) {
    PF.engine.step(m, PF.ai.think(m));
    for (const e of m.events) {
      if (e.type === 'kick' && e.p.intent === 'pass') { e.p.team === tA ? R.pA++ : R.pB++; last = e.p; }
      if (e.type === 'kick' && e.p.intent === 'shoot') e.p.team === tA ? R.sA++ : R.sB++;
      if (e.type === 'goal') g[e.team]++;
    }
    if (last && m.lastTouch && m.lastTouch !== last && m.lastTouch.lastTouchTick === m.tick) { if (m.lastTouch.team === last.team) last.team === tA ? R.okA++ : R.okB++; last = null; }
  }
  const a = g[tA], b = g[1 - tA]; R.gA += a; R.gB += b; a > b ? R.wA++ : a < b ? R.wB++ : R.d++;
}
const M = 2 * N, f = (x) => (x / M).toFixed(2);
console.log(`${M} matchs (${NP}c${NP}, niveau 100, ${MIN} min) — APRÈS ${R.wA} victoires · ${R.d} nuls · AVANT ${R.wB} victoires`);
console.log(`buts/match : après ${f(R.gA)} · avant ${f(R.gB)} | tirs : ${f(R.sA)} · ${f(R.sB)} | passes : ${f(R.pA)} (${(R.okA / R.pA * 100).toFixed(0)} %) · ${f(R.pB)} (${(R.okB / R.pB * 100).toFixed(0)} %)`);
