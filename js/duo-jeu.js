/* 2 contre 1 et un gardien, joué en direct par le réseau de décision (23 décembre 2026). Aucune simulation, aucun professeur : toutes les 15 images, et à chaque réception, js/choix-reseau.js choisit parmi 55 options d'après les
   positions et les vitesses du moment ; un réseau de geste (conduite, passe ou finition) appuie sur les touches. Gardien et défenseur écrits (js/gardien.js).
   Même partie, image pour image, que outils/decision/duo.js avec DECIDE (contrôle : outils/decision/pareil.js). */
(function () {
  const PF = window.PF, F = PF.F, H = Math.hypot, Z = [0, 0, 0, 0, 0], PAS = 15, LIM = F.PR + F.BR + 0.6, COURSES = [null, 0, 0.8, -0.8, Math.PI], B0 = { x: 0, y: 0 };
  const mul = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  let NET = null; function net() { if (NET || !PF.choixNet) return NET; const lit = ([b, s]) => { const o = Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), q = b === 16 ? new Int16Array(o.buffer) : new Int32Array(o.buffer); return Float64Array.from(q, (v) => v / 1e4); }; NET = { meta: PF.choixNet.meta, couches: PF.choixNet.paquets.map((c) => c.map(lit)) }; return NET; }
  const touche = (m, q) => H(m.ball.x - q.x, m.ball.y - q.y) <= LIM;
  const court = (q, a) => (a === null || (q.x > F.W - 45 && Math.cos(a) > 0) || (Math.abs(q.y) > F.H - 30 && q.y * Math.sin(a) > 0) ? Z : [Math.max(-Math.sin(a), 0), Math.max(Math.sin(a), 0), Math.max(-Math.cos(a), 0), Math.max(Math.cos(a), 0), 0]);
  const cible = (m, d) => ({ x: Math.max(-F.W + 30, Math.min(F.W - 30, m.ball.x + Math.cos(d) * 150)), y: Math.max(-F.H + 30, Math.min(F.H - 30, m.ball.y + Math.sin(d) * 150)) });
  const option = (k, m) => { const a = COURSES[Math.floor(k / 11)], g = k % 11; return g === 0 ? { geste: 'finir', a } : g < 3 ? { geste: 'passer', a, w: g } : { geste: 'conduire', a, B: cible(m, (g - 3) * Math.PI / 4) }; };
  // la situation de départ numéro g : la même que dans outils/decision/duo.js
  function cree(g, style) { const P = PF.profiles, pr = (n) => { const p = { name: n, poste: '', attr: {} }; for (const a of P.ATTRS) p.attr[a.k] = 50; P.setOverall(p, 100); return p; }, adv = (n) => { const q = PF.drills.defenderProfile(100); q.name = n; return q; };
    const R = mul(g * 31 + 5), m = PF.engine.createMatch([[pr('Un'), pr('Deux')], [adv('Gardien'), adv('Défenseur')]], { minutes: 0 }), b = m.ball, [A, O, K, Q] = m.players; let x, y, dx, dy, ox, oy;
    do { const D = 300 + R() * 300, an = (R() - 0.5) * 1.8; x = F.W - Math.cos(an) * D; y = Math.sin(an) * D; const vb = Math.atan2(-y, F.W - x), a = vb + (R() - 0.5) * 1.2, r = 150 + R() * 100; dx = x + Math.cos(a) * r; dy = y + Math.sin(a) * r; oy = y + (R() < 0.5 ? -1 : 1) * (120 + R() * 180); ox = x + (R() - 0.5) * 200; } while (Math.abs(y) > F.H - 40 || Math.abs(dy) > F.H - 25 || Math.abs(oy) > F.H - 30 || ox > F.W - 60);
    const h = Math.atan2(-y, F.W - x) + (R() - 0.5), v = R() < 0.5 ? 0 : R() * 1.8, pose = (q, X, Y) => { q.x = X; q.y = Y; q.vx = q.vy = 0; q.lock = false; }; pose(A, x - Math.cos(h) * 25.5, y - Math.sin(h) * 25.5); pose(O, ox, oy); pose(K, F.W - 12, 0); pose(Q, dx, dy); b.x = x; b.y = y; b.vx = A.vx = Math.cos(h) * v; b.vy = A.vy = Math.sin(h) * v; m.phase = 'play'; m.kickoff = false; m.goalT = 0; m.lastTouch = null;
    m.players.forEach((p, i) => { p.slot = i === 2 ? 0 : 1; }); return { g, m, style: style || 'fonce', c: 0, o: null, t: 0, r: 0, passes: 0, def: Math.round(H(Q.x - b.x, Q.y - b.y)) }; }
  function choisit(J) { const z = PF.choix.choisit(net(), J.m, J.c); J.o = option(z.k, J.m); J.o.note = z.note; }
  // une image ; J.r : 0 le jeu continue, 1 but, −1 ballon perdu, 2 temps écoulé
  function pas(J) { const m = J.m, c = J.c; if (J.r) return; if (J.t % PAS === 0) choisit(J); const o = J.o, A = m.players[c], O = m.players[1 - c], K = m.players[2], Q = m.players[3], W8 = PF.pressionNet;
    const T = o.geste === 'passer' ? (o.w === 2 ? PF.passe.touchesAvec(W8.theta, W8.tailles, m, A, O, Q) : PF.passe.touches(m, A, O, Q)) : o.geste === 'finir' ? PF.finition.touches(m, A, B0, K, Q) : PF.conduite.touches(m, A, o.B, Q), inp = [];
    inp[A.id] = { t: T }; inp[O.id] = { t: court(O, o.a) }; inp[K.id] = { t: PF.gardien.touches(m, K, 1) }; inp[Q.id] = { t: PF.gardien.styles[J.style](m, Q) }; PF.engine.step(m, inp);
    J.r = m.phase === 'goal' ? (m.ball.x > 0 ? 1 : -1) : touche(m, K) || touche(m, Q) ? -1 : 0; if (J.r < 0) J.par = m.phase === 'goal' ? 'but contre son camp' : touche(m, K) ? 'arrêt du gardien' : 'pris par le défenseur';
    if (!J.r && touche(m, O) && H(m.ball.x - A.x, m.ball.y - A.y) > 40) { J.c = 1 - c; if (o.geste === 'passer') J.passes++; choisit(J); }
    J.t++; if (!J.r && J.t >= 900) J.r = 2; }
  PF.duo = { cree, pas, pret: () => !!(PF.choixNet && PF.pressionNet), meta: () => net().meta };
})();
