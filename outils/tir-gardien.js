// Mesure ce que vaut un tir FACE À UN GARDIEN (niveau 100), en situation : une attaquante avec le ballon à moins de 420 px du but,
// le gardien en place ou décalé (comme après une passe en travers), parfois un défenseur. Elle tire là où « shotAim » lit le
// meilleur point du but. On relève : la marge du gardien (shotAim), celle du défenseur sur la trajectoire, le temps de frappe (table TX),
// le presseur, la distance — puis but ou pas. Sert à apprendre la chance de marquer que le cerveau utilise (SXG dans js/ai.js).
// Usage : node outils/tir-gardien.js <graine> <nb de tirs> <fichier .jsonl>
global.window = global;
const path = require('path'), fs = require('fs'), dir = path.resolve(__dirname, '..');
for (const f of ['engine', 'profiles', 'coach', 'valeur', 'ai', 'gestes', 'decision']) require(dir + '/js/' + f + '.js');
const P = PF.profiles, F = PF.F, U = PF.aiUtil, E = PF.engine, S0 = +process.argv[2] || 1, N = +process.argv[3] || 1000, OUT = process.argv[4] || path.join(__dirname, 'tir-gardien.jsonl');
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
E.setField(PF.REF.terrain);
const hyp = Math.hypot, rnd = mulberry(S0 * 7919 + 3), rows = []; Math.random = mulberry(S0 + 12345);
const mk = (n) => { const p = { name: n, poste: '', attr: {} }; for (const a of P.ATTRS) p.attr[a.k] = 50; P.setOverall(p, 100); return p; };
const m = E.createMatch([[mk('G0'), mk('A')], [mk('G1'), mk('D')]], { minutes: 600, roles: E.format(2, true) });
PF.ai.think(m);
const A = m.players.find((q) => q.team === 0 && q.slot !== 0), G0 = m.players.find((q) => q.team === 0 && q.slot === 0), K = m.players.find((q) => q.team === 1 && q.slot === 0), D = m.players.find((q) => q.team === 1 && q.slot !== 0), b = m.ball;
const put = (q, x, y, vx = 0, vy = 0) => { q.x = x; q.y = y; q.vx = vx; q.vy = vy; };
for (let n = 0; n < N; n++) {
  // --- mise en place ---
  const gd = 40 + rnd() * 380, ga = (rnd() - 0.5) * 2.3, pt = { x: F.W - gd * Math.cos(ga), y: Math.max(-F.H + 30, Math.min(F.H - 30, gd * Math.sin(ga))) };
  const fa = rnd() * 2 * Math.PI, ax = { x: Math.cos(fa), y: Math.sin(fa) }, v0 = rnd() < 0.3 ? 0 : rnd() * 2.3;
  put(b, pt.x, pt.y, ax.x * v0, ax.y * v0); put(A, pt.x - ax.x * 25.5, pt.y - ax.y * 25.5, ax.x * v0, ax.y * v0); put(G0, -F.W + 16, 0);
  const nn = { x: (pt.x - F.W) / (hyp(pt.x - F.W, pt.y) || 1), y: pt.y / (hyp(pt.x - F.W, pt.y) || 1) }, kk = Math.min(40, 14 + hyp(pt.x - F.W, pt.y) * 0.06);
  if (rnd() < 0.5) put(K, Math.min(F.W - 14, F.W + nn.x * kk), Math.max(-F.GY + 6, Math.min(F.GY - 6, nn.y * kk)));     // en place, sur l'axe but → ballon
  else put(K, F.W - 14 - rnd() * 22, (rnd() * 2 - 1) * (F.GY - 8));                                                      // décalé (après une passe en travers)
  const hasD = rnd() < 0.5; if (hasD) { const da = rnd() * 2 * Math.PI, dd = 60 + rnd() * 190; put(D, Math.max(-F.W + 20, Math.min(F.W - 20, pt.x + Math.cos(da) * dd)), Math.max(-F.H + 20, Math.min(F.H - 20, pt.y + Math.sin(da) * dd)), (rnd() - 0.5) * 3, (rnd() - 0.5) * 3); } else put(D, -F.W + 60, F.H - 40);
  m.phase = 'play'; m.kickoff = false; m.lastTouch = A; A.lastTouchTick = m.tick; m.ai.pass = null; m.events.length = 0;
  for (const br of m.ai.brains) { br.action = null; br.next = 0; br.force = null; br.prescan = null; br.plan = null; br.rplan = null; br.orbit = 0; br.side = 0; br.stuck = 0; }
  for (let i = 0; i < F.HIST; i++) { const h = m.hist[i]; h[0] = b.x; h[1] = b.y; h[2] = b.vx; h[3] = b.vy; for (const q of m.players) { const o = (q.id + 1) * 4; h[o] = q.x; h[o + 1] = q.y; h[o + 2] = q.vx; h[o + 3] = q.vy; } }
  // --- lecture du but et mesures au moment de décider ---
  const opps = [K, D].map((q) => ({ x: q.x, y: q.y, vx: q.vx, vy: q.vy, seen: true, q, id: q.id })), view = { s: 1, opps };
  const sa = U.shotAim(view, pt, A.kick), aim = sa.aim, d = hyp(aim.x - pt.x, aim.y - pt.y), dr = { x: (aim.x - pt.x) / d, y: (aim.y - pt.y) / d };
  let lmf = 99, tp = 120; for (const o of [K, D]) tp = Math.min(tp, U.intercept(o, b, o.acc, 120).t);
  if (hasD) for (let k = 20; k <= d; k += 15) { const tb = U.travelTime(k, A.kick); if (tb === Infinity) break; lmf = Math.min(lmf, U.reachTime(D, pt.x + dr.x * k, pt.y + dr.y * k, D.acc) - tb); }
  const ang = Math.acos(Math.max(-1, Math.min(1, ax.x * dr.x + ax.y * dr.y))) * 180 / Math.PI, tex = PF.execT(ax.x * dr.x + ax.y * dr.y, v0);
  const rec = { gd: hyp(F.W - pt.x, pt.y), ang, bv: v0, tex, tp, mk: Math.max(-60, Math.min(60, sa.margin)), lmf: Math.max(-60, Math.min(99, lmf)), hasD: hasD ? 1 : 0, ky: Math.abs(K.y - aim.y) };
  m.ai.brains[A.id].force = { type: 'shoot', aim: { x: aim.x, y: aim.y }, err: 0, label: 'Tir' };
  // --- on joue ---
  let t0 = m.tick, kickT = null, res = null;
  while (res == null) {
    E.step(m, PF.ai.think(m)); m.kickoff = false;
    const g = m.events.find((x) => x.type === 'goal'), L = m.lastTouch;
    if (g) { res = g.team === 0 && kickT != null ? 'but' : 'autre'; break; }
    if (kickT == null) {
      if (m.events.some((x) => x.type === 'kick' && x.p === A)) { kickT = m.tick - t0; m.ai.brains[A.id].force = { type: 'support', spot: { x: A.x, y: A.y }, label: '' }; }
      else if (L && L.team === 1 && L.lastTouchTick === m.tick) res = 'perdu';
      else if (m.tick - t0 > 240) res = 'jamais';
    } else if (L && L !== A && L.lastTouchTick === m.tick) res = L.team === 1 ? 'contre' : 'autre';
    else if (m.tick - t0 - kickT > 150 || hyp(b.vx, b.vy) < 0.3 || Math.abs(b.x) > F.W + 5) res = 'a-cote';
  }
  m.ai.brains[A.id].force = null; m.phase = 'play'; m.score = [0, 0];
  rows.push({ ...rec, t: kickT, res });
}
fs.writeFileSync(OUT, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
const c = (k) => rows.filter((r) => r.res === k).length;
console.log(`${N} tirs face au gardien : buts ${c('but')} (${(100 * c('but') / N).toFixed(0)} %) · arrêtés ou contrés ${c('contre')} · à côté ${c('a-cote')} · perdus avant ${c('perdu')} · jamais partis ${c('jamais')} · autres ${c('autre')}`);
