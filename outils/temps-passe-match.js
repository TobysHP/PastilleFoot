// Mesure en MATCH le temps d'exécution des passes (5 contre 5 sans gardien, niveau 100).
// De temps en temps, on impose au porteur une passe vers un partenaire tiré au hasard, quel que soit l'angle, et on relève :
// l'angle, la vitesse et le sens du ballon, la pression, puis ce qui arrive (partie en t images / perdue avant / jamais partie).
// Usage : node outils/temps-passe-match.js <première graine> <nb de matchs> <fichier de sortie .jsonl>
global.window = global;
const path = require('path'), fs = require('fs'), dir = path.resolve(__dirname, '..');
for (const f of ['engine', 'profiles', 'coach', 'valeur', 'ai', 'gestes', 'decision']) require(dir + '/js/' + f + '.js');
const P = PF.profiles, F = PF.F, U = PF.aiUtil, S0 = +process.argv[2] || 1, N = +process.argv[3] || 10, OUT = process.argv[4] || path.join(__dirname, 'temps-passe-match.jsonl');
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// format : par défaut celui de référence (6 contre 6 avec gardiens, terrain +17 %) ; PASSE_FMT="5,0,1" = 5 contre 5 sans gardien, terrain 1
const [NP, GK, TER] = (process.env.PASSE_FMT || `${PF.REF.n},${PF.REF.gk ? 1 : 0},${PF.REF.terrain}`).split(',').map(Number); PF.engine.setField(TER || 1);
const hyp = Math.hypot, rows = [], MIN = 3;
for (let s = S0; s < S0 + N; s++) {
  Math.random = mulberry(s + 4000); const rnd = mulberry(s * 977 + 5);
  const mk = (n) => { const p = { name: n, poste: '', attr: {} }; for (const a of P.ATTRS) p.attr[a.k] = 50; P.setOverall(p, 100); return p; };
  const ids = Array.from({ length: NP }, (_, i) => i), m = PF.engine.createMatch([ids.map((i) => mk('A' + i)), ids.map((i) => mk('B' + i))], { minutes: MIN, roles: PF.engine.format(NP, !!GK) });
  const held = {}; let cur = null, fly = null;                       // cur : passe imposée en cours ; fly : passe partie, on attend de voir qui la touche
  PF.ai.think(m);
  while (!m.over && m.tick < MIN * 3600 + 600) {
    const b = m.ball, B = m.ai && m.ai.brains;
    if (B && m.phase === 'play') {
      for (const q of m.players) { const at = hyp(b.x - q.x, b.y - q.y) < q.r + b.r + 6 && m.lastTouch === q; held[q.id] = at ? (held[q.id] || 0) + 1 : 0; }
      if (!cur && !fly) for (const q of m.players) if (held[q.id] >= 12 && rnd() < 1 / 30) {
        const mates = m.players.filter((e) => e.team === q.team && e !== q && e.slot !== 0 && hyp(e.x - b.x, e.y - b.y) > 80 && hyp(e.x - b.x, e.y - b.y) < 420); if (!mates.length) break;
        const e = mates[Math.floor(rnd() * mates.length)], bl = hyp(b.x - q.x, b.y - q.y) || 1, ax = { x: (b.x - q.x) / bl, y: (b.y - q.y) / bl }, d = hyp(e.x - b.x, e.y - b.y), dr = { x: (e.x - b.x) / d, y: (e.y - b.y) / d }, bv = hyp(b.vx, b.vy);
        let op = 1e9, tp = 120, tm = 1e9; for (const o of m.players) if (o.team !== q.team) { op = Math.min(op, hyp(o.x - b.x, o.y - b.y)); tp = Math.min(tp, U.intercept(o, b, o.acc, 120).t); tm = Math.min(tm, hyp(o.x - e.x, o.y - e.y)); }
        const cross = ax.x * dr.y - ax.y * dr.x;                     // côté de la passe par rapport à l'axe
        cur = { s, t0: m.tick, q, e, rec: { ang: Math.acos(Math.max(-1, Math.min(1, ax.x * dr.x + ax.y * dr.y))) * 180 / Math.PI, bv, pv: hyp(q.vx, q.vy),
          cb: bv > 0.2 ? (b.vx * ax.x + b.vy * ax.y) / bv : 0,          // le ballon s'éloigne (+1) ou vient vers elle (−1), dans son axe
          cd: bv > 0.2 ? (b.vx * dr.x + b.vy * dr.y) / bv : 0,          // le ballon roule déjà vers la cible (+1) ou à l'opposé (−1)
          sd: bv > 0.2 ? Math.sign(cross) * (ax.x * b.vy - ax.y * b.vx) / bv : 0,   // … ou de côté, du côté de la passe (+) ou de l'autre (−)
          d, op, tp, tm } };
        B[q.id].force = { type: 'pass', mate: e.id, aim: { x: e.x, y: e.y }, fixed: false, noInstinct: true, kind: 'pied', err: 0, label: 'Passe imposée' };
        break;
      }
    }
    PF.engine.step(m, PF.ai.think(m));
    const end = (out, extra) => { if (cur) { rows.push({ ...cur.rec, t: m.tick - cur.t0, out, ...extra }); m.ai.brains[cur.q.id].force = null; m.ai.brains[cur.q.id].next = m.tick; cur = null; } };
    if (cur) {
      const k = m.events.find((x) => x.type === 'kick' && x.p === cur.q);
      if (m.phase !== 'play' || m.events.some((x) => x.type === 'goal')) { m.ai.brains[cur.q.id].force = null; cur = null; }           // arrêt de jeu : on oublie
      else if (k) { fly = { rec: { ...cur.rec, t: m.tick - cur.t0, out: 'partie' }, q: cur.q, e: cur.e, t0: m.tick }; m.ai.brains[cur.q.id].force = null; m.ai.brains[cur.q.id].next = m.tick; cur = null; }
      else if (m.lastTouch && m.lastTouch.team !== cur.q.team && m.lastTouch.lastTouchTick === m.tick) end('perdue');
      else if (m.tick - cur.t0 > 240) end('jamais');
    } else if (fly) {
      const L = m.lastTouch;
      if (m.phase !== 'play') { rows.push({ ...fly.rec, recu: null }); fly = null; }
      else if (L && L !== fly.q && L.lastTouchTick === m.tick) { rows.push({ ...fly.rec, recu: L === fly.e ? 1 : L.team === fly.q.team ? 0.5 : 0 }); fly = null; }
      else if (m.tick - fly.t0 > 200) { rows.push({ ...fly.rec, recu: null }); fly = null; }
    }
  }
}
fs.writeFileSync(OUT, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
console.log(`${N} matchs (graines ${S0}–${S0 + N - 1}) : ${rows.length} passes imposées · parties ${rows.filter((r) => r.out === 'partie').length} · perdues avant ${rows.filter((r) => r.out === 'perdue').length} · jamais parties ${rows.filter((r) => r.out === 'jamais').length}`);
