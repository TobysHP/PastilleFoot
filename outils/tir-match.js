// Mesure en MATCH ce que valent les tirs (5 contre 5 sans gardien, niveau 100).
// De temps en temps, on impose au porteur un tir (vers le point du but que le cerveau juge le meilleur), d'où qu'il soit, et on relève :
// la position, l'angle à faire, la vitesse du ballon, le presseur, la marge du défenseur le mieux placé sur la trajectoire,
// puis ce qui arrive : tir pas parti (perdu / jamais), contré, à côté, but.
// Usage : node outils/tir-match.js <première graine> <nb de matchs> <fichier de sortie .jsonl>
global.window = global;
const path = require('path'), fs = require('fs'), dir = path.resolve(__dirname, '..');
for (const f of ['engine', 'profiles', 'coach', 'valeur', 'ai', 'gestes', 'decision']) require(dir + '/js/' + f + '.js');
const P = PF.profiles, F = PF.F, U = PF.aiUtil, S0 = +process.argv[2] || 1, N = +process.argv[3] || 10, OUT = process.argv[4] || path.join(__dirname, 'tir-match.jsonl');
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// format : par défaut celui de référence (6 contre 6 avec gardiens, terrain +17 %) ; TIR_FMT="5,0,1" = 5 contre 5 sans gardien, terrain 1
const [NP, GK, TER] = (process.env.TIR_FMT || `${PF.REF.n},${PF.REF.gk ? 1 : 0},${PF.REF.terrain}`).split(',').map(Number); PF.engine.setField(TER || 1);
const hyp = Math.hypot, rows = [], MIN = 3;
for (let s = S0; s < S0 + N; s++) {
  Math.random = mulberry(s + 9000); const rnd = mulberry(s * 631 + 11);
  const mk = (n) => { const p = { name: n, poste: '', attr: {} }; for (const a of P.ATTRS) p.attr[a.k] = 50; P.setOverall(p, 100); return p; };
  const ids = Array.from({ length: NP }, (_, i) => i), m = PF.engine.createMatch([ids.map((i) => mk('A' + i)), ids.map((i) => mk('B' + i))], { minutes: MIN, roles: PF.engine.format(NP, !!GK) });
  const held = {}; let cur = null, fly = null;
  PF.ai.think(m);
  while (!m.over && m.tick < MIN * 3600 + 600) {
    const b = m.ball, B = m.ai && m.ai.brains;
    if (B && m.phase === 'play') {
      for (const q of m.players) { const at = hyp(b.x - q.x, b.y - q.y) < q.r + b.r + 6 && m.lastTouch === q; held[q.id] = at ? (held[q.id] || 0) + 1 : 0; }
      if (!cur && !fly) for (const q of m.players) if (held[q.id] >= 12 && B[q.id].view) {
        const sg = q.team === 0 ? 1 : -1, gd = hyp(sg * F.W - b.x, b.y);
        // point visé : tiré au hasard parmi 7 points de la ligne de but (pour apprendre quel point marche), pas celui que le cerveau préfère
        const v = B[q.id].view, sq = U.shotQuality({ x: b.x, y: b.y }, v, q.kick + 1), ay = [-0.8, -0.55, -0.3, 0, 0.3, 0.55, 0.8][Math.floor(rnd() * 7)], aim = { x: sg * F.W, y: ay * F.GY }, bl = hyp(b.x - q.x, b.y - q.y) || 1, ax = { x: (b.x - q.x) / bl, y: (b.y - q.y) / bl }, d = hyp(aim.x - b.x, aim.y - b.y), dr = { x: (aim.x - b.x) / d, y: (aim.y - b.y) / d }, bv = hyp(b.vx, b.vy);
        let op = 1e9, tp = 120, lm = 1e9, nb = 0, lmg = 99, lmf = 99, kd = 999;   // lmg : marge du gardien seul (99 s'il n'y en a pas) ; lmf : des joueurs de champ ; kd : distance gardien → point visé
        for (const o of m.players) if (o.team !== q.team) {
          op = Math.min(op, hyp(o.x - b.x, o.y - b.y)); tp = Math.min(tp, U.intercept(o, b, o.acc, 120).t);
          // marge sur la trajectoire : (temps du défenseur pour y être) − (temps du ballon), au point le plus favorable pour lui
          for (let k = 20; k <= d; k += 15) { const x = b.x + dr.x * k, y = b.y + dr.y * k, mg = U.reachTime(o, x, y, o.acc) - U.travelTime(k, q.kick); if (mg < lm) lm = mg; if (o.slot === 0) { if (mg < lmg) lmg = mg; } else if (mg < lmf) lmf = mg; }
          if (o.slot === 0) kd = hyp(o.x - aim.x, o.y - aim.y);
          const al = (o.x - b.x) * dr.x + (o.y - b.y) * dr.y, la = Math.abs(-(o.x - b.x) * dr.y + (o.y - b.y) * dr.x); if (o.slot !== 0 && al > 0 && al < d && la < 60) nb++;
        }
        // ouverture du but vue du ballon (radians)
        const a1 = Math.atan2(F.GY - b.y, sg * F.W - b.x), a2 = Math.atan2(-F.GY - b.y, sg * F.W - b.x); let ouv = Math.abs(a1 - a2); if (ouv > Math.PI) ouv = 2 * Math.PI - ouv;
        // tirage : souvent quand la trajectoire a l'air libre (ce sont les tirs qui nous intéressent, et ils sont rares), sinon de temps en temps
        if (rnd() >= (lmf > 0 && gd < 450 ? 1 / 2 : lmf > -15 && gd < 450 ? 1 / 6 : gd < 450 ? 1 / 30 : gd < 600 ? 1 / 120 : 1 / 600)) continue;
        cur = { t0: m.tick, q, rec: { gd, gy: Math.abs(b.y), ouv: ouv * 180 / Math.PI, d, ang: Math.acos(Math.max(-1, Math.min(1, ax.x * dr.x + ax.y * dr.y))) * 180 / Math.PI, bv, pv: hyp(q.vx, q.vy), op, tp, lm: Math.max(-99, Math.min(99, lm)), lmg: Math.max(-99, Math.min(99, lmg)), lmf: Math.max(-99, Math.min(99, lmf)), kd, ay: Math.abs(ay), nb, sq: sq.q } };
        B[q.id].force = { type: 'shoot', aim: { x: aim.x, y: aim.y }, err: 0, label: 'Tir imposé' };
        break;
      }
    }
    PF.engine.step(m, PF.ai.think(m));
    const drop = () => { if (cur) { m.ai.brains[cur.q.id].force = null; m.ai.brains[cur.q.id].next = m.tick; cur = null; } };
    if (cur) {
      const k = m.events.find((x) => x.type === 'kick' && x.p === cur.q);
      if (k) { fly = { rec: { ...cur.rec, t: m.tick - cur.t0, out: 'parti', intent: cur.q.intent, v0: hyp(m.ball.vx, m.ball.vy) }, q: cur.q, t0: m.tick }; drop(); }
      else if (m.phase !== 'play' || m.events.some((x) => x.type === 'goal')) drop();
      else if (m.lastTouch && m.lastTouch.team !== cur.q.team && m.lastTouch.lastTouchTick === m.tick) { rows.push({ ...cur.rec, t: m.tick - cur.t0, out: 'perdu' }); drop(); }
      else if (m.tick - cur.t0 > 240) { rows.push({ ...cur.rec, t: 240, out: 'jamais' }); drop(); }
    } else if (fly) {
      const L = m.lastTouch, g = m.events.find((x) => x.type === 'goal'), bb = m.ball;
      if (g) { rows.push({ ...fly.rec, res: g.team === fly.q.team ? 'but' : 'csc' }); fly = null; }
      else if (L && L !== fly.q && L.lastTouchTick === m.tick) { rows.push({ ...fly.rec, res: L.team === fly.q.team ? 'partenaire' : 'contre' }); fly = null; }
      else if (m.phase !== 'play' || m.tick - fly.t0 > 180 || hyp(bb.vx, bb.vy) < 0.4) { rows.push({ ...fly.rec, res: 'a-cote' }); fly = null; }
    }
  }
}
fs.writeFileSync(OUT, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
const c = (f) => rows.filter(f).length;
console.log(`${N} matchs (graines ${S0}–${S0 + N - 1}) : ${rows.length} tirs imposés · partis ${c((r) => r.out === 'parti')} (buts ${c((r) => r.res === 'but')} · contrés ${c((r) => r.res === 'contre')} · à côté ${c((r) => r.res === 'a-cote')}) · perdus avant ${c((r) => r.out === 'perdu')} · jamais partis ${c((r) => r.out === 'jamais')}`);
