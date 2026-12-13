// Le nouveau joueur dans les exercices du labo : les attaquantes jouent avec netOn (js/policy.js) et rien d'autre.
// Usage : [CACHE=1] [GESTE=1] node exo.js poids.json fin10,fin11 [NS=12 passages de 8 situations] [S0=200]
//         ANCIEN=1 node exo.js - net2,net3      (l'ancien joueur sur les mêmes situations)
const fs = require('fs'), path = require('path'); global.window = global; const LAB = process.env.LAB || path.resolve(__dirname, '../..');
for (const f of ['engine', 'profiles', 'coach', 'valeur', 'ai', 'gestes', 'drills', 'drills2', 'drills3', 'decision', 'drills4', 'possession', 'policy']) require(LAB + '/js/' + f + '.js');
const ANCIEN = process.env.ANCIEN === '1';   // ANCIEN=1 : l'ancien joueur (règles de js/possession.js) à la place du réseau, pour avoir le chiffre à battre sur les mêmes situations
if (!ANCIEN) PF.policy.load(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')));
PF.engine.setField(2);   // le terrain standard, 1 520 × 680 px
const P = PF.profiles, NS = +process.env.NS || 12, S0 = +process.env.S0 || 200, keys = (process.argv[3] || 'fin10').split(',');
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
for (const k of keys) { let g = 0, n = 0, T = 0; const c = {};
  for (let s = 1 + S0; s <= NS + S0; s++) { Math.random = mulberry(s + 17); const pr = { name: 'T', poste: '', attr: {} }; for (const a of P.ATTRS) pr.attr[a.k] = 50; P.setOverall(pr, 100);
    const d = PF.drills.create(k, pr, s * 7919, { defLevel: 100 }); if (process.env.CACHE) { d.m.horsJeu = {}; for (const q of d.m.players) if (q.team === 1 && q.slot !== 0) d.m.horsJeu[q.id] = 1; }   // CACHE=1 : les défenseuses de champ sont cachées au réseau
    d.m.wt = [ANCIEN ? { ...PF.aiParams, possOn: 1 } : { ...PF.aiParams, netOn: 1, netCarry: process.env.GESTE === '1' ? 1 : 0 }, { ...PF.aiParams, gkOn: 1 }]; let it = 0; while (!d.done && it < 80000) { PF.drills.tick(d); it++; }
    for (const r of d.results) { n++; T += r.t || 0; if (r.goal) g++; const o = r.goal ? 'But' : r.out; c[o] = (c[o] || 0) + 1; } }
  console.log(`${k} · ${ANCIEN ? 'ancien joueur (règles)' : 'nouveau joueur seul'} : ${g} buts sur ${n} · ${(T / n).toFixed(1)} s par situation · ` + Object.entries(c).filter(([o]) => o !== 'But').sort((a, b) => b[1] - a[1]).map(([o, x]) => `${o} ${x}`).join(' · ')); }
