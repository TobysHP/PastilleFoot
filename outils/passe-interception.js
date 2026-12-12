// Mesure : quand une passe est-elle interceptée ? Quatre contre deux, passes IMPOSÉES au hasard (KA.rand), pour ne pas mesurer
// seulement celles que les joueuses croient bonnes. Pour chaque passe : la géométrie au départ et l'issue.
// Usage : node outils/passe-interception.js <graine de départ> <nombre d'essais de 20 s> <fichier de sortie .json>
global.window = global;
const path = require('path'), dir = path.resolve(__dirname, '..'), S0 = +process.argv[2] || 1, N = +process.argv[3] || 200, OUT = process.argv[4] || 'interception.json';
for (const f of ['engine', 'profiles', 'coach', 'valeur', 'ai', 'gestes', 'drills', 'drills2', 'drills3', 'decision', 'drills4']) require(dir + '/js/' + f + '.js');
const P = PF.profiles, U = PF.aiUtil, H = Math.hypot;
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
PF.drills.KA.rand = 1;
// marge d'interception d'un défenseur : le meilleur point de la trajectoire pour lui = min sur la ligne de (son temps pour y être − temps du ballon pour y arriver)
function margin(o, B, u, L, v0) { let best = 1e9, sb = 0; for (let s = 0; s <= L; s += 10) { const tb = U.travelTime(s, v0); if (tb === Infinity) break; const m = U.reachTime(o, B.x + u.x * s, B.y + u.y * s, o.acc) - tb; if (m < best) { best = m; sb = s; } } return { m: best, s: sb }; }
const rows = [];
for (let s = S0; s < S0 + N; s++) {
  Math.random = mulberry(s + 3); const pr = { name: 'T', poste: '', attr: {} }; for (const a of P.ATTRS) pr.attr[a.k] = 50; P.setOverall(pr, 100);
  const d = PF.drills.create('quatreDeux', pr, s * 7919, { defLevel: 100 }); let it = 0, cur = null, L0 = 0, P0 = 0;
  while (!d.done && it < 3000) {
    const pre = d.brs.map((b) => (b.action ? { type: b.action.type, mate: b.action.mate, oneTouch: b.action.oneTouch } : null));
    PF.drills.tick(d); it++; const m = d.m, b = m.ball, A = m.players, D = A.filter((q) => q.team === 1);
    if (d.losses > L0) { L0 = d.losses; if (cur) { const w = Object.keys(d.why).find((k) => d.why[k] !== (d._w || {})[k]); rows.push({ ...cur, ok: 0, why: w, dt: d.t - cur.t0 }); cur = null; } d._w = { ...d.why }; P0 = d.passes; continue; }
    if (cur && d.passes > P0) { rows.push({ ...cur, ok: 1, dt: d.t - cur.t0 }); cur = null; }
    P0 = d.passes;
    for (const e of m.events) if (e.type === 'kick' && e.p.team === 0 && e.p.intent === 'pass') {
      const a = pre[e.p.id]; if (!a || a.type !== 'pass' || a.oneTouch || a.mate == null) continue;
      const T = A[a.mate], v0 = H(b.vx, b.vy), u = { x: b.vx / v0, y: b.vy / v0 }, L = H(T.x - b.x, T.y - b.y), w = { x: (T.x - b.x) / L, y: (T.y - b.y) / L };
      const ms = D.map((o) => margin(o, b, u, L, v0)).sort((x, y) => x.m - y.m);
      const la = (v) => U.laneClear(b.x, b.y, T.x, T.y, D.map((o) => ({ x: o.x, y: o.y, vx: o.vx, vy: o.vy, seen: true, q: o })), v);
      cur = { t0: d.t, L, v0, dev: Math.acos(Math.max(-1, Math.min(1, u.x * w.x + u.y * w.y))) * 180 / Math.PI, m1: ms[0].m, s1: ms[0].s / L, m2: ms[1].m, s2: ms[1].s / L,
        raw: [b.x, b.y, b.vx, b.vy, T.x, T.y, T.vx, T.vy, e.p.x, e.p.y, ...D.flatMap((o) => [o.x, o.y, o.vx, o.vy, o.acc])].map((x) => Math.round(x * 100) / 100),
        dP: Math.min(...D.map((o) => H(o.x - e.p.x, o.y - e.p.y))), dT: Math.min(...D.map((o) => H(o.x - T.x, o.y - T.y))), lane4: la(4), lane5: la(5), lane6: la(6) };
    }
  }
}
require('fs').writeFileSync(OUT, JSON.stringify(rows));
const ok = rows.filter((r) => r.ok).length; console.log(`${rows.length} passes imposées · ${ok} arrivées (${(100 * ok / rows.length).toFixed(0)} %) → ${OUT}`);
