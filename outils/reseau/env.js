// Le banc commun du nouveau joueur. Les situations sont celles des exercices du labo (js/drills4.js : net1, net2…), jouées par le même code
// que dans le labo : ce qui est appris ici est exactement ce qu'on voit et mesure là-bas. Copie du jeu reproductible à graine égale.
//   episode(etape, graine) : une situation (la première de l'exercice créé avec cette graine).
//   copie(d)               : copie profonde de l'exercice en cours (0,3 ms).
//   conduite(d, q, a)      : impose le geste a (une conduite) pendant HOLD images ; renvoie { fin, but }.
//   tir(d, q, a)           : impose le tir a et le mène au bout ; renvoie { but, tk (images avant la frappe), fin, n (durée) }.
// Un geste est imposé en écrivant l'engagement de la joueuse (br.pn), que js/policy.js respecte : même chemin qu'en jeu.
const path = require('path'); global.window = global;
const LAB = process.env.LAB || path.resolve(__dirname, '../..');
for (const f of ['engine', 'profiles', 'coach', 'valeur', 'ai', 'gestes', 'drills', 'drills2', 'drills3', 'decision', 'drills4', 'possession', 'policy']) require(LAB + '/js/' + f + '.js');
PF.engine.setField(2);   // le terrain standard, 1 520 × 680 px
const P = PF.profiles, H = Math.hypot, F = PF.F, PO = PF.policy;
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function copie(o, seen) { if (!seen) seen = new Map(); if (o === null || typeof o !== 'object') return o; const h = seen.get(o); if (h) return h; let c;
  if (Array.isArray(o)) { c = new Array(o.length); seen.set(o, c); for (let i = 0; i < o.length; i++) c[i] = copie(o[i], seen); return c; }
  if (ArrayBuffer.isView(o)) { c = o.slice(); seen.set(o, c); return c; }
  if (o instanceof Map) { c = new Map(); seen.set(o, c); for (const [k, v] of o) c.set(copie(k, seen), copie(v, seen)); return c; }
  if (o instanceof Set) { c = new Set(); seen.set(o, c); for (const v of o) c.add(copie(v, seen)); return c; }
  c = Object.create(Object.getPrototypeOf(o)); seen.set(o, c); for (const k of Object.keys(o)) c[k] = copie(o[k], seen); return c; }
const EXO = { 1: 'net1', 2: 'net2', 3: 'net3' };
function episode(etape, graine) {
  Math.random = mulberry(graine + 17); const pr = { name: 'T', poste: '', attr: {} }; for (const a of P.ATTRS) pr.attr[a.k] = 50; P.setOverall(pr, 100);
  const d = PF.drills.create(process.env.EXO || EXO[etape], pr, graine * 7919, { defLevel: 100 }); if (process.env.GESTE === '1') d.m.wt[0].netCarry = 1;   // GESTE=1 : conduite par le geste appris
  return { d, etape, aid: d.m.players.find((q) => q.team === 0).id };
}
const joueuse = (d, id) => d.m.players.find((p) => p.id === id);
const impose = (d, q, a) => { d.brs[q.id].pn = { a, t: d.m.tick, v: 0, bx: d.m.ball.x, by: d.m.ball.y, act: PO.action(d.m, q, 1, a, d.m.wt[0]) }; };
const issue = (d) => { const r = d.results[d.results.length - 1]; return { but: r.goal ? 1 : 0, out: r.goal ? 'but' : /gardien/.test(r.out) ? 'gardien' : /Temps/.test(r.out) ? 'temps' : /contr/.test(r.out) ? 'contre' : 'perdu' }; };
function conduite(d, q, a) { impose(d, q, a); const n0 = d.results.length;
  for (let t = 0; t < PO.HOLD; t++) { PF.drills.tick(d); if (d.results.length > n0) { const r = issue(d); return { fin: true, but: r.but, out: r.out }; } }
  return { fin: false, but: 0 }; }
function tir(d, q, a) { impose(d, q, a); const n0 = d.results.length; let tk = -1;
  for (let t = 0; t < 240; t++) { PF.drills.tick(d); if (tk < 0 && d.m.events.some((e) => e.type === 'kick' && e.p === q)) tk = t;
    if (d.results.length > n0) { const r = issue(d); return { but: r.but, tk, fin: r.out, n: t }; } }
  return { but: 0, tk, fin: 'temps', n: 240 }; }
const rd = (o) => ({ s: o.s.map((x) => Math.round(x * 1000) / 1000), e: o.e.map((v) => v.map((x) => Math.round(x * 1000) / 1000)) });
module.exports = { PF, F, PO, mulberry, copie, episode, conduite, tir, joueuse, rd, LAB };
