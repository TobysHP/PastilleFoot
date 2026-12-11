/* Onglet Tir : précision ballon arrêté, tir après conduite, centre en retrait et frappe en une touche,
   contrôle puis tir face au gardien, face-à-face. Tir = frappe pleine puissance (pas de dosage) : le but est de marquer.
   Les joueurs sont pilotés par l'IA de match ; l'exercice ne donne que les intentions. Aucune optimisation ici. */
(function () {
  const PF = window.PF, F = PF.F, Dr = PF.drills, DR = Dr.DRILLS;
  const hyp = Math.hypot, norm = (x, y) => { const l = hyp(x, y) || 1; return { x: x / l, y: y / l }; };
  const core = () => PF.aiCore, W = () => PF.aiParams;
  const brain = (p, seed) => ({ p, action: null, next: 0, seed, view: null, cands: [], role: '' });
  function play(d, br) { const A = core().attrs(br.p), v = core().perceive(d.m, br, A); br.view = v; return core().execute(d.m, br, A, v); }
  const kicked = (m, p) => m.events.some((e) => e.type === 'kick' && e.p === p);
  const touchedNow = (m, p) => m.lastTouch === p && p.lastTouchTick === m.tick;
  const err = (p) => core().gauss() * (1 - p.prof.attr.technique / 100) * 0.35;
  const place = (q, x, y) => { q.x = x; q.y = y; q.vx = 0; q.vy = 0; };
  const copyProf = (name, base) => ({ name, poste: '', attr: { ...base.attr } });
  const keeperProf = (lv) => { const k = Dr.defenderProfile(lv); k.name = 'Gardien'; k.poste = 'Gardien'; return k; };
  const CY = F.GY - 22, CZ = 22;                         // centre des « coins » visés et demi-hauteur de la zone
  const cornerAim = (c) => ({ x: F.W + 20, y: c * CY });
  // coin le plus éloigné du gardien (ou du côté opposé au tireur s'il n'y a pas de gardien)
  const farCorner = (k, shooter) => (k ? (k.y > 0 ? -1 : 1) : (shooter.y > 0 ? -1 : 1));
  // Lecture du but depuis la perception du tireur (position du gardien telle qu'il la voit) : point où le gardien a le plus de retard
  const readGoal = (d, br, from) => { const v = br.view; if (!v) return cornerAim(farCorner(d.keeper, br.p)); const r = PF.aiUtil.shotAim(v, from, br.p.kick); br.shotRead = r; return r.aim; };

  // Suivi d'une frappe : but, arrêt, à côté, trop faible. Renvoie null tant que rien n'est décidé.
  function watchShot(d, keeper) {
    const m = d.m, b = m.ball;
    if (m.events.some((e) => e.type === 'goal' && e.team === 0)) return { goal: true, y: b.y };
    if (keeper && touchedNow(m, keeper)) return { goal: false, why: 'Arrêt du gardien' };
    if (b.x > F.W - F.BR - 2 && Math.abs(b.y) > F.GY) return { goal: false, why: 'À côté du but' };
    if (hyp(b.vx, b.vy) < 0.12 && d.phaseT > 15) return { goal: false, why: d.m.ball.x > F.W - 60 ? 'Poteau ou tir non cadré' : 'Tir trop faible' };
    if (d.phaseT > 240) return { goal: false, why: 'Poteau ou tir non cadré' };
    return null;
  }
  function reset(d) { d.m.phase = 'play'; d.m.events.length = 0; d.trail = []; for (const br of d.brs) br.action = null; }
  function keeperAct(d, inp) { const k = d.keeper; if (!k) return; const br = d.brs[k.id]; br.action = { type: 'keep', label: 'Garde son but' }; inp[k.id] = play(d, br); }
  function drawAim(ctx, d) {
    const br = d.brs && d.brs[0]; if (!br || !br.shotRead || d.phase === 'wait' || d.phase === 'after') return;
    const a = br.shotRead.aim; ctx.strokeStyle = br.shotRead.margin > 0 ? '#7CFC9A' : '#ff8a7a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(a.x - 9, a.y); ctx.lineTo(a.x + 9, a.y); ctx.moveTo(a.x, a.y - 9); ctx.lineTo(a.x, a.y + 9); ctx.stroke();
  }
  function drawGoal(ctx, d, h, lit) {
    for (const c of [-1, 1]) {
      const on = lit === c;
      ctx.fillStyle = on ? 'rgba(255,224,102,.35)' : 'rgba(255,255,255,.08)';
      ctx.fillRect(F.W - 6, c * CY - CZ, 22, 2 * CZ);
      if (on) { ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 2; ctx.strokeRect(F.W - 6, c * CY - CZ, 22, 2 * CZ); }
    }
  }
  function summary(d, n) {
    const rs = d.results, goals = rs.filter((r) => r.goal), corner = rs.filter((r) => r.corner), ts = rs.filter((r) => r.t != null).map((r) => r.t);
    const avgT = ts.length ? ts.reduce((a, b) => a + b, 0) / ts.length : 0, why = {};
    for (const r of rs) if (!r.goal) why[r.why] = (why[r.why] || 0) + 1;
    return { goals: goals.length, corner: corner.length, avgT, why, n };
  }
  const BOX = F.W - 140;                                // ligne de la surface de réparation
  const common = (key, extra) => ({
    pitch: true,
    score(d) {
      const s = summary(d, d.L.shots.length), x = extra.scoreX ? extra.scoreX(d, s) : 0;
      return { time: d.t / 60, whip: 0, lost: 0, touch: 0, miss: s.n - s.goals, stops: 0, ok: d.done && s.goals === s.n && (!extra.needCorner || s.corner === s.n), prog: d.results.length / s.n,
        goals: s.goals, corner: s.corner, avgT: s.avgT, why: s.why, total: 5 * (s.n - s.goals) + s.avgT + x,
        res: `${s.goals}/${s.n} buts` + (extra.needCorner ? ` · ${s.corner}/${s.n} dans le coin visé` : '') + ` · ${extra.tLabel} ${s.avgT.toFixed(2)} s` };
    },
    hud: (d) => { const s = summary(d, d.L.shots.length), last = d.results[d.results.length - 1];
      return { clock: `Ballon ${Math.min(d.rep + 1, s.n)} / ${s.n} · ${s.goals} but${s.goals > 1 ? 's' : ''}` + (extra.needCorner ? ` · ${s.corner} dans le coin` : ''),
        pen: `${extra.tLabel} ${s.avgT.toFixed(2)} s` + (last ? ` · dernier : ${last.goal ? (extra.needCorner && !last.corner ? 'but, hors du coin' : 'but !') : last.why}` : '') }; },
    endText: (d) => DR[key].score(d).res
  });
  // Fin d'un ballon : on laisse l'action se terminer à l'écran (ballon au fond, arrêt, rebond) avant le suivant.
  // Le délai ne compte pas dans les temps mesurés.
  const AFTER = 90;
  function endRep(d, r) { d.results.push(r); d.phase = 'after'; d.phaseT = 0; }
  function afterTick(d) {
    if (d.phase !== 'after') return false;
    if (d.m.phase === 'goal') d.m.phase = 'play';                   // pas de remise en jeu automatique du moteur
    if (d.phaseT >= AFTER) {
      d.rep++; d.phase = 'wait'; d.phaseT = 0;
      if (d.rep >= d.L.shots.length) { d.done = true; d.ok = DR[d.key].score(d).ok; return true; }
      DR[d.key].rep(d); reset(d);
    }
    return true;
  }

  /* ---------- 1. Précision, ballon arrêté ---------- */
  DR.tirPrecision = Object.assign({
    label: 'Précision (ballon arrêté)', timeout: 90,
    desc: 'Ballon arrêté à 100–200 px du but (autour de la surface), un coin s’allume (poteau haut ou bas). Frapper fort dans le coin. 8 ballons, sans gardien.',
    build(rng) {
      const reps = [];
      for (let i = 0; i < 8; i++) { const a = (rng() - 0.5) * 1.5, dist = 100 + rng() * 100; reps.push({ b: { x: F.W - Math.cos(a) * dist, y: Math.max(-F.H + 40, Math.min(F.H - 40, Math.sin(a) * dist)) }, c: rng() < 0.5 ? -1 : 1, off: (rng() - 0.5) * 50 }); }
      return { cones: [], steps: [], shots: reps, start: reps[0].b, info: '8 ballons, 100–200 px' };
    },
    teams: (prof) => [[prof]],
    setup(d) { Object.assign(d, { brs: [brain(d.m.players[0], 1.5)], rep: 0, results: [], phase: 'wait', phaseT: 0 }); DR.tirPrecision.rep(d); },
    rep(d) { const R = d.L.shots[d.rep], p = d.m.players[0], g = norm(F.W - R.b.x, -R.b.y); place(d.m.ball, R.b.x, R.b.y); place(p, R.b.x - g.x * 45 - g.y * R.off, R.b.y - g.y * 45 + g.x * R.off); },
    think(d) {
      const m = d.m, p = m.players[0], br = d.brs[0], R = d.L.shots[d.rep], inp = [];
      if (!R) { br.action = { type: 'support', spot: { x: p.x, y: p.y } }; }
      else if (d.phase === 'aim') { if (!br.action || br.action.type !== 'shoot') br.action = { type: 'shoot', aim: cornerAim(R.c), tw: CZ * 0.8, err: err(br.p), label: 'Tir dans le coin ' + (R.c < 0 ? 'haut' : 'bas') }; }
      else br.action = { type: 'support', spot: { x: p.x, y: p.y }, label: d.phase === 'wait' ? 'Se prépare' : 'Regarde son tir' };
      inp[p.id] = play(d, br); return inp;
    },
    rules(d) {
      const m = d.m, p = m.players[0], R = d.L.shots[d.rep]; if (!R) return; d.phaseT++; if (afterTick(d)) return;
      if (d.phase === 'wait' && d.phaseT > 20) { d.phase = 'aim'; d.phaseT = 0; }
      else if (d.phase === 'aim') { if (kicked(m, p)) { d.kickT = d.phaseT; d.phase = 'shot'; d.phaseT = 0; } else if (d.phaseT > 300) endRep(d, { goal: false, why: 'Frappe jamais jouée', t: null }); }
      else if (d.phase === 'shot') { const s = watchShot(d, null); if (s) endRep(d, { ...s, corner: s.goal && Math.abs(s.y - R.c * CY) <= CZ, t: d.kickT / 60 }); }
    },
    draw(ctx, d, h) { const R = d.L.shots[d.rep]; drawGoal(ctx, d, h, R ? R.c : 0); }
  }, common('tirPrecision', { needCorner: true, tLabel: 'temps de préparation', scoreX: (d, s) => 2 * (s.goals - s.corner) }));

  /* ---------- 2. Tir après conduite ---------- */
  const LINE = F.W - 60;                                // frapper dans la surface, avant cette ligne
  DR.tirConduite = Object.assign({
    label: 'Tir après conduite', timeout: 90,
    desc: 'Départ loin du but avec le ballon : conduire jusque dans la surface et frapper dans le coin allumé avant la ligne pointillée (sans s’arrêter pour se replacer). 6 ballons, sans gardien.',
    build(rng) {
      const reps = []; for (let i = 0; i < 6; i++) reps.push({ s: { x: -150 + rng() * 200, y: (rng() - 0.5) * 340 }, c: rng() < 0.5 ? -1 : 1 });
      return { cones: [], steps: [], shots: reps, start: reps[0].s, info: `6 ballons, ligne de tir à ${F.W - LINE} px du but` };
    },
    teams: (prof) => [[prof]],
    setup(d) { Object.assign(d, { brs: [brain(d.m.players[0], 2.5)], rep: 0, results: [], phase: 'wait', phaseT: 0 }); DR.tirConduite.rep(d); },
    rep(d) { const R = d.L.shots[d.rep], p = d.m.players[0]; place(p, R.s.x - 24, R.s.y); place(d.m.ball, R.s.x, R.s.y); },
    think(d) {
      const m = d.m, b = m.ball, p = m.players[0], br = d.brs[0], R = d.L.shots[d.rep], inp = [];
      if (!R) br.action = { type: 'support', spot: { x: p.x, y: p.y } };
      else if (d.phase === 'carry') { const T = { x: LINE - 20, y: b.y * 0.35 + R.c * 15 }; br.action = { type: 'carry', T, path: [{ x: b.x, y: b.y }, T], label: 'Conduit vers le but' }; }
      else if (d.phase === 'aim') { if (!br.action || br.action.type !== 'shoot') br.action = { type: 'shoot', aim: cornerAim(R.c), tw: CZ * 0.8, err: err(br.p), label: 'Frappe en mouvement' }; }
      else br.action = { type: 'support', spot: { x: p.x, y: p.y }, label: d.phase === 'wait' ? 'Prêt' : 'Regarde son tir' };
      inp[p.id] = play(d, br); return inp;
    },
    rules(d, pb) {
      const m = d.m, b = m.ball, p = m.players[0], R = d.L.shots[d.rep]; if (!R) return; d.phaseT++; if (afterTick(d)) return;
      if (d.phase === 'wait' && d.phaseT > 20) { d.phase = 'carry'; d.phaseT = 0; d.t0 = d.t; }
      // préparer la frappe quand il reste shotPrep images avant la ligne (à la vitesse actuelle du ballon)
      else if (d.phase === 'carry' && (LINE - b.x) / Math.max(0.4, b.vx) < W().shotPrep) { d.phase = 'aim'; }
      if ((d.phase === 'carry' || d.phase === 'aim') && kicked(m, p)) { d.kickT = (d.t - d.t0) / 60; d.phase = 'shot'; d.phaseT = 0; d.late = b.x > LINE; }
      else if ((d.phase === 'carry' || d.phase === 'aim') && b.x > LINE + F.BR) endRep(d, { goal: false, why: 'Frappe après la ligne', t: null });
      else if ((d.phase === 'carry' || d.phase === 'aim') && d.phaseT > 600) endRep(d, { goal: false, why: 'Frappe jamais jouée', t: null });
      else if (d.phase === 'shot') { const s = watchShot(d, null); if (s) endRep(d, { ...s, corner: s.goal && Math.abs(s.y - R.c * CY) <= CZ, t: d.kickT }); }
    },
    draw(ctx, d, h) {
      const R = d.L.shots[d.rep]; drawGoal(ctx, d, h, R ? R.c : 0);
      ctx.strokeStyle = '#ffe066'; ctx.setLineDash([8, 6]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(LINE, -F.H); ctx.lineTo(LINE, F.H); ctx.stroke(); ctx.setLineDash([]);
    }
  }, common('tirConduite', { needCorner: true, tLabel: 'départ → frappe', scoreX: (d, s) => 1.5 * (s.goals - s.corner) }));

  /* ---------- 3. Débordement, centre en retrait, frappe en une touche ---------- */
  // Le passeur déborde sur l'aile puis centre dans la zone devant le but ; l'attaquant LIT la position du passeur
  // pour anticiper où le ballon va tomber (plus le passeur est près de la ligne de but, plus le centre revient en retrait)
  // et frappe en une touche. Un contrôle avant de tirer = raté (« pas en un temps »).
  const ZX0 = F.W - 140, ZX1 = F.W - 55, ZY = 80;           // zone de centre : dans la surface
  const readSpot = (passer, s) => ({ x: Math.max(ZX0 + 20, Math.min(ZX1 - 10, passer.x - W().readBack)), y: s * W().readSide });
  DR.tirCentre = Object.assign({
    label: 'Centre et frappe en une touche', timeout: 120, usesDef: true, defLabel: 'Gardien',
    desc: 'Un partenaire déborde sur l’aile et centre dans la zone devant le but. L’attaquant lit la position du passeur pour anticiper où le ballon va arriver, et frappe en une touche (sans contrôle). 6 ballons, avec gardien.',
    build(rng) {
      const reps = []; for (let i = 0; i < 6; i++) reps.push({ s: i % 2 ? 1 : -1, cx: F.W - 110 - rng() * 170 });
      return { cones: [], steps: [], shots: reps, start: { x: F.W - 480, y: 0 }, info: '6 centres, débordement plus ou moins profond' };
    },
    teams: (prof, o) => [[prof, copyProf('Passeur', prof)], [keeperProf(o.defLevel ?? 60)]],
    setup(d) { const P = d.m.players; d.keeper = P[2]; Object.assign(d, { brs: P.map((q, i) => brain(q, 3.5 + i)), rep: 0, results: [], phase: 'wait', phaseT: 0 }); DR.tirCentre.rep(d); },
    rep(d) { const R = d.L.shots[d.rep], [A, B, K] = d.m.players; place(B, F.W - 540, R.s * (F.H - 55)); place(d.m.ball, F.W - 515, R.s * (F.H - 55)); place(A, F.W - 470, -R.s * 50); place(K, F.W - 16, 0); },
    think(d) {
      const m = d.m, b = m.ball, [A, B] = m.players, R = d.L.shots[d.rep], inp = [], ba = d.brs[0], bb = d.brs[1];
      if (!R) { for (const br of d.brs) { br.action = { type: 'support', spot: { x: br.p.x, y: br.p.y } }; inp[br.p.id] = play(d, br); } return inp; }
      const spot = readSpot(B, R.s);
      if (d.phase === 'wait') { ba.action = { type: 'support', spot: { x: A.x, y: A.y }, label: 'Prêt' }; bb.action = { type: 'support', spot: { x: B.x, y: B.y }, label: 'Prêt' }; }
      else if (d.phase === 'wing') {
        const T = { x: R.cx, y: R.s * (F.H - 55) };
        bb.action = { type: 'carry', T, path: [{ x: b.x, y: b.y }, T], label: 'Déborde' };
        // l'attaquant lit le passeur : il se poste en retrait du point de chute prévu, prêt à attaquer le ballon
        ba.action = { type: 'support', spot: { x: spot.x - W().readWait, y: spot.y }, label: 'Lit le passeur' };
      } else if (d.phase === 'cross') {
        if (!bb.action || bb.action.type !== 'pass') bb.action = { type: 'pass', aim: { x: spot.x, y: spot.y }, tw: 30, vEnd: W().crossVEnd, noInstinct: true, err: err(B), label: 'Centre en retrait' };
        ba.action = { type: 'support', spot: { x: spot.x - W().readWait, y: spot.y }, label: 'Attend le centre' };
      } else if (d.phase === 'flight') {
        bb.action = { type: 'support', spot: { x: B.x, y: B.y }, label: 'Regarde' };
        // reprise : coin opposé au gardien (la lecture du but fine n'aide pas encore ici : frappe moins précise)
        if (!ba.action || ba.action.type !== 'shoot') ba.action = { type: 'shoot', oneTouch: true, aim: cornerAim(farCorner(d.keeper, A)), tw: CZ * 0.8, err: err(A), label: 'Frappe en une touche' };
      } else { bb.action = { type: 'support', spot: { x: B.x, y: B.y } }; ba.action = { type: 'support', spot: { x: A.x, y: A.y }, label: 'Regarde son tir' }; }
      inp[A.id] = play(d, ba); inp[B.id] = play(d, bb); keeperAct(d, inp);
      return inp;
    },
    rules(d) {
      const m = d.m, b = m.ball, [A, B] = m.players, R = d.L.shots[d.rep]; if (!R) return; d.phaseT++; if (afterTick(d)) return;
      if (d.phase === 'wait' && d.phaseT > 20) { d.phase = 'wing'; d.phaseT = 0; }
      else if (d.phase === 'wing') { if (b.x >= R.cx - 25) { d.phase = 'cross'; d.phaseT = 0; } else if (d.phaseT > 500) endRep(d, { goal: false, why: 'Débordement raté', t: null }); }
      else if (d.phase === 'cross') { if (kicked(m, B)) { d.phase = 'flight'; d.phaseT = 0; d.crossT = d.t; } else if (d.phaseT > 300) endRep(d, { goal: false, why: 'Centre jamais joué', t: null }); }
      else if (d.phase === 'flight') {
        if (kicked(m, A)) { d.phase = 'shot'; d.phaseT = 0; d.kickT = (d.t - d.crossT) / 60; }
        else if (touchedNow(m, A)) endRep(d, { goal: false, why: 'Contrôle avant de tirer', t: null });
        else if (touchedNow(m, d.keeper)) endRep(d, { goal: false, why: 'Centre capté par le gardien', t: null });
        else if (hyp(b.vx, b.vy) < 0.1 || d.phaseT > 240 || Math.abs(b.y) > F.H - F.BR - 1) endRep(d, { goal: false, why: 'Centre manqué', t: null });
      } else if (d.phase === 'shot') { const s = watchShot(d, d.keeper); if (s) endRep(d, { ...s, t: d.kickT }); }
    },
    draw(ctx, d, h) {
      drawGoal(ctx, d, h, 0);
      ctx.fillStyle = 'rgba(255,224,102,.08)'; ctx.fillRect(ZX0, -ZY, ZX1 - ZX0, 2 * ZY);
      ctx.strokeStyle = 'rgba(255,224,102,.6)'; ctx.setLineDash([6, 6]); ctx.lineWidth = 2; ctx.strokeRect(ZX0, -ZY, ZX1 - ZX0, 2 * ZY); ctx.setLineDash([]);
      const R = d.L.shots[d.rep];
      if (R && d.phase !== 'shot') { const s = readSpot(d.m.players[1], R.s); ctx.strokeStyle = 'rgba(160,220,255,.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(s.x, s.y, 9, 0, 7); ctx.stroke(); }
    }
  }, common('tirCentre', { tLabel: 'centre → frappe' }));

  /* ---------- 4. Contrôle orienté puis tir face au gardien ---------- */
  DR.controleTir = Object.assign({
    label: 'Contrôle puis tir', timeout: 100, usesDef: true, defLabel: 'Gardien',
    desc: 'Le ballon arrive dans la surface, de côté ou de derrière : contrôle orienté vers le but, puis frappe dans le coin le plus loin du gardien. 6 ballons.',
    build(rng) {
      const reps = [];
      for (let i = 0; i < 6; i++) { const at = { x: F.W - 125 + rng() * 55, y: (rng() - 0.5) * 200 }, af = Math.PI * (0.5 + rng()) * (rng() < 0.5 ? 1 : -1); reps.push({ at, f: { x: at.x + Math.cos(af) * 260, y: Math.max(-F.H + 30, Math.min(F.H - 30, at.y + Math.sin(af) * 260)) } }); }
      return { cones: [], steps: [], shots: reps, start: reps[0].at, info: '6 ballons reçus dans la surface, passe de côté ou de derrière' };
    },
    teams: (prof, o) => [[prof], [keeperProf(o.defLevel ?? 60)]],
    setup(d) { const P = d.m.players; d.keeper = P[1]; Object.assign(d, { brs: P.map((q, i) => brain(q, 4.5 + i)), rep: 0, results: [], phase: 'wait', phaseT: 0 }); DR.controleTir.rep(d); },
    rep(d) { const R = d.L.shots[d.rep], [A, K] = d.m.players; place(A, R.at.x, R.at.y); place(K, F.W - 16, 0); place(d.m.ball, R.f.x, R.f.y); d.feeder = R.f; },
    think(d) {
      const m = d.m, b = m.ball, [A] = m.players, R = d.L.shots[d.rep], br = d.brs[0], inp = [];
      if (!R) br.action = { type: 'support', spot: { x: A.x, y: A.y } };
      else if (d.phase === 'incoming') br.action = { type: 'receive', orient: true, planDir: norm(F.W - A.x, -A.y * 0.5), planLabel: 'le but', label: 'Contrôle orienté vers le but' };
      else if (d.phase === 'onball') { const aim = readGoal(d, br, b); if (!br.action || br.action.type !== 'shoot') br.action = { type: 'shoot', aim, tw: CZ * 0.8, err: err(br.p), label: 'Tir là où le gardien ne peut pas aller' }; else br.action.aim = aim; }
      else br.action = { type: 'support', spot: { x: A.x, y: A.y }, label: d.phase === 'wait' ? 'Prêt' : 'Regarde son tir' };
      inp[A.id] = play(d, br); keeperAct(d, inp); return inp;
    },
    rules(d) {
      const m = d.m, b = m.ball, [A] = m.players, R = d.L.shots[d.rep]; if (!R) return; d.phaseT++; if (afterTick(d)) return;
      if (d.phase === 'wait') { if (d.phaseT > 30) { const to = norm(A.x - b.x, A.y - b.y), v0 = 1.8 + 0.01 * hyp(A.x - b.x, A.y - b.y); b.vx = to.x * v0; b.vy = to.y * v0; d.phase = 'incoming'; d.phaseT = 0; d.trail = []; } }
      else if (d.phase === 'incoming') { if (touchedNow(m, A)) { d.phase = 'onball'; d.phaseT = 0; d.ctrlT = d.t; } else if (d.phaseT > 240) endRep(d, { goal: false, why: 'Ballon jamais contrôlé', t: null }); }
      else if (d.phase === 'onball') { if (kicked(m, A)) { d.phase = 'shot'; d.phaseT = 0; d.kickT = (d.t - d.ctrlT) / 60; } else if (touchedNow(m, d.keeper)) endRep(d, { goal: false, why: 'Ballon pris par le gardien', t: null }); else if (d.phaseT > 300) endRep(d, { goal: false, why: 'Tir jamais joué', t: null }); }
      else if (d.phase === 'shot') { const s = watchShot(d, d.keeper); if (s) endRep(d, { ...s, t: d.kickT }); }
    },
    draw(ctx, d, h) { drawGoal(ctx, d, h, 0); if (d.feeder && d.phase !== 'shot') { ctx.fillStyle = '#9dbaf2'; h.circle(d.feeder.x, d.feeder.y, 9); ctx.fill(); ctx.fillStyle = '#d8e4ff'; ctx.font = '600 11px Rubik, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Passeur', d.feeder.x, d.feeder.y - 14); } }
  }, common('controleTir', { tLabel: 'contrôle → frappe' }));

  /* ---------- 5. Face-à-face avec le gardien ---------- */
  DR.faceAFace = Object.assign({
    label: 'Face-à-face', timeout: 120, usesDef: true, defLabel: 'Gardien',
    desc: 'Départ au milieu de terrain avec le ballon, seul face au gardien : choisir quand frapper et viser le côté le moins couvert. 6 ballons.',
    build(rng) { const reps = []; for (let i = 0; i < 6; i++) reps.push({ s: { x: -40 + rng() * 120, y: (rng() - 0.5) * 260 } }); return { cones: [], steps: [], shots: reps, start: reps[0].s, info: '6 départs du milieu de terrain' }; },
    teams: (prof, o) => [[prof], [keeperProf(o.defLevel ?? 60)]],
    setup(d) { const P = d.m.players; d.keeper = P[1]; Object.assign(d, { brs: P.map((q, i) => brain(q, 5.5 + i)), rep: 0, results: [], phase: 'wait', phaseT: 0 }); DR.faceAFace.rep(d); },
    rep(d) { const R = d.L.shots[d.rep], [A, K] = d.m.players; place(A, R.s.x - 24, R.s.y); place(d.m.ball, R.s.x, R.s.y); place(K, F.W - 16, 0); },
    think(d) {
      const m = d.m, b = m.ball, [A] = m.players, K = d.keeper, R = d.L.shots[d.rep], br = d.brs[0], inp = [];
      if (!R) br.action = { type: 'support', spot: { x: A.x, y: A.y } };
      else if (d.phase === 'carry') { const T = { x: F.W - 120, y: b.y * 0.5 }; br.action = { type: 'carry', T, path: [{ x: b.x, y: b.y }, T], label: 'Attaque le but' }; }
      else if (d.phase === 'aim') { if (!br.action || br.action.type !== 'shoot') br.action = { type: 'shoot', aim: cornerAim(farCorner(K, A)), tw: CZ * 0.8, err: err(br.p), label: 'Frappe côté libre' }; else br.action.aim = cornerAim(farCorner(K, A)); }
      else br.action = { type: 'support', spot: { x: A.x, y: A.y }, label: d.phase === 'wait' ? 'Prêt' : 'Regarde son tir' };
      inp[A.id] = play(d, br); keeperAct(d, inp); return inp;
    },
    rules(d) {
      const m = d.m, b = m.ball, [A] = m.players, K = d.keeper, R = d.L.shots[d.rep]; if (!R) return; d.phaseT++; if (afterTick(d)) return;
      if (d.phase === 'wait' && d.phaseT > 20) { d.phase = 'carry'; d.phaseT = 0; d.t0 = d.t; }
      else if (d.phase === 'carry' && (hyp(F.W - b.x, b.y) < W().ffDist || hyp(K.x - b.x, K.y - b.y) < W().ffKeeper)) d.phase = 'aim';
      if ((d.phase === 'carry' || d.phase === 'aim') && kicked(m, A)) { d.phase = 'shot'; d.phaseT = 0; d.kickT = (d.t - d.t0) / 60; }
      else if ((d.phase === 'carry' || d.phase === 'aim') && touchedNow(m, K)) endRep(d, { goal: false, why: 'Ballon pris par le gardien', t: null });
      else if ((d.phase === 'carry' || d.phase === 'aim') && d.phaseT > 700) endRep(d, { goal: false, why: 'Tir jamais joué', t: null });
      else if (d.phase === 'shot') { const s = watchShot(d, K); if (s) endRep(d, { ...s, t: d.kickT }); }
    },
    draw(ctx, d, h) { drawGoal(ctx, d, h, 0); }
  }, common('faceAFace', { tLabel: 'départ → frappe' }));

  Dr.CATEGORIES.tir = { label: 'Tir', drills: ['tirPrecision', 'tirConduite', 'tirCentre', 'controleTir', 'faceAFace'] };
})();
