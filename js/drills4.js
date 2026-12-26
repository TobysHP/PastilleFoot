/* Exercices de DÉCISION : jeu libre joué par le cerveau du match (PF.ai.think), jusqu'au but. L'exercice place les
   joueurs, fait jouer les adversaires selon un scénario simple et note le résultat ; PF.judge (decision.js) juge les décisions.
   Contient aussi « Conduite face à des adversaires » (Possession) et « Passes en une touche » (Passes). */
(function () {
  const PF = window.PF, F = PF.F, Dr = PF.drills, DR = Dr.DRILLS, J = () => PF.judge;
  const hyp = Math.hypot, core = () => PF.aiCore, norm = (x, y) => { const l = hyp(x, y) || 1; return { x: x / l, y: y / l }; };
  const copyProf = (name, base) => ({ name, poste: '', attr: { ...base.attr } });
  const brain = (p, seed) => ({ p, action: null, next: 0, seed, view: null, cands: [], role: '' });
  const place = (q, x, y) => { q.x = x; q.y = y; q.vx = 0; q.vy = 0; };
  const kicked = (m, p) => m.events.some((e) => e.type === 'kick' && e.p === p);
  const touchedNow = (m, p) => m.lastTouch === p && p.lastTouchTick === m.tick;
  function play(d, br) { const A = core().attrs(br.p), v = core().perceive(d.m, br, A); br.view = v; return core().execute(d.m, br, A, v); }
  function resetHist(m) {                       // téléportation : la mémoire de perception repart des nouvelles positions
    for (let i = 0; i < F.HIST; i++) { const h = m.hist[i], b = m.ball; h[0] = b.x; h[1] = b.y; h[2] = 0; h[3] = 0; for (const q of m.players) { const o = (q.id + 1) * 4; h[o] = q.x; h[o + 1] = q.y; h[o + 2] = 0; h[o + 3] = 0; } }
    m.histN = F.HIST;
  }
  /* ---------- Le cerveau du match joue notre équipe ---------- */
  // Dans les exercices de décision, aucune action n'est imposée à notre équipe : c'est exactement l'IA de match
  // (PF.ai.think) qui joue. L'exercice ne fait que placer les joueurs, scripter les adversaires et juger le résultat.
  // Chaque joueur reçoit un poste dont la position de référence est sa position de départ (comme en match).
  function roleUp(m, slots) {
    const b = m.ball; let i = 0;
    for (const q of m.players) if (q.team === 0) {
      q.slot = slots[i++] ?? 3;
      q.form = [(q.x - b.x * 0.5) / F.W, (q.y - b.y * 0.25) / F.H];
    }
  }
  function teamThink(d, both) {   // both : les adversaires aussi sont joués par le cerveau du match (échelle des supériorités numériques)
    const m = d.m; m.aiTeams = both ? [0, 1] : [0]; m.phase = 'play';
    for (const br of d.brs) if (br.p.team === 0 || both) br.only = null;
    return PF.ai.think(m);
  }
  // Suivi générique de la possession (passes jugées, porteur, réception) ; renvoie un événement ou null.
  function trackPlay(d) {
    const m = d.m, P = m.players, b = m.ball;
    for (const e of m.events) if (e.type === 'kick' && e.p.team === 0) {
      const a = d.brs[e.p.id].action;
      if (e.p.intent === 'pass' && a && a.mate != null) {
        const rcv = P[a.mate], jb = { x: b.x - b.vx, y: b.y - b.vy }, T = a.aim ? { x: a.aim.x, y: a.aim.y } : { x: rcv.x, y: rcv.y };
        const verdict = J().pass(jb, T, rcv, e.p, P, e.p.kick), o = a.opt || {};
        const rec = { from: e.p.id, mate: a.mate, T, src: jb, kind: a.kind || 'pied', oneTouch: !!a.oneTouch, thoughtP: o.P, thoughtM: o.margin, ...verdict, tDec: (d.t - d.t0) / 60, fwd: T.x - jb.x };
        d.passes.push(rec); if (!d.choice) d.choice = rec;
        d.passTo = a.mate;
      } else d.passTo = null;
      d.lastKick = e.p.intent;
    }
    const Lt = m.lastTouch;
    if (Lt && Lt.lastTouchTick === m.tick) {
      if (Lt.team === 1) return { lost: true, why: d.passTo != null ? 'Interceptée' : d.passes.length ? 'Ballon perdu après la réception' : 'Ballon perdu avant la passe' };
      if (d.passTo != null && Lt.id === d.passTo) { if (d.recvT == null) { d.recvT = d.t; d.x0 = b.x; d.firstRecv = Lt.id; } d.carrier = Lt.id; d.passTo = null; return { recv: Lt.id }; }
      if (Lt.id !== d.carrier && d.passTo != null && Lt.id !== d.passes[d.passes.length - 1].from) { d.carrier = Lt.id; d.passTo = null; return { stolen: true }; }
      if (d.passTo == null) d.carrier = Lt.id;
    }
    return null;
  }
  const hasBall = (d) => d.passTo == null && hyp(d.m.players[d.carrier].x - d.m.ball.x, d.m.players[d.carrier].y - d.m.ball.y) < 45;
  function freshRep(d) {
    for (const br of d.brs) { br.action = null; br.next = 0; br.plan = null; br.gg = null; br.passOpts = null; br.carryOpts = null; br.rplan = null; br.dm = null; br.prescan = null; br.optsT = null; br.avCands = null; }
    d.m.ai.pass = null; d.m.ai.teams[0].roles = {}; d.phase = 'play'; d.phaseT = 0; d.t0 = d.t;
    d.carrier = 0; d.passTo = null; d.passes = []; d.choice = null; d.recvT = null; d.firstRecv = null; d.decs = []; d.lastDec = null;
  }
  // Note chaque nouvelle décision du porteur avec le juge (positions réelles)
  function judgeDecision(d) {
    const m = d.m, P = m.players, b = m.ball; if (d.passTo != null) return;
    const me = P[d.carrier], br = d.brs[d.carrier], a = br && br.action; if (!a || me.team !== 0) return;
    if (a.type !== 'pass' && a.type !== 'dribble') return;
    const key = d.carrier + a.type + (a.mate ?? '') + (a.dir ? Math.round(Math.atan2(a.dir.y, a.dir.x) * 6 / Math.PI) : '');
    if (key === d.lastDec) return; d.lastDec = key;
    const A = core().attrs(me), jb = { x: b.x, y: b.y };
    const jr = a.type === 'pass' ? J().pass(jb, a.aim, P[a.mate], me, P, me.kick) : J().carry(jb, a.dir, me, P, PF.aiParams.carryH, PF.aiParams.carryV * (0.8 + 0.2 * A.vitesse));
    d.decs.push({ type: a.type, kind: a.kind, P: a.opt && a.opt.P, open: jr.open, margin: jr.margin, label: a.label });
  }
  const AFTER = 70, NREP = 10, REF100 = { attr: { reaction: 100 } }, REF60 = { attr: { reaction: 60 } };

  /* ======================= Relance (défenseur central) ======================= */
  // Disposition de départ : notre but derrière, le défenseur central a le ballon ; devant lui un milieu et deux latéraux,
  // dont deux sont marqués (serré ou lâche) par un attaquant adverse. L'exercice lui-même est défini plus bas (jeu libre).
  const LINE = 0, NREL = 8, NAMES = ['Milieu', 'Latéral gauche', 'Latéral droit'];
  function layoutRelance(rng) {
    for (let tries = 0; tries < 300; tries++) {
      const j = (k) => (rng() - 0.5) * k;
      const P = { x: -F.W + 140, y: j(60), team: 0, id: 0, acc: 0.11, vx: 0, vy: 0, prof: REF100 };
      const ball = { x: P.x + 24, y: P.y };
      const mates = [
        { x: -F.W + 330 + j(60), y: j(90), team: 0, id: 1, acc: 0.11, vx: 0, vy: 0, prof: REF100 },
        { x: -F.W + 250 + j(70), y: -190 + j(70), team: 0, id: 2, acc: 0.11, vx: 0, vy: 0, prof: REF100 },
        { x: -F.W + 250 + j(70), y: 190 + j(70), team: 0, id: 3, acc: 0.11, vx: 0, vy: 0, prof: REF100 }];
      const free = Math.floor(rng() * 3), defs = [];
      for (let k = 0; k < 3; k++) {
        if (k === free) continue;
        const q = mates[k], tight = rng() < 0.6, b = norm(ball.x - q.x, ball.y - q.y);
        let dx = 0.6 + 0.4 * b.x, dy = 0.4 * b.y; const l = hyp(dx, dy); dx /= l; dy /= l;    // côté de leur but (+x), un peu vers le ballon
        const a = j(0.9), c0 = Math.cos(a), s0 = Math.sin(a), dm = tight ? 30 + rng() * 10 : 62 + rng() * 22;
        const spot = { x: q.x + (dx * c0 - dy * s0) * dm, y: q.y + (dx * s0 + dy * c0) * dm };
        defs.push({ x: spot.x, y: spot.y, team: 1, id: 4 + defs.length, acc: 0.1, vx: 0, vy: 0, prof: REF60, start: { x: spot.x + 70 + rng() * 60, y: spot.y + j(80) }, mark: k, tight });
      }
      const all = [P, ...mates, ...defs];
      if (all.some((o) => Math.abs(o.y) > F.H - 30) || defs.some((d) => all.some((o) => o !== d && hyp(o.x - d.x, o.y - d.y) < 2 * F.PR + 4))) continue;
      const opts = J().passOptions(ball, P, all, 6), nOpen = opts.filter((o) => o.open).length;
      if (nOpen >= 1 && nOpen <= 2) return { P, ball, mates, defs, free, info: defs.map((d) => NAMES[d.mark] + (d.tight ? ' serré' : ' lâche')).join(', ') };
    }
    return null;
  }
  const passColor = (P, a = 1) => `hsla(${Math.round(P * 120)}, 85%, 55%, ${a})`;

  /* ======================= Une seule solution, marquée ======================= */
  // Même relance, mais un seul receveur (milieu ou latéral, au hasard), toujours marqué (serré ou lâche, devant,
  // à côté ou dans son dos). Le défenseur central doit lui donner le ballon de façon qu'il le touche en premier
  // et que la possession reste chez nous : au pied, ou dans l'espace du côté opposé au marqueur.
  const KEEP_T = 90, SPOTS = [{ n: 'Milieu', x: 330, y: 0, jx: 60, jy: 90 }, { n: 'Latéral gauche', x: 250, y: -190, jx: 70, jy: 70 }, { n: 'Latéral droit', x: 250, y: 190, jx: 70, jy: 70 }];
  function layoutOne(rng) {
    for (let tries = 0; tries < 300; tries++) {
      const j = (k) => (rng() - 0.5) * k;
      const P = { x: -F.W + 140, y: j(60), team: 0, id: 0, acc: 0.11, vx: 0, vy: 0, prof: REF100 }, ball = { x: P.x + 24, y: P.y };
      const S = SPOTS[Math.floor(rng() * 3)], q = { x: -F.W + S.x + j(S.jx), y: S.y + j(S.jy), team: 0, id: 1, acc: 0.11, vx: 0, vy: 0, prof: REF100 };
      const tight = rng() < 0.65, b = norm(ball.x - q.x, ball.y - q.y);
      // le marqueur peut être devant (côté de leur but), à côté, ou dans le dos du receveur (côté ballon)
      const a = (rng() - 0.5) * 2 * 2.4, c0 = Math.cos(a), s0 = Math.sin(a), dm = tight ? 28 + rng() * 14 : 55 + rng() * 25;
      const spot = { x: q.x + (c0) * dm, y: q.y + (s0) * dm };
      const def = { x: spot.x, y: spot.y, team: 1, id: 2, acc: 0.1, vx: 0, vy: 0, prof: REF60, start: { x: spot.x + 50 + rng() * 50, y: spot.y + j(60) }, tight };
      if (Math.abs(q.y) > F.H - 40 || Math.abs(def.y) > F.H - 25 || hyp(def.x - P.x, def.y - P.y) < 70 || hyp(def.x - q.x, def.y - q.y) < 2 * F.PR + 4) continue;
      const all = [P, q, def], o = J().passOptions(ball, P, all, 6)[0];
      if (o.open) return { P, ball, mates: [q], defs: [def], name: S.n, tight, footOpen: o.foot.open, info: `${S.n} ${tight ? 'serré' : 'lâche'}` };
    }
    return null;
  }

  /* ======================= 2 contre 1 : passer ou conduire ======================= */
  // Nos deux défenseurs, écartés, devant notre but ; un attaquant adverse en face. Objectif : franchir le milieu de
  // terrain avec le ballon. Le porteur décide en continu entre passes et conduites (même calcul de chance de réussite).
  const STYLES = [
    { k: 'ligne', n: 'sur la ligne de passe' }, { k: 'porteur', n: 'sur le porteur' }, { k: 'milieu', n: 'entre les deux, recule' }];
  function layout21(rng) {
    const j = (k) => (rng() - 0.5) * k, side = rng() < 0.5 ? -1 : 1, w = 110 + rng() * 50;
    const A = { x: -F.W + 190 + j(40), y: side * w + j(30) }, B = { x: -F.W + 190 + j(40), y: -side * w + j(30) };
    const st = STYLES[Math.floor(rng() * 3)];
    const D = st.k === 'porteur' ? { x: A.x + 150 + rng() * 60, y: A.y * 0.7 } : st.k === 'ligne' ? { x: A.x + 90 + rng() * 50, y: (A.y + B.y) / 2 + j(40) } : { x: A.x + 200 + rng() * 60, y: (A.y * 0.4 + B.y * 0.6) / 2 + j(40) };
    return { A, B, D, style: st.k, styleName: st.n, ball: { x: A.x + 24, y: A.y }, info: st.n };
  }
  function decNote(d) {
    const ds = d.decs || []; if (!ds.length) return 'Flèches courtes = conduites, longues = passes ; couleur = chance de réussite estimée par le porteur. Chaque nouvelle décision est notée par le juge.';
    return '<b>Décisions de cette situation :</b> ' + ds.map((x) => `<span style="color:${x.open ? '#7CFC9A' : '#ff6e60'}">${x.label.toLowerCase()} (${x.P != null ? Math.round(x.P * 100) + ' %' : '–'} → ${x.open ? 'ouverte' : 'fermée'})</span>`).join(' · ');
  }

  /* ======================= Conduite face à des adversaires mobiles ======================= */
  // Exécution (pas de décision) : le porteur doit amener le ballon dans une zone cible de l'autre côté du terrain.
  // Adversaires simples et prévisibles : garde-barrière (aller-retour sur une ligne), gardien de zone (sort sur le
  // porteur s'il entre dans son cercle), poursuivant (part en retard et court après le ballon).
  const NCA = 6, ZW = 100, ZH = 130, TYPES = ['barriere', 'zone', 'poursuivant'];
  function layoutCA(rng) {
    const j = (k) => (rng() - 0.5) * k;
    const start = { x: -F.W + 70, y: j(300) }, zone = { x: F.W - 30 - ZW, y: j(280) - ZH / 2, w: ZW, h: ZH };
    const n = 2 + (rng() < 0.6 ? 1 : 0), ops = [];
    for (let i = 0; i < 3; i++) {
      if (i >= n) { ops.push({ type: 'off', x: F.W - 40, y: F.H - 40 }); continue; }
      const type = i === 0 ? 'barriere' : TYPES[Math.floor(rng() * 3)];
      if (type === 'barriere') { const x = -250 + i * 180 + j(120), y1 = -F.H + 50 + rng() * 60, y2 = F.H - 50 - rng() * 60, sp = 1.0 + rng() * 0.7; ops.push({ type, x, y: y1 + rng() * (y2 - y1), y1, y2, sp, dir: rng() < 0.5 ? 1 : -1 }); }
      else if (type === 'zone') { const c = { x: -150 + rng() * 500, y: j(300) }; ops.push({ type, x: c.x, y: c.y, c, R: 70 + rng() * 30 }); }
      else ops.push({ type, x: start.x + 60 + rng() * 120, y: start.y + (rng() < 0.5 ? -1 : 1) * (140 + rng() * 60), delay: 50 + Math.floor(rng() * 60) });
    }
    return { start, ball: { x: start.x + 24, y: start.y }, zone, ops, info: ops.filter((o) => o.type !== 'off').map((o) => ({ barriere: 'barrière', zone: 'zone', poursuivant: 'poursuivant' })[o.type]).join(' + ') };
  }
  const inZone = (z, b) => b.x > z.x && b.x < z.x + z.w && b.y > z.y && b.y < z.y + z.h;
  DR.conduiteAdversaires = {
    label: 'Conduite face à des adversaires', timeout: 120, usesDef: true, defLabel: 'Adversaires',
    desc: 'Le joueur doit amener le ballon dans la zone jaune, de l’autre côté. Trois sortes d’adversaires simples : garde-barrière (aller-retour sur une ligne), gardien de zone (sort sur lui s’il entre dans son cercle), poursuivant (part en retard et court après le ballon). La conduite anticipe leurs mouvements et les contourne. Raté si un adversaire touche le ballon.',
    build(rng) { const sits = []; for (let i = 0; i < NCA; i++) sits.push(layoutCA(rng)); return { cones: [], steps: [], sits, start: sits[0].ball, info: `${NCA} traversées` }; },
    teams: (prof, o) => [[prof], [0, 1, 2].map((i) => { const q = Dr.defenderProfile(o.defLevel ?? 60); q.name = 'Adversaire ' + (i + 1); return q; })],
    setup(d) {
      const m = d.m;
      Object.assign(d, { brs: m.players.map((q, i) => brain(q, 13.1 + i * 3.1)), rep: 0, results: [], phase: 'go', phaseT: 0 });
      m.ai = { teams: [{ roles: {}, phase: 'att' }, { roles: {}, phase: 'def' }], brains: d.brs, pass: null };
      DR.conduiteAdversaires.rep(d);
    },
    rep(d) {
      const m = d.m, L = d.L.sits[d.rep], P = m.players;
      place(P[0], L.start.x, L.start.y); place(m.ball, L.ball.x, L.ball.y);
      L.ops.forEach((o, i) => place(P[1 + i], o.x, o.y));
      d.st = L.ops.map((o) => ({ dir: o.dir || 1, chasing: false }));
      resetHist(m);
      for (const br of d.brs) { br.action = null; br.next = 0; br.mpcPlan = null; br.mpcLast = null; }
      d.phase = 'go'; d.phaseT = 0; d.t0 = d.t; d.minD = 1e9;
    },
    think(d) {
      const m = d.m, P = m.players, inp = [], L = d.L.sits[d.rep], b = m.ball;
      if (!L) { for (const br of d.brs) { br.action = { type: 'support', spot: { x: br.p.x, y: br.p.y } }; inp[br.p.id] = play(d, br); } return inp; }
      const z = L.zone, T = { x: z.x + z.w / 2, y: z.y + z.h / 2 };
      d.brs[0].action = d.phase === 'go' ? { type: 'carry', T, r: 28, label: 'Vers la zone' } : { type: 'support', spot: { x: P[0].x, y: P[0].y }, label: '' };
      inp[0] = play(d, d.brs[0]);
      L.ops.forEach((o, i) => {
        const br = d.brs[1 + i], q = P[1 + i], st = d.st[i];
        if (o.type === 'off' || d.phase !== 'go') br.action = { type: 'support', spot: { x: q.x, y: q.y }, label: '' };
        else if (o.type === 'barriere') {
          if ((st.dir > 0 && q.y > o.y2 - 5) || (st.dir < 0 && q.y < o.y1 + 5)) st.dir = -st.dir;
          br.action = { type: 'support', spot: { x: o.x, y: q.y + st.dir * 60 }, label: 'Garde-barrière' };
          br.speedCap = o.sp;
        } else if (o.type === 'zone') {
          const inC = hyp(b.x - o.c.x, b.y - o.c.y) < o.R + 20, far = hyp(b.x - o.c.x, b.y - o.c.y) > o.R + 90;
          if (inC) st.chasing = true; else if (far) st.chasing = false;
          br.action = st.chasing ? { type: 'chase', tackle: true, label: 'Sort sur le porteur' } : { type: 'support', spot: o.c, label: 'Garde sa zone' };
        } else br.action = d.phaseT >= o.delay ? { type: 'chase', tackle: true, label: 'Poursuit' } : { type: 'support', spot: { x: q.x, y: q.y }, label: 'Attend' };
        const out = play(d, br);
        // garde-barrière : vitesse constante limitée (prévisible)
        if (o.type === 'barriere' && d.phase === 'go') { const v = hyp(q.vx, q.vy); if (v > o.sp) { out.dx = 0; out.dy = 0; } }
        inp[1 + i] = out;
      });
      return inp;
    },
    rules(d) {
      const m = d.m, P = m.players, b = m.ball, L = d.L.sits[d.rep]; if (!L) return;
      d.phaseT++;
      const end = (r) => { d.results.push({ ...r, minD: d.minD, info: L.info }); d.phase = 'after'; d.phaseT = 0; };
      if (d.phase === 'after') { if (d.phaseT >= AFTER) { d.rep++; if (d.rep >= d.L.sits.length) { d.done = true; d.ok = d.results.every((r) => r.ok); } else DR.conduiteAdversaires.rep(d); } return; }
      for (let i = 0; i < 3; i++) if (L.ops[i].type !== 'off') d.minD = Math.min(d.minD, hyp(P[1 + i].x - b.x, P[1 + i].y - b.y) - F.PR - F.BR);
      const Lt = m.lastTouch;
      if (Lt && Lt.lastTouchTick === m.tick && Lt.team === 1) return end({ ok: false, out: 'Ballon touché par un adversaire' });
      if (Math.abs(b.x) > F.W - 2 || Math.abs(b.y) > F.H - 2) return end({ ok: false, out: 'Sortie' });
      if (inZone(L.zone, b) && hyp(P[0].x - b.x, P[0].y - b.y) < 45) return end({ ok: true, out: 'Zone atteinte', t: (d.t - d.t0) / 60 });
      if (d.phaseT > 720) end({ ok: false, out: 'Trop lent' });
    },
    score(d) {
      const rs = d.results, n = d.L.sits.length, ok = rs.filter((r) => r.ok), tm = ok.length ? ok.reduce((s, r) => s + r.t, 0) / ok.length : 0;
      const md = rs.length ? rs.reduce((s, r) => s + Math.max(0, Math.min(80, r.minD)), 0) / rs.length : 0;
      return { time: d.t / 60, whip: 0, lost: rs.length - ok.length, touch: 0, miss: n - ok.length, stops: 0, ok: d.done && ok.length === n, prog: rs.length / n,
        succ: ok.length, n, tm, md, total: tm + 8 * (n - ok.length),
        res: `${ok.length}/${n} zones atteintes · ${tm.toFixed(1)} s en moyenne · distance mini aux adversaires ${md.toFixed(0)} px` };
    },
    hud(d) { const s = DR.conduiteAdversaires.score(d), last = d.results[d.results.length - 1], L = d.L.sits[d.rep];
      return { clock: `Traversée ${Math.min(d.rep + 1, s.n)} / ${s.n} · ${s.succ} réussie${s.succ > 1 ? 's' : ''}`, pen: (L ? L.info : '') + (last ? ` · dernière : ${last.out.toLowerCase()}` : '') }; },
    endText: (d) => DR.conduiteAdversaires.score(d).res,
    draw(ctx, d) {
      const L = d.L.sits[d.rep]; if (!L) return;
      const z = L.zone; ctx.fillStyle = 'rgba(255,224,102,.18)'; ctx.fillRect(z.x, z.y, z.w, z.h); ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 2.5; ctx.strokeRect(z.x, z.y, z.w, z.h);
      for (const o of L.ops) {
        ctx.setLineDash([6, 6]); ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 1.5;
        if (o.type === 'barriere') { ctx.beginPath(); ctx.moveTo(o.x, o.y1); ctx.lineTo(o.x, o.y2); ctx.stroke(); }
        if (o.type === 'zone') { ctx.beginPath(); ctx.arc(o.c.x, o.c.y, o.R, 0, 7); ctx.stroke(); }
        ctx.setLineDash([]);
      }
      // Vecteurs de décision du porteur : 16 directions, couleur = chance de garder le ballon, longueur = note ;
      // jaune = direction choisie ; pointillés = trajectoire prédite des adversaires qui passent
      if (d.phase !== 'go') return;
      for (const q of d.m.players) if (q.team === 1 && hyp(q.vx, q.vy) > 0.5) {   // trajectoire prédite des adversaires qui passent
        ctx.strokeStyle = 'rgba(120,180,255,.6)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x + q.vx * 45, q.y + q.vy * 45); ctx.stroke(); ctx.setLineDash([]);
      }
    },
    // Tableau des directions évaluées (sous le terrain)
    panel(d) {
      const br = d.brs && d.brs[0], cs = br && br.avCands && d.m.tick - br.avT < 30 ? br.avCands : null;
      if (!cs) return { title: 'Ce que voit le porteur', html: '<tbody><tr><td class="muted">Aucun adversaire à portée : il file droit vers la zone.</td></tr></tbody>' };
      const nm = (dir) => { const a = Math.round(Math.atan2(dir.y, dir.x) * 180 / Math.PI); return a === 0 ? 'tout droit' : Math.abs(a) === 180 ? 'en arrière' : `${a > 0 ? 'à droite' : 'à gauche'} ${Math.abs(a)}°`; };
      const rows = cs.slice().sort((x, y) => y.sc - x.sc).slice(0, 10).map((c) => {
        const on = br.avDir && c.dir.x * br.avDir.x + c.dir.y * br.avDir.y > 0.99;
        return `<tr style="${on ? 'background:#ffe0662a;font-weight:700' : ''}"><td style="color:${passColor(c.P)};font-weight:800">${Math.round(c.P * 100)} %</td><td>${nm(c.dir)}</td><td>${Math.round(c.prog * 100)} %</td><td>${c.margin >= 60 ? '—' : Math.round(c.margin) + ' im.'}</td><td>${c.clear >= 99 ? '—' : Math.round(c.clear) + ' px'}</td><td>${c.sc.toFixed(2)}</td><td>${on ? '◀ choisie' : ''}</td></tr>`;
      }).join('');
      return { title: 'Ce que voit le porteur (en direct)', note: 'Garde le ballon = chance que personne ne l’atteigne avant lui. Avance vers la zone = part de la direction qui mène à la cible. Avance sur les poursuivants = images d’avance sur les adversaires qui viennent au ballon (ou immobiles). Écart aux passants = distance minimale aux adversaires qui passent sans venir vers lui.',
        html: '<thead><tr><th>Garde le ballon</th><th>Direction</th><th>Avance vers la zone</th><th>Avance sur les poursuivants</th><th>Écart aux passants</th><th>Note</th><th></th></tr></thead><tbody>' + rows + '</tbody>' };
    }
  };
  Dr.CATEGORIES.possession.drills.push('conduiteAdversaires');

  /* ======================= Passes en une touche ======================= */
  // Exécution : 3 ou 4 joueurs en triangle / losange irrégulier ; le ballon tourne, chacun remet EN UNE TOUCHE au
  // suivant (angles de remise variés). On mesure : passes jouées en une touche, reçues par le bon joueur, rythme.
  const NOT = 12;
  DR.uneTouche = {
    label: 'Passes en une touche', timeout: 90,
    desc: 'Trois ou quatre joueurs en triangle ou en losange irrégulier. Le ballon tourne : chacun remet au suivant en UNE touche, sans contrôler (se placer sur la trajectoire, derrière le ballon par rapport à la passe, doser la frappe avec la vitesse du ballon qui arrive). Mesure : passes en une touche, ballon reçu par le bon joueur, temps par passe.',
    build(rng) {
      const n = rng() < 0.5 ? 3 : 4, rot = rng() * 2 * Math.PI, R0 = 120 + rng() * 60, pts = [];
      for (let i = 0; i < n; i++) { const a = rot + i * 2 * Math.PI / n + (rng() - 0.5) * 0.7, r = R0 * (0.8 + rng() * 0.4); pts.push({ x: Math.cos(a) * r * 1.3, y: Math.sin(a) * r }); }
      const ang = pts.map((p, i) => { const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], u = norm(a.x - p.x, a.y - p.y), w = norm(b.x - p.x, b.y - p.y); return Math.round(Math.acos(Math.max(-1, Math.min(1, u.x * w.x + u.y * w.y))) * 180 / Math.PI); });   // 0° = renvoyer vers le passeur
      return { cones: [], steps: [], pts, n, start: { x: pts[0].x + 20, y: pts[0].y }, info: `${n} joueurs · remises de ${Math.min(...ang)}° à ${Math.max(...ang)}°` };
    },
    teams: (prof, o) => [[prof].concat(Array.from({ length: 3 }, (_, i) => copyProf('Partenaire ' + (i + 1), prof)))],
    setup(d) {
      const m = d.m, L = d.L;
      Object.assign(d, { brs: m.players.map((q, i) => brain(q, 15.7 + i * 2.1)), passes: [], holder: 0, to: null, t0: d.t, cnt: 0, miss: 0 });
      m.ai = { teams: [{ roles: {}, phase: 'att' }, { roles: {}, phase: 'def' }], brains: d.brs, pass: null };
      m.players.forEach((q, i) => { const P0 = L.pts[i] || { x: 0, y: F.H + 100 }; place(q, i < L.n ? P0.x : -F.W + 30 + i * 40, i < L.n ? P0.y : -F.H + 30); });
      const d0 = norm(L.pts[1].x - L.pts[0].x, L.pts[1].y - L.pts[0].y); place(m.ball, L.pts[0].x + d0.x * 24, L.pts[0].y + d0.y * 24);
      resetHist(m);
    },
    think(d) {
      const m = d.m, P = m.players, L = d.L, inp = [], n = L.n, nx = (i) => (i + 1) % n;
      for (let i = 0; i < P.length; i++) {
        const br = d.brs[i], q = P[i];
        if (i >= n || d.done) br.action = { type: 'support', spot: { x: q.x, y: q.y }, label: '' };
        else if (d.to === i) { const j = nx(i); if (!br.action || !br.action.oneTouch) br.action = { type: 'pass', mate: j, aim: { x: L.pts[j].x, y: L.pts[j].y }, oneTouch: true, fixed: true, noInstinct: true, err: core().gauss() * (1 - q.prof.attr.technique / 100) * 0.35, label: 'Remise en une touche' }; }
        else if (d.to == null && d.holder === i) { const j = nx(i); if (!br.action || br.action.type !== 'pass') br.action = { type: 'pass', mate: j, aim: { x: L.pts[j].x, y: L.pts[j].y }, fixed: true, noInstinct: true, err: core().gauss() * (1 - q.prof.attr.technique / 100) * 0.35, label: 'Passe' }; }
        else br.action = { type: 'support', spot: L.pts[i], label: '' };
        inp[i] = play(d, br);
      }
      return inp;
    },
    rules(d) {
      const m = d.m, P = m.players, L = d.L, b = m.ball, n = L.n;
      const kick = m.events.find((e) => e.type === 'kick');
      if (d.to != null) {
        const r = P[d.to];
        if (kick && kick.p === r) {          // remise jouée
          const one = d.cnt === 0, dt = (d.t - d.tArr) / 60;
          d.passes.push({ one, ok: true, dt }); d.brs[d.to].action = null;
          const j = (d.to + 1) % n; d.from = d.to; d.to = j; d.cnt = 0; d.tArr = null; d.brs[j].action = null;
          if (d.passes.length >= NOT) { d.done = true; d.ok = d.passes.every((x) => x.one && x.ok); }
          return;
        }
        if (r.lastTouchTick === m.tick) { if (d.tArr == null) d.tArr = d.t; d.cnt++; }                 // contrôle (touche sans frappe)
        else if (m.lastTouch && m.lastTouch.lastTouchTick === m.tick && m.lastTouch !== r && m.lastTouch !== P[d.from]) { miss(d, 'Ballon touché par un autre joueur'); return; }
        if (d.tArr == null && hyp(b.x - r.x, b.y - r.y) < F.PR + F.BR + 4) d.tArr = d.t;
        const far = hyp(b.x - L.pts[d.to].x, b.y - L.pts[d.to].y);
        if (Math.abs(b.x) > F.W - 2 || Math.abs(b.y) > F.H - 2 || (hyp(b.vx, b.vy) < 0.05 && far > 60) || (d.tArr != null && d.t - d.tArr > 180)) miss(d, 'Ballon perdu');
        return;
      }
      if (kick && kick.p === P[d.holder]) { d.from = d.holder; d.to = (d.holder + 1) % n; d.cnt = 0; d.tArr = null; d.brs[d.to].action = null; }
      function miss(d, why) {
        d.passes.push({ one: false, ok: false, dt: 3, why }); d.miss++;
        // on repart du joueur suivant, ballon au pied
        const j = (d.to + 1) % n; d.holder = d.to; d.to = null; d.cnt = 0;
        const q = P[d.holder], dir = norm(L.pts[j].x - q.x, L.pts[j].y - q.y); place(q, L.pts[d.holder].x, L.pts[d.holder].y); place(b, L.pts[d.holder].x + dir.x * 24, L.pts[d.holder].y + dir.y * 24);
        for (const br of d.brs) br.action = null;
        if (d.passes.length >= NOT) { d.done = true; d.ok = false; }
      }
    },
    score(d) {
      const ps = d.passes, n = NOT, one = ps.filter((x) => x.one).length, ok = ps.filter((x) => x.ok).length, two = ok - one;
      const dts = ps.filter((x) => x.ok), dt = dts.length ? dts.reduce((s, x) => s + x.dt, 0) / dts.length : 0;
      return { time: d.t / 60, whip: 0, lost: n - ok, touch: two, miss: n - one, stops: 0, ok: d.done && one === n, prog: ps.length / n,
        one, two, okN: ok, dt, n, total: d.t / 60 + 3 * (n - ok) + 1.5 * two,
        res: `${one}/${n} remises en une touche · ${two} avec contrôle · ${n - ok} ratées · ${(dt * 1000).toFixed(0)} ms au contact` };
    },
    hud(d) { const s = DR.uneTouche.score(d); return { clock: `Passe ${Math.min(d.passes.length + 1, s.n)} / ${s.n} · ${s.one} en une touche`, pen: d.L.info }; },
    endText: (d) => DR.uneTouche.score(d).res,
    draw(ctx, d) {
      const L = d.L; ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 6]); ctx.beginPath();
      L.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
      for (const p of L.pts) { ctx.strokeStyle = 'rgba(255,224,102,.6)'; ctx.beginPath(); ctx.arc(p.x, p.y, F.PR + 8, 0, 7); ctx.stroke(); }
    }
  };
  Dr.CATEGORIES.passing.drills.push('uneTouche');

  /* ======================= Une touche : remise et déviation ======================= */
  // Geste. Un passeur envoie le ballon ; à la frappe, une porte s'allume, avec un partenaire juste derrière. Le joueur
  // doit y envoyer le ballon en UNE touche. L'angle est mesuré par rapport à « renvoyer d'où vient le ballon » :
  //   remise (10–30°) · déviation (45–90°) · déviation en profondeur (100–140°, on prolonge presque dans le sens du ballon).
  // On note : dans la porte, en une seule touche, à une vitesse jouable — et le résultat par type d'angle.
  const OT_TYPES = [{ k: 'remise', label: 'Remise', a0: 10, a1: 30 }, { k: 'deviation', label: 'Déviation', a0: 45, a1: 90 }, { k: 'profondeur', label: 'Déviation en profondeur', a0: 100, a1: 140 }];
  const OT_N = 9, OT_GATE = 38, OT_VMIN = 1.2, OT_VMAX = 7.5;
  DR.remiseDeviation = {
    label: 'Une touche : remise et déviation', timeout: 120, geste: 'passe',
    desc: 'Un passeur envoie le ballon au joueur ; au moment de la frappe, une porte s’allume avec un partenaire derrière. Il faut y envoyer le ballon en UNE touche, sans contrôle. Trois types, selon l’angle par rapport à la direction d’où vient le ballon : remise (10 à 30°), déviation (45 à 90°), déviation en profondeur (100 à 140°). 9 ballons, plus ou moins appuyés, parfois à aller chercher. Mesure : dans la porte, en une touche, à une vitesse jouable.',
    build(rng) {
      const order = [0, 0, 0, 1, 1, 1, 2, 2, 2]; for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      const reps = order.map((ti) => {
        const T = OT_TYPES[ti], phi = rng() * 2 * Math.PI, dF = 190 + rng() * 80, ang = (T.a0 + rng() * (T.a1 - T.a0)) * (rng() < 0.5 ? -1 : 1), th = phi + ang * Math.PI / 180;
        const feed = { x: Math.cos(phi) * dF * 1.15, y: Math.sin(phi) * dF * 0.85 }, fd = norm(feed.x, feed.y), off = (rng() - 0.5) * 70, dG = 150 + rng() * 40;
        const R = { x: -fd.y * off, y: fd.x * off };                                    // point où le ballon est adressé (parfois à côté du joueur : il doit y aller)
        const gd = { x: Math.cos(th), y: Math.sin(th) }, G = { x: R.x + gd.x * dG, y: R.y + gd.y * dG };
        return { type: T.k, label: T.label, ang: Math.round(Math.abs(ang)), feed, R, G, g1: { x: G.x - gd.y * OT_GATE, y: G.y + gd.x * OT_GATE }, g2: { x: G.x + gd.y * OT_GATE, y: G.y - gd.x * OT_GATE }, tgt: { x: G.x + gd.x * 70, y: G.y + gd.y * 70 }, soft: rng() < 0.5 };
      });
      return { cones: [], steps: [], balls: reps, start: { x: 0, y: 0 }, info: '9 ballons : 3 remises, 3 déviations, 3 en profondeur' };
    },
    teams: (prof) => [[prof, copyProf('Passeur', prof), copyProf('Partenaire', prof)]],
    setup(d) {
      const m = d.m;
      Object.assign(d, { brs: m.players.map((q, i) => brain(q, 21.3 + i * 2.1)), rep: 0, results: [], phase: 'feed', phaseT: 0 });
      m.ai = { teams: [{ roles: {}, phase: 'att' }, { roles: {}, phase: 'def' }], brains: d.brs, pass: null };
      DR.remiseDeviation.rep(d);
    },
    rep(d) {
      const m = d.m, L = d.L.balls[d.rep], P = m.players, fd = norm(L.R.x - L.feed.x, L.R.y - L.feed.y);
      place(P[0], 0, 0); place(P[1], L.feed.x, L.feed.y); place(P[2], L.tgt.x, L.tgt.y); place(m.ball, L.feed.x + fd.x * 24, L.feed.y + fd.y * 24);
      resetHist(m); for (const br of d.brs) { br.action = null; br.next = 0; br.prescan = null; }
      m.ai.pass = null; d.phase = 'feed'; d.phaseT = 0; d.touches = 0; d.tArr = null; d.kickT = null; d.prev = null;
    },
    think(d) {
      const m = d.m, P = m.players, L = d.L.balls[d.rep], inp = [], g = core().gauss, tech = P[0].prof.attr.technique / 100;
      for (let i = 0; i < 3; i++) {
        const br = d.brs[i], q = P[i];
        if (!L || d.phase === 'after') br.action = { type: 'support', spot: { x: q.x, y: q.y }, label: '' };
        else if (i === 1) { if (d.phase === 'feed') { if (!br.action || br.action.type !== 'pass') br.action = { type: 'pass', mate: 0, aim: L.soft ? { x: L.R.x, y: L.R.y } : { x: L.R.x + (L.R.x - L.feed.x) * 0.25, y: L.R.y + (L.R.y - L.feed.y) * 0.25 }, fixed: true, noInstinct: true, err: 0, label: L.soft ? 'Passe douce' : 'Passe appuyée' }; } else br.action = { type: 'support', spot: L.feed, label: '' }; }
        else if (i === 2) br.action = { type: 'support', spot: L.tgt, label: '' };
        else if (d.phase === 'feed') br.action = { type: 'support', spot: { x: 0, y: 0 }, label: 'Attend le ballon' };
        else if (d.phase === 'play' && (!br.action || !br.action.oneTouch)) br.action = { type: 'pass', mate: 2, aim: { x: L.tgt.x, y: L.tgt.y }, oneTouch: true, fixed: true, noInstinct: true, err: g() * (1 - tech) * 0.35, label: L.label + ' en une touche (' + L.ang + '°)' };
        inp[i] = play(d, br);
      }
      return inp;
    },
    rules(d) {
      const m = d.m, P = m.players, L = d.L.balls[d.rep], b = m.ball; if (!L) return;
      d.phaseT++;
      const end = (r) => { d.results.push({ type: L.type, ang: L.ang, soft: L.soft, one: false, gate: false, v: 0, ...r }); d.phase = 'after'; d.phaseT = 0; };
      if (d.phase === 'after') { if (d.phaseT >= 45) { d.rep++; if (d.rep >= d.L.balls.length) { d.done = true; d.ok = d.results.every((r) => r.gate && r.one && r.vok); } else DR.remiseDeviation.rep(d); } return; }
      const kick = m.events.find((e) => e.type === 'kick');
      if (d.phase === 'feed') { if (kick && kick.p === P[1]) { d.phase = 'play'; d.phaseT = 0; d.brs[0].action = null; } else if (d.phaseT > 200) end({ out: 'Pas de ballon' }); return; }
      if (d.phase === 'play') {
        if (kick && kick.p === P[0]) { d.tk = d.phaseT / 60; d.phase = 'fly'; d.phaseT = 0; d.one = d.touches === 0; d.dt = d.tArr != null ? (d.t - d.tArr) / 60 : 0; d.prev = { x: b.x - b.vx, y: b.y - b.vy };
          // écart de direction à la sortie du pied (degrés) : − = pas assez dévié (le ballon repart trop vers d'où il vient), + = trop dévié
          const e = norm(L.G.x - b.x, L.G.y - b.y), a = norm(b.vx, b.vy), fd = norm(L.R.x - L.feed.x, L.R.y - L.feed.y), cr = e.x * a.y - e.y * a.x, sg = Math.sign(e.x * fd.y - e.y * fd.x) || 1;
          d.err = Math.round(Math.atan2(cr, e.x * a.x + e.y * a.y) * 180 / Math.PI * sg); d.v0 = hyp(b.vx, b.vy); }
        else {
          if (P[0].lastTouchTick === m.tick) { d.touches++; if (d.tArr == null) d.tArr = d.t; }
          if (d.tArr == null && hyp(b.x - P[0].x, b.y - P[0].y) < F.PR + F.BR + 4) d.tArr = d.t;
          if (d.phaseT > 260 || (d.phaseT > 40 && hyp(b.vx, b.vy) < 0.05 && hyp(b.x - P[0].x, b.y - P[0].y) > 60)) end({ out: 'Ballon manqué' });
          return;
        }
      }
      // le ballon est parti : passe-t-il dans la porte (segment g1–g2), dans le bon sens ?
      const a = d.prev || b, c = { x: b.x, y: b.y }, x1 = L.g1, x2 = L.g2, den = (c.x - a.x) * (x2.y - x1.y) - (c.y - a.y) * (x2.x - x1.x);
      if (Math.abs(den) > 1e-9) {
        const t = ((x1.x - a.x) * (x2.y - x1.y) - (x1.y - a.y) * (x2.x - x1.x)) / den, u = ((x1.x - a.x) * (c.y - a.y) - (x1.y - a.y) * (c.x - a.x)) / den;
        if (t >= 0 && t <= 1 && u >= 0 && u <= 1) { const v = hyp(b.vx, b.vy); return end({ one: d.one, gate: true, tk: d.tk, err: d.err, v0: d.v0, v, vok: v >= OT_VMIN && v <= OT_VMAX, dt: d.dt, out: !d.one ? 'Dans la porte, mais en deux touches' : v < OT_VMIN ? 'Dans la porte, trop mou' : v > OT_VMAX ? 'Dans la porte, trop fort' : 'Dans la porte, en une touche' }); }
      }
      d.prev = c;
      const far = hyp(b.x - L.R.x, b.y - L.R.y);
      if (far > hyp(L.G.x - L.R.x, L.G.y - L.R.y) + 60 || hyp(b.vx, b.vy) < 0.05 || d.phaseT > 200 || (m.lastTouch && m.lastTouch !== P[0] && m.lastTouch.lastTouchTick === m.tick)) end({ one: d.one, dt: d.dt, tk: d.tk, err: d.err, v0: d.v0, out: 'À côté de la porte' + (Math.abs(d.err) >= 3 ? (d.err < 0 ? ' : pas assez dévié de ' : ' : trop dévié de ') + Math.abs(d.err) + '°' : '') });
    },
    score(d) {
      const rs = d.results, n = d.L.balls.length, good = (r) => r.gate && r.one && r.vok, okN = rs.filter(good).length, gate = rs.filter((r) => r.gate).length, one = rs.filter((r) => r.one).length;
      const by = OT_TYPES.map((T) => { const x = rs.filter((r) => r.type === T.k); return { k: T.k, label: T.label, n: x.length, ok: x.filter(good).length, gate: x.filter((r) => r.gate).length }; });
      // pénalité : 4 par ballon hors de la porte, 2 si deux touches, 1 si mal dosé ; plus 0,5 par seconde entre la passe et la frappe (jouer juste, mais vite)
      const played = rs.filter((r) => r.tk != null), tk = played.length ? played.reduce((s, r) => s + r.tk, 0) / played.length : 0;
      const pen = rs.reduce((s, r) => s + (good(r) ? 0 : r.gate ? (r.one ? 1 : 2) : 4) + (r.tk != null ? 0.5 * r.tk : 0), 0) + (n - rs.length) * 4;
      return { time: d.t / 60, whip: 0, lost: n - gate, touch: rs.filter((r) => r.gate && !r.one).length, miss: n - okN, stops: 0, ok: d.done && okN === n, prog: rs.length / n,
        okN, gate, one, n, by, tk, total: pen,
        res: `${okN}/${n} réussies` + ' · ' + by.map((x) => `${x.label.toLowerCase()} ${x.ok}/${d.L.balls.filter((r) => r.type === x.k).length}`).join(' · ') + (played.length ? ` · frappe ${tk.toFixed(1).replace('.', ',')} s après la passe` : '') };
    },
    hud(d) {
      const s = DR.remiseDeviation.score(d), L = d.L.balls[d.rep], last = d.results[d.results.length - 1];
      return { clock: `Ballon ${Math.min(d.rep + 1, s.n)} / ${s.n} · ${s.okN} réussie${s.okN > 1 ? 's' : ''}`, pen: (L ? `${L.label} à ${L.ang}° · passe ${L.soft ? 'douce' : 'appuyée'}` : '') + (last ? ` · dernière : ${last.out.toLowerCase()}` : '') };
    },
    endText: (d) => DR.remiseDeviation.score(d).res,
    draw(ctx, d) {
      const L = d.L.balls[d.rep]; if (!L) return;
      const lit = d.phase !== 'feed', col = lit ? '#ffe066' : 'rgba(255,255,255,.35)';
      ctx.strokeStyle = col; ctx.lineWidth = lit ? 3 : 1.5; ctx.setLineDash(lit ? [] : [5, 5]); ctx.beginPath(); ctx.moveTo(L.g1.x, L.g1.y); ctx.lineTo(L.g2.x, L.g2.y); ctx.stroke(); ctx.setLineDash([]);
      for (const g of [L.g1, L.g2]) { ctx.fillStyle = lit ? '#ffb347' : 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(g.x, g.y, 7, 0, 7); ctx.fill(); }
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '600 11px Rubik, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(`${L.label} · ${L.ang}°`, L.G.x, L.G.y - 46 * Math.sign(L.G.y - L.R.y || 1) + 4);
    }
  };

  /* ======================= Se rendre disponible (démarquage) ======================= */
  // Le porteur a le ballon, un adversaire le presse et ferme l'axe ; le partenaire part caché dans l'ombre de cet
  // adversaire. Il doit se démarquer pour qu'une passe VERS L'AVANT devienne possible, puis le duo franchit la ligne.
  // Variante : un 2e adversaire suit le partenaire.
  const NDM = 8, DLINE = -F.W + 520;
  // 2 contre 1 : le porteur, un partenaire caché derrière l'adversaire, et quatre façons de défendre (deux situations de chaque) :
  //   agressif : il fonce sur le porteur dès le départ ;   ligne : il monte en fermant la ligne de passe ;
  //   homme    : il reste collé au partenaire, côté ballon ; recule : il temporise, entre les deux, en reculant.
  const DM_STYLES = [{ k: 'agressif', n: 'Presse tout de suite le porteur' }, { k: 'ligne', n: 'Monte en fermant la ligne de passe' }, { k: 'homme', n: 'Reste sur le partenaire' }, { k: 'recule', n: 'Recule et temporise' }];
  function layoutDM(rng, i = 0) {
    const st = DM_STYLES[i % DM_STYLES.length];
    const j = (k) => (rng() - 0.5) * k, A = { x: -F.W + 160, y: j(200) }, D = { x: A.x + 170 + rng() * 60, y: A.y + j(40) };
    const u = norm(D.x - A.x, D.y - A.y), dB = hyp(D.x - A.x, D.y - A.y) + 70 + rng() * 50, B = { x: A.x + u.x * dB + j(20), y: A.y + u.y * dB + j(20) };
    rng(); rng();   // (ancien 2e adversaire, retiré : un seul défenseur)
    if (st.k === 'homme') { D.x = B.x - u.x * 34; D.y = B.y - u.y * 34; }            // collé au partenaire, côté ballon
    else if (st.k === 'recule') { D.x = A.x + 230; D.y = (A.y + B.y) / 2; }
    return { A, B, D, ball: { x: A.x + 24, y: A.y }, style: st.k, info: st.n };
  }
  /* ======================= Passe en course ======================= */
  // Geste. Le joueur conduit le ballon tout droit ; après une distance tirée au sort, un partenaire appelle le ballon (son
  // cercle s'allume), à un angle donné par rapport à la course. Il faut lui donner le ballon SANS S'ARRÊTER.
  //   vers l'avant (10–30°) · en diagonale (40–65°) · sur le côté (75–105°) · en retrait (120–150°)
  // Réussie = arrivée dans le cercle du partenaire, bien dosée, sans s'être arrêté, et frappée dans la seconde qui suit le signal.
  // (Un cercle autour du partenaire et pas une porte fixe : une passe tardive part de plus loin, une porte la ferait rater pour
  //  une question de géométrie ; ici la précision et le retard sont mesurés séparément.)
  const PC_TYPES = [{ k: 'avant', label: 'Vers l’avant', a0: 10, a1: 30 }, { k: 'diagonale', label: 'En diagonale', a0: 40, a1: 65 }, { k: 'cote', label: 'Sur le côté', a0: 75, a1: 105 }, { k: 'retrait', label: 'En retrait', a0: 120, a1: 150 }];
  const PC_ZONE = 38, PC_STOP = 0.3, PC_TMAX = 1;   // rayon du cercle autour du partenaire · « à l'arrêt » = sous 30 % de sa vitesse maximale · délai accepté entre le signal et la frappe (s)
  const pcGood = (r) => r.gate && r.vok && r.run && r.tk <= PC_TMAX;
  DR.passeCourse = {
    label: 'Passe en course', timeout: 150, geste: 'passe',
    desc: 'Le joueur conduit le ballon tout droit. Après une distance tirée au sort, un partenaire appelle le ballon (son cercle s’allume) : il faut le lui donner sans s’arrêter. Quatre types, selon l’angle entre la course et le partenaire au moment du signal : vers l’avant (10 à 30°), en diagonale (40 à 65°), sur le côté (75 à 105°), en retrait (120 à 150°). 12 ballons. Une passe est réussie si le ballon arrive dans le cercle du partenaire, bien dosé, sans que le joueur se soit arrêté (il ne descend pas sous 30 % de sa vitesse maximale), et s’il a frappé dans la seconde qui suit le signal. Le chiffre à regarder : le temps entre le signal et la frappe.',
    build(rng) {
      const order = [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3]; for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      const reps = order.map((ti) => {
        const T = PC_TYPES[ti]; let R;
        for (let k = 0; k < 40; k++) {
          const h = (rng() - 0.5) * 0.6, hd = { x: Math.cos(h), y: Math.sin(h) }, s = { x: -470 + rng() * 200, y: (rng() - 0.5) * 120 }, sig = 90 + rng() * 80;
          const ang = (T.a0 + rng() * (T.a1 - T.a0)) * (rng() < 0.5 ? -1 : 1), dG = 170 + rng() * 50, th = h + ang * Math.PI / 180, gd = { x: Math.cos(th), y: Math.sin(th) };
          const B = { x: s.x + hd.x * sig, y: s.y + hd.y * sig }, tgt = { x: B.x + gd.x * dG, y: B.y + gd.y * dG };
          R = { type: T.k, label: T.label, ang: Math.round(Math.abs(ang)), s, hd, sig, dG, B, tgt, T: { x: s.x + hd.x * (sig + 320), y: s.y + hd.y * (sig + 320) } };
          if (Math.abs(tgt.y) < F.H - 50 && Math.abs(tgt.x) < F.W - 50) break;
        }
        return R;
      });
      return { cones: [], steps: [], balls: reps, start: reps[0].s, info: '12 ballons : 3 vers l’avant, 3 en diagonale, 3 sur le côté, 3 en retrait' };
    },
    teams: (prof) => [[prof, copyProf('Partenaire', prof)]],
    setup(d) {
      const m = d.m;
      Object.assign(d, { brs: m.players.map((q, i) => brain(q, 23.9 + i * 2.1)), rep: 0, results: [], phase: 'wait', phaseT: 0 });
      m.ai = { teams: [{ roles: {}, phase: 'att' }, { roles: {}, phase: 'def' }], brains: d.brs, pass: null };
      DR.passeCourse.rep(d);
    },
    rep(d) {
      const m = d.m, L = d.L.balls[d.rep], P = m.players;
      place(P[0], L.s.x - L.hd.x * 26, L.s.y - L.hd.y * 26); place(P[1], L.tgt.x, L.tgt.y); place(m.ball, L.s.x, L.s.y);
      resetHist(m); for (const br of d.brs) { br.action = null; br.next = 0; br.prescan = null; br.orbit = 0; br.side = 0; br.stuck = 0; }
      m.ai.pass = null; d.phase = 'wait'; d.phaseT = 0; d.meas = null; if (d.trail) d.trail.length = 0;   // (pas de trait entre deux ballons)
    },
    think(d) {
      const m = d.m, P = m.players, b = m.ball, L = d.L.balls[d.rep], inp = [], tech = P[0].prof.attr.technique / 100;
      for (let i = 0; i < 2; i++) {
        const br = d.brs[i], q = P[i];
        if (!L) br.action = { type: 'support', spot: { x: q.x, y: q.y }, label: '' };
        else if (i === 1) br.action = { type: 'support', spot: L.tgt, label: '' };
        else if (d.phase === 'carry') br.action = { type: 'carry', T: L.T, path: [{ x: b.x, y: b.y }, L.T], label: 'Conduit tout droit' };
        else if (d.phase === 'play') { if (!br.action || br.action.type !== 'pass') br.action = { type: 'pass', mate: 1, aim: { x: L.tgt.x, y: L.tgt.y }, fixed: true, noInstinct: true, err: core().gauss() * (1 - tech) * 0.35, label: 'Passe ' + L.label.toLowerCase() + ' (' + L.ang + '°)' }; }
        else br.action = { type: 'support', spot: { x: q.x, y: q.y }, label: d.phase === 'wait' ? 'Prêt' : 'Regarde sa passe' };
        inp[i] = play(d, br);
      }
      return inp;
    },
    rules(d) {
      const m = d.m, P = m.players, p = P[0], L = d.L.balls[d.rep], b = m.ball; if (!L) return;
      d.phaseT++;
      const end = (r) => { d.results.push({ type: L.type, ang: L.ang, gate: false, vok: false, run: false, ...r }); d.phase = 'after'; d.phaseT = 0; };
      if (d.phase === 'after') { if (d.phaseT >= 45) { d.rep++; if (d.rep >= d.L.balls.length) { d.done = true; d.ok = d.results.every(pcGood); } else DR.passeCourse.rep(d); } return; }
      if (d.phase === 'wait') { if (d.phaseT > 20) { d.phase = 'carry'; d.phaseT = 0; } return; }
      const sp = hyp(p.vx, p.vy), vmax = p.acc / (1 - F.PDAMP);
      if (d.phase === 'carry') {                                   // le signal : le ballon a parcouru la distance tirée au sort
        if ((b.x - L.s.x) * L.hd.x + (b.y - L.s.y) * L.hd.y >= L.sig) { d.phase = 'play'; d.phaseT = 0; d.v0 = sp; d.vmin = sp; d.touches = 0; d.inTouch = true; d.brs[0].action = null; }
        else if (d.phaseT > 400) end({ out: 'Ballon jamais amené' });
        return;
      }
      if (d.phase === 'play') {
        d.vmin = Math.min(d.vmin, sp);
        if (kicked(m, p)) {
          d.tk = d.phaseT / 60; d.phase = 'fly'; d.phaseT = 0; d.K = { x: b.x, y: b.y };
          // écart de direction à la sortie du pied (degrés) : − = pas assez tourné (le ballon part trop dans le sens de la course), + = trop tourné
          const e = norm(L.tgt.x - b.x, L.tgt.y - b.y), a = norm(b.vx, b.vy), cr = e.x * a.y - e.y * a.x, sg = -(Math.sign(e.x * L.hd.y - e.y * L.hd.x) || 1);
          d.err = Math.round(Math.atan2(cr, e.x * a.x + e.y * a.y) * 180 / Math.PI * sg);
          d.meas = { tk: d.tk, err: d.err, v0: d.v0 / vmax, vmin: d.vmin / vmax, vk: sp / vmax, run: d.vmin >= PC_STOP * vmax, touches: d.touches };
        } else {
          const tn = touchedNow(m, p); if (tn && !d.inTouch) d.touches++; d.inTouch = tn;      // prises de balle entre le signal et la frappe
          if (d.phaseT > 240) end({ out: 'Passe jamais jouée', vmin: d.vmin / vmax });
          return;
        }
      }
      // le ballon est parti : arrive-t-il dans le cercle du partenaire ?
      if (hyp(b.x - L.tgt.x, b.y - L.tgt.y) <= PC_ZONE) { const v = hyp(b.vx, b.vy), vok = v >= OT_VMIN && v <= OT_VMAX, M = d.meas;
        return end({ ...M, gate: true, v, vok, out: v < OT_VMIN ? 'Reçue, mais trop molle' : v > OT_VMAX ? 'Reçue, mais trop forte' : !M.run ? 'Reçue, mais il s’est arrêté' : M.tk > PC_TMAX ? 'Reçue, mais frappée trop tard' : 'Reçue, dans le rythme' }); }
      if (hyp(b.x - d.K.x, b.y - d.K.y) > hyp(L.tgt.x - d.K.x, L.tgt.y - d.K.y) + 60 || hyp(b.vx, b.vy) < 0.05 || d.phaseT > 240)
        end({ ...d.meas, out: 'À côté du partenaire' + (Math.abs(d.err) >= 3 ? (d.err < 0 ? ' : pas assez tourné de ' : ' : trop tourné de ') + Math.abs(d.err) + '°' : '') });
    },
    score(d) {
      const rs = d.results, n = d.L.balls.length, good = pcGood, okN = rs.filter(good).length, gate = rs.filter((r) => r.gate).length, run = rs.filter((r) => r.run).length;
      const by = PC_TYPES.map((T) => { const x = rs.filter((r) => r.type === T.k); const pl = x.filter((r) => r.tk != null); return { k: T.k, label: T.label, n: x.length, ok: x.filter(good).length, gate: x.filter((r) => r.gate).length, run: x.filter((r) => r.run).length, tk: pl.length ? pl.reduce((s, r) => s + r.tk, 0) / pl.length : null }; });
      const played = rs.filter((r) => r.tk != null), avg = (f) => (played.length ? played.reduce((s, r) => s + f(r), 0) / played.length : 0), tk = avg((r) => r.tk), vmin = avg((r) => r.vmin);
      // pénalité : 4 par ballon qui n'arrive pas (ou jamais joué), 1 si mal dosé, 1 s'il s'est arrêté ; plus 1 par seconde entre le signal et la frappe
      const pen = rs.reduce((s, r) => s + (!r.gate ? 4 : (r.vok ? 0 : 1) + (r.run ? 0 : 1)) + (r.tk != null ? r.tk : 0), 0) + (n - rs.length) * 4;
      return { time: d.t / 60, whip: 0, lost: n - gate, touch: 0, miss: n - okN, stops: played.length - run, ok: d.done && okN === n, prog: rs.length / n,
        okN, gate, run, n, by, tk, vmin, total: pen,
        res: `${okN}/${n} réussies · ${gate} reçues` + (played.length ? ` · frappe ${tk.toFixed(2).replace('.', ',')} s après le signal` : '') + ' · ' + by.map((x) => `${x.label.toLowerCase()} ${x.ok}/${d.L.balls.filter((r) => r.type === x.k).length}` + (x.tk != null ? ` (${x.tk.toFixed(1).replace('.', ',')} s)` : '')).join(' · ') };
    },
    hud(d) {
      const s = DR.passeCourse.score(d), L = d.L.balls[d.rep], last = d.results[d.results.length - 1];
      return { clock: `Ballon ${Math.min(d.rep + 1, s.n)} / ${s.n} · ${s.okN} réussie${s.okN > 1 ? 's' : ''}`, pen: (L ? `${L.label} · ${L.ang}°` : '') + (last ? ` · dernière : ${last.out.toLowerCase()}` + (last.tk != null ? ` (${last.tk.toFixed(2).replace('.', ',')} s)` : '') : '') };
    },
    endText: (d) => DR.passeCourse.score(d).res,
    draw(ctx, d) {
      const L = d.L.balls[d.rep]; if (!L) return;
      const lit = d.phase === 'play' || d.phase === 'fly' || d.phase === 'after', col = lit ? '#ffe066' : 'rgba(255,255,255,.3)';
      ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(L.s.x, L.s.y); ctx.lineTo(L.T.x, L.T.y); ctx.stroke();   // la course
      ctx.strokeStyle = col; ctx.lineWidth = lit ? 3 : 1.5; ctx.setLineDash(lit ? [] : [5, 5]); ctx.beginPath(); ctx.arc(L.tgt.x, L.tgt.y, PC_ZONE, 0, 7); ctx.stroke(); ctx.setLineDash([]);   // le cercle du partenaire
      ctx.fillStyle = lit ? '#ffe066' : 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(L.B.x, L.B.y, 3, 0, 7); ctx.fill();                                                       // là où le signal est donné
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '600 11px Rubik, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(`${L.label} · ${L.ang}°`, L.tgt.x, L.tgt.y + (L.tgt.y > L.B.y ? PC_ZONE + 16 : -PC_ZONE - 8));
    }
  };

  /* ======================= Contrôle en course ======================= */
  // Geste. Le joueur fait un appel tout droit ; un passeur placé sur le côté (ou derrière, en diagonale) le sert : devant lui,
  // dans les pieds, ou un peu DERRIÈRE sa course. Il doit contrôler et continuer vers la porte placée plus loin sur sa course.
  // On mesure le temps perdu par rapport à la même course faite sans ballon, la direction du premier contrôle et la vitesse gardée.
  const CC_TYPES = [{ k: 'devant', label: 'Devant lui', o0: 45, o1: 85 }, { k: 'pieds', label: 'Dans les pieds', o0: -10, o1: 20 }, { k: 'derriere', label: 'Derrière sa course', o0: -85, o1: -45 }];
  const CC_GATE = 70, CC_DG = 220, CC_TMAX = 1;      // demi-largeur de la porte · distance point de rendez-vous → porte · temps perdu accepté (s)
  const ccGood = (r) => r.gate && r.lost <= CC_TMAX;
  DR.controleCourse = {
    label: 'Contrôle en course', timeout: 150, geste: 'controle',
    desc: 'Le joueur fait un appel tout droit. Un passeur placé sur le côté, ou derrière lui en diagonale, le sert : devant lui, dans les pieds, ou un peu derrière sa course. Il doit contrôler sans casser sa course et franchir avec le ballon la porte placée 220 px plus loin. 12 ballons, quatre de chaque. Le chiffre à regarder : le temps perdu par rapport à la même course faite sans ballon. Un contrôle est réussi si la porte est franchie avec moins d’une seconde de perdue.',
    build(rng) {
      const order = [0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2]; for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      const reps = order.map((ti) => {
        const T = CC_TYPES[ti]; let R;
        for (let k = 0; k < 40; k++) {
          const h = (rng() - 0.5) * 0.5, hd = { x: Math.cos(h), y: Math.sin(h) }, M = { x: -150 + rng() * 180, y: (rng() - 0.5) * 140 };   // M : point de rendez-vous prévu
          const side = (60 + rng() * 90) * (rng() < 0.5 ? -1 : 1), dP = 200 + rng() * 60, a = h + side * Math.PI / 180, off = T.o0 + rng() * (T.o1 - T.o0), up = 330 + rng() * 40;
          const Ps = { x: M.x + Math.cos(a) * dP, y: M.y + Math.sin(a) * dP }, aim = { x: M.x + hd.x * off, y: M.y + hd.y * off }, G = { x: M.x + hd.x * CC_DG, y: M.y + hd.y * CC_DG };
          R = { type: T.k, label: T.label, side: Math.round(Math.abs(side)), off: Math.round(off), hd, M, Ps, aim, G, s: { x: M.x - hd.x * up, y: M.y - hd.y * up }, beyond: { x: G.x + hd.x * 120, y: G.y + hd.y * 120 },
            g1: { x: G.x - hd.y * CC_GATE, y: G.y + hd.x * CC_GATE }, g2: { x: G.x + hd.y * CC_GATE, y: G.y - hd.x * CC_GATE } };
          if (Math.abs(Ps.y) < F.H - 30 && Math.abs(Ps.x) < F.W - 30) break;
        }
        return R;
      });
      return { cones: [], steps: [], balls: reps, start: reps[0].s, info: '12 ballons : 4 devant lui, 4 dans les pieds, 4 derrière sa course' };
    },
    teams: (prof) => [[prof, copyProf('Passeur', prof)]],
    setup(d) {
      const m = d.m;
      Object.assign(d, { brs: m.players.map((q, i) => brain(q, 27.3 + i * 2.1)), rep: 0, results: [], phase: 'wait', phaseT: 0 });
      m.ai = { teams: [{ roles: {}, phase: 'att' }, { roles: {}, phase: 'def' }], brains: d.brs, pass: null };
      DR.controleCourse.rep(d);
    },
    rep(d) {
      const m = d.m, L = d.L.balls[d.rep], P = m.players, fd = norm(L.aim.x - L.Ps.x, L.aim.y - L.Ps.y);
      place(P[0], L.s.x, L.s.y); place(P[1], L.Ps.x - fd.x * 24, L.Ps.y - fd.y * 24); place(m.ball, L.Ps.x, L.Ps.y);
      resetHist(m); for (const br of d.brs) { br.action = null; br.next = 0; br.prescan = null; br.rplan = null; br.orbit = 0; br.side = 0; br.stuck = 0; br.orientNow = false; }
      m.ai.pass = null; d.phase = 'wait'; d.phaseT = 0; d.prev = null; d.meas = null; if (d.trail) d.trail.length = 0;
    },
    think(d) {
      const m = d.m, P = m.players, b = m.ball, L = d.L.balls[d.rep], inp = [];
      for (let i = 0; i < 2; i++) {
        const br = d.brs[i], q = P[i];
        if (!L || d.phase === 'after' || d.phase === 'wait') br.action = { type: 'support', spot: { x: q.x, y: q.y }, label: d.phase === 'wait' ? 'Prêt' : '' };
        else if (i === 1) {
          if (d.phase === 'feed') { if (!br.action || br.action.type !== 'pass') br.action = { type: 'pass', mate: 0, aim: { x: L.aim.x, y: L.aim.y }, fixed: true, noInstinct: true, err: 0, label: 'Passe ' + L.label.toLowerCase() }; }
          else br.action = { type: 'support', spot: { x: q.x, y: q.y }, label: '' };
        }
        else if (d.phase === 'run' || d.phase === 'feed') br.action = { type: 'support', spot: L.beyond, label: 'Appel' };
        // comme en match : réception, avec un contrôle orienté dans le sens de sa course
        else if (d.phase === 'flight') { if (!br.action || br.action.type !== 'receive') br.action = { type: 'receive', orient: true, planDir: L.hd, planLabel: 'sa course', noOT: true, label: 'Contrôle dans sa course' }; }
        else br.action = { type: 'carry', T: L.beyond, path: [{ x: b.x, y: b.y }, { x: L.G.x, y: L.G.y }, L.beyond], label: 'Conduit vers la porte' };
        inp[i] = play(d, br);
      }
      return inp;
    },
    rules(d) {
      const m = d.m, P = m.players, p = P[0], L = d.L.balls[d.rep], b = m.ball; if (!L) return;
      d.phaseT++;
      const vmax = p.acc / (1 - F.PDAMP), sp = hyp(p.vx, p.vy), along = (q) => (q.x - L.M.x) * L.hd.x + (q.y - L.M.y) * L.hd.y;
      const end = (r) => { d.results.push({ type: L.type, side: L.side, gate: false, lost: null, ...(d.meas || {}), ...r }); d.phase = 'after'; d.phaseT = 0; };
      if (d.phase === 'after') { if (d.phaseT >= 45) { d.rep++; if (d.rep >= d.L.balls.length) { d.done = true; d.ok = d.results.every(ccGood); } else DR.controleCourse.rep(d); } return; }
      if (d.phase === 'wait') { if (d.phaseT > 20) { d.phase = 'run'; d.phaseT = 0; } return; }
      if (d.phase === 'run') {     // le passeur déclenche quand le ballon mettra autant de temps que le coureur pour arriver au rendez-vous
        const D = hyp(L.aim.x - b.x, L.aim.y - b.y), S = Math.max(0.35 * P[1].kick, Math.min(P[1].kick, 1.6 + (1 - F.BDAMP) * D)), tB = Math.log(Math.max(0.05, 1 - (1 - F.BDAMP) * D / S)) / Math.log(F.BDAMP);
        if (-along(p) <= Math.max(1.2, sp) * (tB + 6)) { d.phase = 'feed'; d.phaseT = 0; }
        return;
      }
      if (d.phase === 'feed') {
        if (kicked(m, P[1])) {      // la passe part : temps de la même course sans ballon, jusqu'à la ligne de la porte
          let x = along(p), v = p.vx * L.hd.x + p.vy * L.hd.y, t = 0; while (x < CC_DG && t < 600) { v = (v + p.acc) * F.PDAMP; x += v; t++; }
          d.phase = 'flight'; d.phaseT = 0; d.tFree = t; d.tKick = d.t; d.meas = { tFree: t / 60 }; d.brs[0].action = null;
        } else if (d.phaseT > 120) end({ out: 'Pas de passe' });
        return;
      }
      if (d.phase === 'flight') {
        if (touchedNow(m, p)) { d.phase = 'carry'; d.phaseT = 0; d.tTouch = d.t; d.vmin = sp; d.meas = { ...d.meas, tTouch: (d.t - d.tKick) / 60, vT: sp / vmax, xT: along(b), dev: null }; d.brs[0].action = null; }
        else if (d.phaseT > 300 || Math.abs(b.x) > F.W - 3 || Math.abs(b.y) > F.H - 3 || (d.phaseT > 60 && hyp(b.vx, b.vy) < 0.05)) end({ out: 'Ballon jamais contrôlé' });
        d.prev = { x: b.x, y: b.y }; return;
      }
      // conduite vers la porte
      d.vmin = Math.min(d.vmin, sp); d.meas.vmin = d.vmin / vmax;
      if (d.phaseT === 10) { const a = norm(b.vx, b.vy); d.meas.dev = Math.round(Math.acos(Math.max(-1, Math.min(1, a.x * L.hd.x + a.y * L.hd.y))) * 180 / Math.PI); }   // direction du ballon 10 images après le premier contact
      const a = d.prev || b, c = { x: b.x, y: b.y }, x1 = L.g1, x2 = L.g2, den = (c.x - a.x) * (x2.y - x1.y) - (c.y - a.y) * (x2.x - x1.x);
      d.prev = c;
      if (Math.abs(den) > 1e-9) {
        const t = ((x1.x - a.x) * (x2.y - x1.y) - (x1.y - a.y) * (x2.x - x1.x)) / den, u = ((x1.x - a.x) * (c.y - a.y) - (x1.y - a.y) * (c.x - a.x)) / den;
        if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
          const lost = (d.t - d.tKick - d.tFree) / 60, near = hyp(b.x - p.x, b.y - p.y) < 60;
          return end(near ? { gate: true, lost, out: lost <= CC_TMAX ? 'Porte franchie dans le rythme' : 'Porte franchie, mais trop de temps perdu' } : { out: 'Ballon parti seul devant' });
        }
      }
      if (along(b) > CC_DG + 20) return end({ out: 'À côté de la porte' });
      if (d.t - d.tKick > 480 || Math.abs(b.x) > F.W - 3 || Math.abs(b.y) > F.H - 3) end({ out: 'Porte jamais atteinte' });
    },
    score(d) {
      const rs = d.results, n = d.L.balls.length, okN = rs.filter(ccGood).length, gate = rs.filter((r) => r.gate).length, done = rs.filter((r) => r.gate);
      const avg = (x, f) => (x.length ? x.reduce((s, r) => s + f(r), 0) / x.length : null), lost = avg(done, (r) => r.lost);
      const by = CC_TYPES.map((T) => { const x = rs.filter((r) => r.type === T.k), g = x.filter((r) => r.gate); return { k: T.k, label: T.label, n: x.length, ok: x.filter(ccGood).length, gate: g.length, lost: avg(g, (r) => r.lost) }; });
      // pénalité : le temps perdu (s) ; 4 par ballon qui ne franchit pas la porte
      const pen = rs.reduce((s, r) => s + (r.gate ? Math.max(0, r.lost) : 4), 0) + (n - rs.length) * 4;
      return { time: d.t / 60, whip: 0, lost: n - gate, touch: 0, miss: n - okN, stops: 0, ok: d.done && okN === n, prog: rs.length / n,
        okN, gate, n, by, lostT: lost, total: pen,
        res: `${okN}/${n} réussis · ${gate} portes franchies` + (lost != null ? ` · ${lost.toFixed(2).replace('.', ',')} s perdue en moyenne` : '') + ' · ' + by.map((x) => `${x.label.toLowerCase()} ${x.ok}/${d.L.balls.filter((r) => r.type === x.k).length}` + (x.lost != null ? ` (${x.lost.toFixed(1).replace('.', ',')} s)` : '')).join(' · ') };
    },
    hud(d) {
      const s = DR.controleCourse.score(d), L = d.L.balls[d.rep], last = d.results[d.results.length - 1];
      return { clock: `Ballon ${Math.min(d.rep + 1, s.n)} / ${s.n} · ${s.okN} réussi${s.okN > 1 ? 's' : ''}`, pen: (L ? `${L.label} · passeur à ${L.side}°` : '') + (last ? ` · dernier : ${last.out.toLowerCase()}` + (last.lost != null ? ` (${last.lost.toFixed(2).replace('.', ',')} s perdue)` : '') : '') };
    },
    endText: (d) => DR.controleCourse.score(d).res,
    draw(ctx, d) {
      const L = d.L.balls[d.rep]; if (!L) return;
      ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(L.s.x, L.s.y); ctx.lineTo(L.beyond.x, L.beyond.y); ctx.stroke(); ctx.setLineDash([]);   // la course
      ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(L.g1.x, L.g1.y); ctx.lineTo(L.g2.x, L.g2.y); ctx.stroke();
      for (const g of [L.g1, L.g2]) { ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(g.x, g.y, 7, 0, 7); ctx.fill(); }
      ctx.strokeStyle = 'rgba(255,224,102,.7)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(L.aim.x - 6, L.aim.y - 6); ctx.lineTo(L.aim.x + 6, L.aim.y + 6); ctx.moveTo(L.aim.x - 6, L.aim.y + 6); ctx.lineTo(L.aim.x + 6, L.aim.y - 6); ctx.stroke();   // là où la passe est adressée
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '600 11px Rubik, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(L.label, L.aim.x, L.aim.y + (L.Ps.y > L.aim.y ? -14 : 22));
    }
  };

  /* ======================= Contrôle d'une passe appuyée ======================= */
  // Geste. Le joueur attend à l'arrêt ; une passe frappée à pleine puissance lui arrive (de près : très vite ; de loin : un peu moins).
  // Un défenseur part du passeur en même temps que le ballon et vient le presser. Il doit contrôler puis donner proprement à un partenaire
  // placé à un angle imposé. On mesure : le temps entre le premier contact et le départ de sa passe, jusqu'où le ballon s'éloigne de lui, et si la passe arrive.
  const CA_ANG = [{ k: 'retour', label: 'Presque en retour', a0: 25, a1: 40 }, { k: 'cote', label: 'Sur le côté', a0: 65, a1: 85 }, { k: 'large', label: 'Côté opposé', a0: 110, a1: 130 }, { k: 'devant', label: 'Dans le prolongement', a0: 150, a1: 170 }];
  const CA_DIST = [{ k: 'pres', label: 'de près', d0: 115, d1: 150 }, { k: 'moyen', label: 'à mi-distance', d0: 185, d1: 220 }, { k: 'loin', label: 'de loin', d0: 270, d1: 305 }];
  const CA = { zone: 38, dT: 200, tmax: 1, vEnd: 5, defSide: 45, sansPose: 0 };   // rayon du cercle autour du partenaire · distance du partenaire · délai accepté (s) · vitesse d'arrivée voulue de sa passe · décalage du défenseur
  const caGood = (r) => r.ok && r.tk <= CA.tmax;
  Dr.CA = CA;
  DR.controleAppuye = {
    label: 'Contrôle d’une passe appuyée', timeout: 120, usesDef: true, defLabel: 'Défenseur', geste: 'controle',
    desc: 'Le joueur attend à l’arrêt. Une passe frappée à pleine puissance lui arrive, de près, à mi-distance ou de loin, et un défenseur part du passeur en même temps que le ballon. Il doit contrôler, puis donner à un partenaire placé à 200 px : presque en retour, sur le côté, du côté opposé ou dans le prolongement. 12 ballons. Les chiffres à regarder : le temps entre son premier contact et le départ de sa passe, et jusqu’où le ballon s’éloigne de lui. Un ballon est réussi si la passe arrive au partenaire en moins d’une seconde.',
    build(rng) {
      const combos = []; for (let a = 0; a < 4; a++) for (let s = 0; s < 3; s++) combos.push([a, s]);
      for (let i = combos.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [combos[i], combos[j]] = [combos[j], combos[i]]; }
      const inF = (q) => Math.abs(q.x) < F.W - 40 && Math.abs(q.y) < F.H - 40;
      const reps = combos.map(([ai, si]) => {
        const TA = CA_ANG[ai], TD = CA_DIST[si]; let L;
        for (let k = 0; k < 200; k++) {
          const R = { x: (rng() - 0.5) * 200, y: (rng() - 0.5) * 100 }, phi = rng() * Math.PI * 2, D = TD.d0 + rng() * (TD.d1 - TD.d0), side = rng() < 0.5 ? -1 : 1, ang = Math.round(TA.a0 + rng() * (TA.a1 - TA.a0));
          const u = { x: Math.cos(phi), y: Math.sin(phi) }, S = { x: R.x + u.x * D, y: R.y + u.y * D }, th = phi + side * ang * Math.PI / 180, T = { x: R.x + Math.cos(th) * CA.dT, y: R.y + Math.sin(th) * CA.dT };
          const perp = { x: -u.y * side, y: u.x * side }, Df = { x: S.x - perp.x * CA.defSide, y: S.y - perp.y * CA.defSide }, off = (rng() - 0.5) * 16;    // défenseur à côté du passeur, du côté opposé au partenaire · passe pas tout à fait dans les pieds
          L = { type: TA.k, label: TA.label, dk: TD.k, dlabel: TD.label, ang, D: Math.round(D), R, S, T, Df, aim: { x: R.x + perp.x * off, y: R.y + perp.y * off } };
          if (inF(S) && inF(T) && inF(Df)) break;
        }
        return L;
      });
      return { cones: [], steps: [], balls: reps, start: reps[0].R, info: '12 ballons : 4 angles de passe × 3 distances de la passe reçue' };
    },
    teams: (prof, o) => [[prof, copyProf('Partenaire', prof)], [Dr.defenderProfile(o.defLevel ?? 100)]],
    setup(d) {
      const m = d.m;
      Object.assign(d, { brs: m.players.map((q, i) => brain(q, 31.7 + i * 2.3)), rep: 0, results: [], phase: 'wait', phaseT: 0 });
      m.ai = { teams: [{ roles: {}, phase: 'att' }, { roles: {}, phase: 'def' }], brains: d.brs, pass: null };
      DR.controleAppuye.rep(d);
    },
    rep(d) {
      const m = d.m, L = d.L.balls[d.rep], P = m.players;
      place(P[0], L.R.x, L.R.y); place(P[1], L.T.x, L.T.y); place(P[2], L.Df.x, L.Df.y); place(m.ball, L.S.x, L.S.y); m.lastTouch = null;
      resetHist(m); for (const br of d.brs) { br.action = null; br.next = 0; br.prescan = null; br.rplan = null; br.orbit = 0; br.side = 0; br.stuck = 0; br.orientNow = false; }
      m.ai.pass = null; d.phase = 'wait'; d.phaseT = 0; d.meas = null; if (d.trail) d.trail.length = 0;
    },
    think(d) {
      const m = d.m, P = m.players, L = d.L.balls[d.rep], inp = [];
      for (let i = 0; i < 3; i++) {
        const br = d.brs[i], q = P[i];
        if (!L || d.phase === 'after' || d.phase === 'wait') br.action = { type: 'support', spot: { x: q.x, y: q.y }, label: d.phase === 'wait' ? 'Prêt' : '' };
        else if (i === 1) br.action = { type: 'support', spot: L.T, label: '' };
        else if (i === 2) br.action = { type: 'chase', tackle: true, label: 'Presse et tacle' };
        // comme en match : réception avec contrôle orienté vers sa prochaine passe, puis la passe
        else if (d.phase === 'flight') { if (!br.action || br.action.type !== 'receive') br.action = { type: 'receive', orient: true, pose: !CA.sansPose, planDir: norm(L.T.x - L.R.x, L.T.y - L.R.y), planLabel: 'Partenaire', noOT: true, label: 'Contrôle posé → Partenaire' }; }
        else if (d.phase === 'ctrl') { if (!br.action || br.action.type !== 'pass') br.action = { type: 'pass', mate: 1, aim: { x: L.T.x, y: L.T.y }, fixed: true, noInstinct: true, vEnd: CA.vEnd, err: 0, label: 'Passe → Partenaire (' + L.ang + '°)' }; }
        else br.action = { type: 'support', spot: { x: q.x, y: q.y }, label: 'Regarde sa passe' };
        inp[q.id] = play(d, br);
      }
      return inp;
    },
    rules(d) {
      const m = d.m, P = m.players, p = P[0], df = P[2], L = d.L.balls[d.rep], b = m.ball; if (!L) return;
      d.phaseT++;
      const end = (r) => { d.results.push({ type: L.type, dk: L.dk, ang: L.ang, ok: false, tk: null, ...(d.meas || {}), ...r }); d.phase = 'after'; d.phaseT = 0; };
      if (d.phase === 'after') { if (d.phaseT >= 45) { d.rep++; if (d.rep >= d.L.balls.length) { d.done = true; d.ok = d.results.every(caGood); } else DR.controleAppuye.rep(d); } return; }
      if (d.phase === 'wait') {
        if (d.phaseT > 20) { const u = norm(L.aim.x - L.S.x, L.aim.y - L.S.y), S = P[1].kick; b.vx = u.x * S; b.vy = u.y * S; d.phase = 'flight'; d.phaseT = 0; d.tKick = d.t; }   // la passe part, à pleine puissance
        return;
      }
      if (m.lastTouch === df && df.lastTouchTick === m.tick) return end({ out: d.phase === 'flight' ? 'Passe coupée avant le contrôle' : d.phase === 'ctrl' ? 'Ballon pris par le défenseur après le contrôle' : 'Sa passe est coupée' });
      if (Math.abs(b.x) > F.W - 3 || Math.abs(b.y) > F.H - 3) return end({ out: 'Ballon sorti' });
      if (d.phase === 'flight') {
        if (touchedNow(m, p)) { d.phase = 'ctrl'; d.phaseT = 0; d.tTouch = d.t; d.meas = { vArr: d.vPrev, far: 0, defAt: Math.round(hyp(df.x - p.x, df.y - p.y)) }; d.brs[0].action = null; }
        else if (d.phaseT > 240) end({ out: 'Ballon jamais contrôlé' });
        d.vPrev = hyp(b.vx, b.vy); return;
      }
      if (d.phase === 'ctrl') {
        d.meas.far = Math.max(d.meas.far, hyp(b.x - p.x, b.y - p.y));
        if (kicked(m, p)) { const u = norm(b.vx, b.vy), w = norm(L.T.x - b.x, L.T.y - b.y); d.meas.tk = (d.t - d.tTouch) / 60; d.meas.v0 = hyp(b.vx, b.vy); d.meas.dev = Math.acos(Math.max(-1, Math.min(1, u.x * w.x + u.y * w.y))) * 180 / Math.PI; d.phase = 'pass'; d.phaseT = 0; }
        else if (d.phaseT > 240) end({ out: 'Passe jamais donnée' });
        return;
      }
      // sa passe est partie : arrive-t-elle au partenaire ?
      if (hyp(b.x - L.T.x, b.y - L.T.y) < CA.zone) return end({ ok: true, out: d.meas.tk <= CA.tmax ? 'Contrôle et passe réussis' : 'Passe réussie, mais trop lente à partir' });
      const along = (b.x - L.R.x) * (L.T.x - L.R.x) + (b.y - L.R.y) * (L.T.y - L.R.y);
      if (along > (CA.dT + CA.zone) * CA.dT || d.phaseT > 200 || hyp(b.vx, b.vy) < 0.05) end({ out: 'Passe à côté du partenaire' });
    },
    score(d) {
      const rs = d.results, n = d.L.balls.length, okN = rs.filter(caGood).length, arr = rs.filter((r) => r.ok), ctl = rs.filter((r) => r.far != null);
      const avg = (x, f) => (x.length ? x.reduce((s, r) => s + f(r), 0) / x.length : null), tk = avg(rs.filter((r) => r.tk != null), (r) => r.tk), far = avg(ctl, (r) => r.far);
      const by = CA_DIST.map((T) => { const x = rs.filter((r) => r.dk === T.k); return { k: T.k, label: T.label, n: x.length, ok: x.filter(caGood).length }; });
      // pénalité : le délai entre le contrôle et la passe (s) ; 4 par ballon perdu ou passe manquée
      const pen = rs.reduce((s, r) => s + (r.ok ? r.tk : 4), 0) + (n - rs.length) * 4;
      return { time: d.t / 60, whip: 0, lost: n - arr.length, touch: 0, miss: n - okN, stops: 0, ok: d.done && okN === n, prog: rs.length / n, okN, n, by, tk, far, total: pen,
        res: `${okN}/${n} réussis · ${arr.length} passes arrivées` + (tk != null ? ` · ${tk.toFixed(2).replace('.', ',')} s entre le contrôle et la passe` : '') + (far != null ? ` · ballon jusqu’à ${Math.round(far)} px du corps` : '') + ' · ' + by.map((x) => `${x.label} ${x.ok}/${d.L.balls.filter((r) => r.dk === x.k).length}`).join(' · ') };
    },
    hud(d) {
      const s = DR.controleAppuye.score(d), L = d.L.balls[d.rep], last = d.results[d.results.length - 1];
      return { clock: `Ballon ${Math.min(d.rep + 1, s.n)} / ${s.n} · ${s.okN} réussi${s.okN > 1 ? 's' : ''}`, pen: (L ? `Passe reçue ${L.dlabel} · à donner ${L.label.toLowerCase()} (${L.ang}°)` : '') + (last ? ` · dernier : ${last.out.toLowerCase()}` + (last.tk != null ? ` (${last.tk.toFixed(2).replace('.', ',')} s)` : '') : '') };
    },
    endText: (d) => DR.controleAppuye.score(d).res,
    draw(ctx, d) {
      const L = d.L.balls[d.rep]; if (!L) return;
      ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(L.S.x, L.S.y); ctx.lineTo(L.R.x, L.R.y); ctx.lineTo(L.T.x, L.T.y); ctx.stroke(); ctx.setLineDash([]);   // la passe reçue, puis la passe à donner
      ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(L.T.x, L.T.y, CA.zone, 0, 7); ctx.stroke();
      ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(L.S.x, L.S.y, 5, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '600 11px Rubik, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Passe appuyée', L.S.x, L.S.y + (L.S.y > L.R.y ? 20 : -12));
    }
  };

  /* ======================= Exercices de décision : jeu libre jusqu'au but ======================= */
  // Notre équipe est jouée par le cerveau du match, sans rien d'imposé ; l'exercice place les joueurs, fait jouer les
  // adversaires de champ selon un scénario simple et ajoute un gardien adverse. Chaque situation dure jusqu'au but,
  // à la perte du ballon ou au temps limite. Récompense (0 → 1,3) : but = 1 + bonus de vitesse ; sinon 0,6 × part du
  // chemin parcouru ballon au pied (mesurée sur la carte de valeur du terrain) ; une perte coûte jusqu'à 0,3, d'autant
  // plus qu'elle a lieu près de notre but.
  const TMAX = 1080, net01 = (pt, s) => PF.aiUtil.net01(pt, s), clamp01 = (x) => Math.max(0, Math.min(1, x));
  function panelCarrier(d) {
    const br = d.brs && d.brs[d.carrier], live = d.phase === 'read' || d.phase === 'play';
    const title = `Ce que voit le porteur (${br ? br.p.prof.name : ''})`;
    const opts = br ? [...(br.passOpts || []), ...(br.carryOpts || [])] : [];
    if (!opts.length || d.passTo != null) return { title, html: '<tbody><tr><td class="muted">' + (d.passTo != null ? 'Passe en cours…' : 'Pas encore d’options.') + '</td></tr></tbody>', note: decNote(d) };
    const a = br.action;
    const rows = opts.slice().sort((x, y) => (y.u ?? -9) - (x.u ?? -9)).slice(0, 10).map((o) => {
      const on = a && ((a.type === 'pass' && o.kind !== 'conduite' && a.aim && hyp(a.aim.x - o.T.x, a.aim.y - o.T.y) < 1) || (a.type === 'dribble' && o.kind === 'conduite' && a.dir === o.dir));
      const how = o.kind === 'conduite' ? 'conduite ' + o.name : (o.kind === 'pied' ? 'passe au pied' : o.kind === 'course' ? 'passe dans la course' : o.kind === 'libre' ? 'passe dans l’espace libre' : 'passe dans l’espace');
      return `<tr style="${on ? 'background:#ffe0662a;font-weight:700' : ''}"><td style="color:${passColor(o.P)};font-weight:800">${Math.round(o.P * 100)} %</td><td>${how}</td><td>${Math.round(o.margin)} im.</td><td>${Math.round((o.free || 0) * 100)} %</td><td>${o.val.toFixed(2)}</td><td>${o.u != null ? o.u.toFixed(2) : '–'}</td><td>${on ? '◀ choisie' : ''}</td></tr>`;
    }).join('');
    return { title, note: decNote(d), html: '<thead><tr><th>Réussite</th><th>Option</th><th>Avance</th><th>Temps libre</th><th>Valeur</th><th>Note</th><th></th></tr></thead><tbody>' + rows + '</tbody>' };
  }
  /* ---------- Ce que le nouveau joueur voit et note (affichage du labo, 13 décembre 2026) ----------
     Uniquement ce qui sert à sa décision : les notes du réseau à sa dernière décision (8 conduites, 19 tirs) et ses entrées. */
  const netFleche = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'];
  const netEtat = (d) => { const q = d.m.players.find((p) => p.team === 0), br = q && d.brs && d.brs[q.id], st = br && br.pn; return st && st.f ? { q, st } : null; };
  function drawNet(ctx, d, h) {
    if ((h && h.aides === false) || d.phase !== 'play' || d.done) return; const e = netEtat(d); if (!e) return;
    const { st } = e, b = d.m.ball, f = st.f, NS = f.shot.length, ND = f.carry.length, PO = PF.policy;
    ctx.save(); ctx.lineCap = 'round'; ctx.font = '600 10px Rubik, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let k = 0; k < ND; k++) {   // les conduites : un rayon par direction, coloré par sa note
      const an = k * 2 * Math.PI / ND, c = Math.cos(an), s = Math.sin(an), on = st.a === NS + k;
      if (on) { ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(b.x + c * 16, b.y + s * 16); ctx.lineTo(b.x + c * 62, b.y + s * 62); ctx.stroke(); }
      ctx.strokeStyle = passColor(f.carry[k], 0.95); ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(b.x + c * 16, b.y + s * 16); ctx.lineTo(b.x + c * 62, b.y + s * 62); ctx.stroke();
      ctx.fillStyle = on ? '#ffe066' : '#fff'; ctx.fillText((f.carry[k] * 100).toFixed(1).replace('.', ','), b.x + c * 78, b.y + s * 78);
    }
    let bs = 0; for (let i = 1; i < NS; i++) if (f.shot[i] > f.shot[bs]) bs = i;
    for (let i = 0; i < NS; i++) { ctx.fillStyle = passColor(f.shot[i], 1); ctx.fillRect(F.W + 3, PO.aimY(i) - 3.5, 9, 7); }   // les tirs : une case par point visé, sur la ligne de but
    const cible = st.a < NS ? st.a : bs, cy = PO.aimY(cible);
    if (st.a < NS) { ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(F.W + 7, cy); ctx.stroke(); }
    ctx.strokeStyle = st.a < NS ? '#ffe066' : '#fff'; ctx.lineWidth = 2; ctx.strokeRect(F.W + 2, cy - 4.5, 11, 9);
    ctx.textAlign = 'right'; ctx.fillStyle = st.a < NS ? '#ffe066' : '#fff'; ctx.fillText((st.a < NS ? 'tir ' : 'meilleur tir ') + (f.shot[cible] * 100).toFixed(1).replace('.', ',') + ' %', F.W - 8, cy + (cy > 0 ? 14 : -14));
    ctx.restore();
  }
  function panelNet(d) {
    const e = netEtat(d), title = 'Ce que le réseau voit et note';
    if (!e || d.phase !== 'play') return { title, html: '<tbody><tr><td class="muted">Pas de décision en cours.</td></tr></tbody>', note: '' };
    const { q, st } = e, f = st.f, NS = f.shot.length, ND = f.carry.length, PO = PF.policy, b = d.m.ball, pc = (x) => (x * 100).toFixed(1).replace('.', ',') + ' %', n1 = (x) => x.toFixed(1).replace('.', ','), n0 = (x) => Math.round(x);
    const gestes = []; for (let k = 0; k < ND; k++) gestes.push({ a: NS + k, v: f.carry[k], nom: `Conduite ${netFleche[Math.round(k * 8 / ND) % 8]} ${Math.round(k * 360 / ND)}°` });
    f.shot.map((v, i) => ({ a: i, v, nom: `Tir vers y = ${PO.aimY(i)}` })).sort((x, y) => y.v - x.v).slice(0, 3).forEach((g) => gestes.push(g));
    if (st.a < NS && !gestes.some((g) => g.a === st.a)) gestes.push({ a: st.a, v: f.shot[st.a], nom: `Tir vers y = ${PO.aimY(st.a)}` });
    gestes.sort((x, y) => y.v - x.v); const top = gestes[0].v;
    const rows = gestes.map((g) => `<tr style="${g.a === st.a ? 'background:#ffe0662a;font-weight:700' : ''}"><td style="color:${passColor(g.v)};font-weight:800">${pc(g.v)}</td><td>${g.nom}</td><td>${g.v === top ? '' : '−' + pc(top - g.v)}</td><td>${g.a === st.a ? '◀ choisi' : ''}</td></tr>`).join('');
    const hj = d.m.horsJeu || {}, autres = d.m.players.filter((p) => p !== q && !hj[p.id]).map((p) => `${p.team === q.team ? 'partenaire' : p.slot === 0 ? 'gardien' : 'défenseur'} à ${n0(p.x - q.x)} ; ${n0(p.y - q.y)} px d'elle, à ${n0(F.W - p.x)} px de la ligne de but, y = ${n0(p.y)}, vitesse ${n1(p.vx)} ; ${n1(p.vy)}`);
    const note = `<b>Ce qu'elle voit</b> (les entrées du réseau, avant mise à l'échelle) : elle est à ${n0(F.W - q.x)} px de la ligne de but, y = ${n0(q.y)}, vitesse ${n1(q.vx)} ; ${n1(q.vy)} px par image · le ballon est à ${n0(b.x - q.x)} ; ${n0(b.y - q.y)} px d'elle, vitesse ${n1(b.vx)} ; ${n1(b.vy)}`
      + (autres.length ? ' · ' + autres.join(' · ') : ' · aucune autre joueur vue') + `.<br><b>Les notes</b> : chance que l'action finisse en but si elle entreprend ce geste, selon le réseau, à sa dernière décision (${d.m.tick - st.t} image${d.m.tick - st.t > 1 ? 's' : ''} plus tôt). Les 8 conduites sont toutes listées, et les 3 tirs les mieux notés sur 19. « Écart » : ce qui sépare ce geste du mieux noté.`;
    return { title, note, html: '<thead><tr><th>Note</th><th>Geste</th><th>Écart</th><th></th></tr></thead><tbody>' + rows + '</tbody>' };
  }
  function freePlay(key, cfg) {
    const TM = cfg.tmax || TMAX;   // durée maximale d'une situation (18 s par défaut)
    const SPD = cfg.speedK ?? 0.3;  // poids de la vitesse dans la récompense d'un but : 1 + SPD × part du temps gagnée
    const D = {
      label: cfg.label, timeout: 200, usesDef: true, defLabel: cfg.defLabel || 'Adversaires', decision: true, pitch: true, toGoal: true, desc: cfg.desc,
      build(rng) { const sits = []; for (let i = 0; i < cfg.n; i++) { let L = null; while (!L) L = cfg.layout(rng, i); sits.push(L); } return { cones: [], steps: [], sits, start: sits[0].ball, info: `${cfg.n} situations` }; },
      teams: (prof, o) => [[prof].concat(cfg.mates.map((n) => copyProf(n, prof))),
        cfg.opps.concat(cfg.noKeeper ? [] : ['Gardien']).map((n) => { const q = Dr.defenderProfile(o.defLevel ?? 60); q.name = n; return q; })],
      setup(d) {
        const m = d.m, opp = m.players.filter((q) => q.team === 1);
        Object.assign(d, { brs: m.players.map((q, i) => brain(q, cfg.seed + i * 2.3)), rep: 0, results: [], phase: 'play', phaseT: 0 });
        m.ai = { teams: [{ roles: {}, phase: 'att' }, { roles: {}, phase: 'def' }], brains: d.brs, pass: null };
        // newPlayer : les attaquantes jouent avec le joueur en possession allumé (possOn), pour qu'on VOIE dans le labo ce qui est mesuré
        if ((cfg.smartKeeper || cfg.newPlayer || cfg.netPlayer) && !m.wt) m.wt = [cfg.netPlayer ? Object.assign(Object.create(PF.aiParams), { netOn: 1, netId: cfg.netId || 0 }) : cfg.newPlayer ? Object.assign(Object.create(PF.aiParams), { possOn: 1 }) : PF.aiParams, Object.assign(Object.create(PF.aiParams), { gkOn: 1 })];   // échelle : le gardien lit les tirs et ferme l'angle (gkOn), même si le match ne l'a pas encore
        d.keeper = cfg.noKeeper ? null : opp[opp.length - 1]; if (d.keeper) d.keeper.slot = 0; opp.filter((q) => q !== d.keeper).forEach((q, i) => { q.slot = 1 + i; });   // noKeeper : exercice sans gardien
        if (cfg.hors) { m.horsJeu = {}; opp.filter((q) => q !== d.keeper).forEach((q) => { m.horsJeu[q.id] = 1; }); }   // adversaires rangées : le réseau du nouveau joueur ne les voit pas
        D.rep(d);
      },
      rep(d) {
        const m = d.m, L = d.L.sits[d.rep];
        cfg.place(d, L); if (d.keeper) place(d.keeper, F.W - 35, 0);
        roleUp(m, cfg.slots); resetHist(m); freshRep(d);
        d.start = d.best = net01(m.ball, 1); d.bumps = 0; d.bumpT = -99; d.shots = 0; d.lastKick = null; d.tAvail = null;
      },
      think(d) {
        const m = d.m, L = d.L.sits[d.rep], inp = teamThink(d, cfg.oppBrain), idle = !L || d.phase === 'after';
        if (d.keeper) { const kb = d.brs[d.keeper.id]; kb.action = { type: 'keep', label: 'Garde son but' }; inp[d.keeper.id] = play(d, kb); }
        if (cfg.oppBrain) { if (idle) for (const q of m.players) if (q.team === 1 && q !== d.keeper) { const br = d.brs[q.id]; br.action = { type: 'support', spot: { x: q.x, y: q.y }, label: '' }; inp[q.id] = play(d, br); } return inp; }   // adversaires = cerveau du match
        if (cfg.frozen) { for (const q of m.players) if (q.team === 1 && q !== d.keeper) inp[q.id] = { dx: 0, dy: 0, k: false }; return inp; }   // adversaires immobiles : rien à calculer pour eux
        if (!idle) cfg.opp(d, L);
        for (const q of m.players) if (q.team === 1 && q !== d.keeper) { const br = d.brs[q.id]; if (idle) br.action = { type: 'support', spot: { x: q.x, y: q.y }, label: '' }; inp[q.id] = play(d, br); }
        return inp;
      },
      rules(d) {
        const m = d.m, b = m.ball, L = d.L.sits[d.rep]; if (!L) return;
        d.phaseT++;
        if (d.phase === 'after') { if (d.phaseT >= AFTER) { d.rep++; if (d.rep >= d.L.sits.length) { d.done = true; d.ok = d.results.every((r) => r.goal); } else D.rep(d); } return; }
        const end = (r) => {
          const c = d.choice || {}, prog = clamp01((d.best - d.start) / Math.max(0.05, 1 - d.start));
          const rew = (r.goal ? 1 + SPD * (1 - d.phaseT / TM) : 0.6 * prog - (r.lost ? 0.3 * net01(b, -1) : 0)) - (cfg.bumpK || 0) * d.bumps;
          d.results.push({ ...c, open: !!c.open, noPass: !d.choice, recv: d.firstRecv != null && d.firstRecv === c.mate, passes: d.passes.length, nFwd: d.passes.filter((x) => x.fwd > 10).length,
            decs: d.decs, shots: d.shots, bumps: d.bumps, prog, rew, t: d.phaseT / 60, tAvail: d.tAvail, info: L.info, style: L.style, goal: false, lost: false, ...r, ok: !!r.goal, adv: !!r.goal, kept: !!r.goal });
          d.phase = 'after'; d.phaseT = 0;
        };
        for (const e of m.events) {
          if (e.type === 'goal') return end(e.team === 0 ? { goal: true, out: 'But' } : { lost: true, out: 'But contre son camp' });
          if (e.type === 'kick' && e.p.team === 0 && e.p.intent === 'shoot') d.shots++;
        }
        // contact du corps avec un adversaire (compté une fois par contact) : pénalisé si l'exercice le demande (bumpK)
        if (cfg.bumpK) { const c = m.players[d.carrier]; let hit = false; for (const q of m.players) if (q.team === 1 && q !== d.keeper && hyp(q.x - c.x, q.y - c.y) < c.r + q.r + 1.5) { hit = true; break; } if (hit && d.phaseT - d.bumpT > 30) d.bumps++; if (hit) d.bumpT = d.phaseT; }
        if (cfg.tick) cfg.tick(d, L);
        const ev = trackPlay(d); judgeDecision(d);
        if (hasBall(d)) d.best = Math.max(d.best, net01(b, 1));
        if (ev && ev.lost) return end({ lost: true, out: m.lastTouch === d.keeper ? 'Tir arrêté par le gardien' : d.lastKick === 'shoot' ? 'Tir contré' : ev.why });
        if (d.phaseT > TM) end({ out: 'Temps écoulé' });
      },
      score(d) {
        const rs = d.results, n = d.L.sits.length, g = rs.filter((r) => r.goal), goals = g.length, lostN = rs.filter((r) => r.lost).length;
        const rew = rs.reduce((s, r) => s + r.rew, 0), pm = rs.length ? rs.reduce((s, r) => s + (r.goal ? 1 : r.prog), 0) / rs.length : 0, tG = goals ? g.reduce((s, r) => s + r.t, 0) / goals : 0;
        const decs = rs.flatMap((r) => r.decs || []), dOpen = decs.filter((x) => x.open).length, passes = rs.reduce((s, r) => s + r.passes, 0), shots = rs.reduce((s, r) => s + r.shots, 0);
        return { time: d.t / 60, whip: 0, lost: lostN, touch: 0, miss: n - goals, stops: 0, ok: d.done && goals === n, prog: rs.length / n,
          goals, succ: goals, n, lostN, progMoy: pm, tG, shots, decN: decs.length, decOpen: dOpen, passes,
          open: rs.filter((r) => r.open).length, recv: rs.filter((r) => r.recv).length, adv: goals,
          bumps: rs.reduce((s, r) => s + (r.bumps || 0), 0), total: 10 * ((1 + SPD) * n - rew) / n,
          res: `${goals}/${n} buts` + (goals ? ` (en ${tG.toFixed(1)} s)` : '') + ` · ${shots} tirs · ${Math.round(pm * 100)} % du chemin vers le but · ${lostN} pertes` + (cfg.bumpK ? ` · ${rs.reduce((s, r) => s + (r.bumps || 0), 0)} contacts` : '') };
      },
      hud(d) {
        const s = D.score(d), last = d.results[d.results.length - 1], L = d.L.sits[d.rep];
        return { clock: `Situation ${Math.min(d.rep + 1, s.n)} / ${s.n} · ${s.goals} but${s.goals > 1 ? 's' : ''}`,
          pen: (L ? L.info : '') + (last ? ` · dernière : ${last.out.toLowerCase()} (${Math.round((last.goal ? 1 : last.prog) * 100)} % du chemin)` : '') + (d.phase === 'play' ? ` · ${(Math.max(0, TM - d.phaseT) / 60).toFixed(0)} s` : '') };
      },
      endText: (d) => D.score(d).res,
      panel: cfg.netPlayer ? panelNet : panelCarrier, sansAides: !!cfg.netPlayer,   // nouveau joueur : on n'affiche que ce que le réseau voit et note, pas les aides de l'ancien joueur
      draw(ctx, d, h) { if (cfg.netPlayer) drawNet(ctx, d, h); if (cfg.draw) cfg.draw(ctx, d, h); }
    };
    return D;
  }
  const chaseOr = (d, br, press, spot, label) => { br.action = press ? { type: 'chase', tackle: true, label: 'Presse' } : { type: 'support', spot, label }; };

  DR.relance = freePlay('relance', {
    label: 'Relance du défenseur central', defLabel: 'Attaquants adverses', n: NREL, seed: 8.3, layout: layoutRelance, mates: NAMES.concat(['Attaquant']), opps: ['Attaquant 1', 'Attaquant 2', 'Défenseur'], slots: [1, 3, 2, 4, 5],
    desc: 'Jeu libre, cerveau du match, jusqu’au but. Le défenseur central a le ballon devant son but, un milieu et deux latéraux devant lui, un attaquant en pointe marqué par un défenseur ; deux attaquants adverses marquent deux des trois joueurs proches (serré ou lâche), puis pressent. Rien n’est imposé à nos cinq joueurs. La situation dure jusqu’au but, à la perte du ballon ou 18 s. Plus on marque vite, mieux c’est ; sans but, on compte le chemin parcouru vers le but ; perdre le ballon près de son but coûte cher.',
    place(d, L) { const P = d.m.players; place(P[0], L.P.x, L.P.y); place(d.m.ball, L.ball.x, L.ball.y); for (let i = 0; i < 3; i++) place(P[1 + i], L.mates[i].x, L.mates[i].y); for (let k = 0; k < 2; k++) place(P[5 + k], L.defs[k].start.x, L.defs[k].start.y);
      const ay = ((d.rep * 37 + d.seed) % 5 - 2) * 55; place(P[4], 40, ay); place(P[7], 85, ay * 0.8); },   // l'attaquant en pointe et son défenseur (côté but)
    opp(d, L) {
      const m = d.m, P = m.players;
      { const br = d.brs[7], at = P[4]; chaseOr(d, br, d.passTo === 4 || d.carrier === 4 || hyp(m.ball.x - br.p.x, m.ball.y - br.p.y) < 60, { x: at.x + 40, y: at.y * 0.85 }, 'Marque l’attaquant'); }
      for (let k = 0; k < 2; k++) {   // chaque attaquant suit « son » joueur (même décalage qu'au départ) ; il presse quand le ballon arrive près de lui ou sur son joueur
        const br = d.brs[5 + k], dk = L.defs[k], mk = P[1 + dk.mark], m0 = L.mates[dk.mark];
        chaseOr(d, br, d.passTo === mk.id || (d.carrier === mk.id && d.passes.length) || hyp(m.ball.x - br.p.x, m.ball.y - br.p.y) < 60, { x: mk.x + dk.x - m0.x, y: mk.y + dk.y - m0.y }, dk.tight ? 'Marquage serré' : 'Marquage lâche');
      }
    }
  });
  DR.uneSolution = freePlay('uneSolution', {
    label: 'Une seule solution, marquée', defLabel: 'Attaquant adverse', n: NREL, seed: 9.7, layout: layoutOne, mates: ['Receveur'], opps: ['Attaquant'], slots: [1, 3],
    desc: 'Jeu libre, cerveau du match, jusqu’au but. Le défenseur central n’a qu’un partenaire, toujours marqué (serré ou lâche) ; le marqueur presse dès que le ballon part. Rien n’est imposé. La situation dure jusqu’au but, à la perte du ballon ou 18 s.',
    place(d, L) { const P = d.m.players; place(P[0], L.P.x, L.P.y); place(d.m.ball, L.ball.x, L.ball.y); place(P[1], L.mates[0].x, L.mates[0].y); place(P[2], L.defs[0].start.x, L.defs[0].start.y); },
    opp(d, L) { const m = d.m, q = m.players[1], dk = L.defs[0], m0 = L.mates[0], br = d.brs[2]; chaseOr(d, br, d.passes.length || hyp(m.ball.x - br.p.x, m.ball.y - br.p.y) < 60, { x: q.x + dk.x - m0.x, y: q.y + dk.y - m0.y }, L.tight ? 'Marquage serré' : 'Marquage lâche'); }
  });
  DR.deuxContreUn = freePlay('deuxContreUn', {
    label: '2 contre 1 : passer ou conduire', defLabel: 'Attaquant adverse', n: NREL, seed: 11.3, layout: layout21, mates: ['Partenaire'], opps: ['Attaquant'], slots: [1, 2],
    desc: 'Jeu libre, cerveau du match, jusqu’au but. Nos deux défenseurs ressortent le ballon face à un attaquant adverse (sur la ligne de passe, sur le porteur, ou entre les deux et qui recule). Rien n’est imposé. La situation dure jusqu’au but, à la perte du ballon ou 18 s. Chaque décision du porteur est aussi notée par le juge.',
    place(d, L) { const P = d.m.players; place(P[0], L.A.x, L.A.y); place(P[1], L.B.x, L.B.y); place(P[2], L.D.x, L.D.y); place(d.m.ball, L.ball.x, L.ball.y); },
    opp(d, L) {
      const P = d.m.players, bd = d.brs[2], D0 = P[2], car = P[d.carrier], other = P[1 - d.carrier];
      if (d.phaseT < 20) bd.action = { type: 'support', spot: { x: L.D.x, y: L.D.y }, label: 'Attend' };
      else if (L.style === 'porteur' || hyp(car.x - D0.x, car.y - D0.y) < 90 || d.passTo != null) bd.action = { type: 'chase', tackle: true, label: 'Presse' };
      else if (L.style === 'ligne') bd.action = { type: 'support', spot: { x: (car.x + other.x) / 2 + 40, y: (car.y + other.y) / 2 }, label: 'Coupe la ligne de passe' };
      else bd.action = { type: 'support', spot: { x: car.x + 110, y: car.y * 0.5 + other.y * 0.5 }, label: 'Recule entre les deux' };
    }
  });
  DR.seDemarquer = freePlay('seDemarquer', {
    label: '2 contre 1', defLabel: 'Défenseur', n: NDM, seed: 17.3, layout: layoutDM, mates: ['Partenaire'], opps: ['Défenseur'], slots: [3, 4],
    desc: 'Jeu libre, cerveau du match, jusqu’au but. Le porteur a le ballon, son partenaire part caché derrière le défenseur. Rien n’est imposé. Le défenseur change de façon de défendre d’une situation à l’autre : il presse tout de suite le porteur, il monte en fermant la ligne de passe, il reste collé au partenaire, ou il recule et temporise. La situation dure jusqu’au but, à la perte du ballon ou 18 s.',
    place(d, L) { const P = d.m.players; place(P[0], L.A.x, L.A.y); place(P[1], L.B.x, L.B.y); place(P[2], L.D.x, L.D.y); place(d.m.ball, L.ball.x, L.ball.y); },
    tick(d) {   // disponible = passe au pied ouverte (juge) vers le partenaire, et partenaire au-delà du défenseur
      const m = d.m, P = m.players, b = m.ball;
      if (d.tAvail == null && d.passTo == null && d.carrier < 2) { const o = P[1 - d.carrier], jr = J().pass({ x: b.x, y: b.y }, { x: o.x, y: o.y }, o, P[d.carrier], P, P[d.carrier].kick); if (jr.open && o.x > P[2].x + 5) d.tAvail = (d.t - d.t0) / 60; }
    },
    opp(d, L) {
      const m = d.m, P = m.players, b = m.ball, bd = d.brs[2], D0 = P[2], car = P[d.carrier], other = P[1 - d.carrier], dc = hyp(D0.x - car.x, D0.y - car.y);
      const press = (lab) => { bd.action = { type: 'chase', tackle: true, label: lab || 'Presse' }; };
      if (d.passTo != null || hyp(b.x - D0.x, b.y - D0.y) < 42) return press();                    // passe en route ou ballon à portée : il y va
      if (L.style === 'agressif') { if (d.phaseT < 15) bd.action = { type: 'support', spot: { x: L.D.x, y: L.D.y }, label: 'Attend' }; else press('Presse le porteur'); }
      else if (L.style === 'homme') {   // entre le partenaire et le ballon, à 34 px du partenaire ; il ne sort que si le porteur arrive sur lui
        if (dc < 70) return press();
        const t = norm(car.x - other.x, car.y - other.y); bd.action = { type: 'support', spot: { x: other.x + t.x * 34, y: other.y + t.y * 34 }, label: 'Reste sur le partenaire' };
      }
      else if (L.style === 'recule') {  // devant le porteur, entre les deux, en gardant ses distances ; il attaque si le porteur s'approche trop
        if (dc < 70) return press();
        bd.action = { type: 'support', spot: { x: Math.min(F.W - 140, car.x + 120), y: car.y * 0.5 + other.y * 0.5 }, label: 'Recule et temporise' };
      }
      else {                             // il monte progressivement jusqu'à ~60 px du porteur, entre lui et le partenaire (côté de son but)
        const tw = norm(other.x - car.x, other.y - car.y), fw = norm(tw.x + 1.2, tw.y), r = Math.max(58, dc - 25);
        bd.action = { type: 'support', spot: { x: car.x + fw.x * r, y: car.y + fw.y * r }, label: dc > 70 ? 'Monte, ferme la ligne' : 'Ferme la ligne' };
      }
    }
  });
  /* ======================= Slalom, version situation ======================= */
  // Le même geste que le slalom entre les plots, mais en jeu libre : elle est seule, il faut marquer, et le chemin du but est
  // barré par trois rangées d'adversaires immobiles, assez serrés pour que le ballon ne passe pas entre deux (moins de 46 px
  // d'axe en axe : ni tir ni passe à travers). Chaque rangée part d'une ligne de touche et dépasse l'axe ; l'ouverture
  // est tantôt en haut, tantôt en bas : le seul chemin est une chicane. Rien n'est imposé (cerveau du match).
  const SJ_WALLS = 3, SJ_PER = 8, SJ_NAMES = Array.from({ length: SJ_WALLS * SJ_PER }, () => '\u00a0');   // pas d'étiquette sur les 24 adversaires
  function layoutSlalomJeu(rng) {
    // Parcours variés : écart des rangées (255 à 290 px), côté de chaque ouverture tiré au sort (pas toujours en alternance,
    // mais jamais trois fois du même côté), ouvertures plus ou moins larges (la rangée s'arrête 20 px avant l'axe ou le
    // dépasse jusqu'à 55 px). Départ à plus de 300 px de son but (pas de dégagement réflexe).
    const px = -345 + rng() * 10, x0 = px + 195 + rng() * 15, dx = 255 + rng() * 35, opps = [], gaps = [], sides = [];
    for (let k = 0; k < SJ_WALLS; k++) sides.push(rng() < 0.5 ? 1 : -1);
    if (sides.every((x) => x === sides[0])) sides[1 + Math.floor(rng() * (SJ_WALLS - 1))] *= -1;
    for (let k = 0; k < SJ_WALLS; k++) {
      const side = sides[k], over = -20 + rng() * 75, step = (F.H - 20 + over) / (SJ_PER - 1), x = Math.min(F.W - 215, x0 + k * dx);   // side : côté fermé jusqu'à la touche
      for (let i = 0; i < SJ_PER; i++) opps.push({ x: x + (rng() - 0.5) * 12, y: -side * over + side * step * i });
      gaps.push({ x, y: -side * (over + (F.H - over) / 2), side: -side });
    }
    const P = { x: px, y: (rng() - 0.5) * 160 }, nm = (sd) => (sd > 0 ? 'haut' : 'bas');
    return { P, ball: { x: P.x + 28, y: P.y }, opps, gaps, first: sides[0], style: nm(sides[0]), info: `Chicane de ${SJ_WALLS} rangées, côtés fermés : ${sides.map(nm).join(', ')}` };
  }
  DR.slalomJeu = freePlay('slalomJeu', {
    label: 'Slalom entre des adversaires', defLabel: 'Adversaires immobiles', n: 6, seed: 21.7, layout: layoutSlalomJeu, mates: [], opps: SJ_NAMES, slots: [3], tmax: 1800, noKeeper: true, frozen: true, speedK: 1, bumpK: 0.15,
    desc: 'Version « situation » du slalom. Jeu libre, cerveau du match, jusqu’au but : elle est seule avec le ballon, et le chemin du but est barré par trois rangées d’adversaires immobiles, trop serrés pour que le ballon passe entre deux. Chaque rangée part d’une ligne de touche ; l’ouverture est en haut ou en bas, plus ou moins large, et l’écart entre les rangées change d’un parcours à l’autre. Rien n’est imposé. Pas de gardien : ce n’est pas un exercice de tir. Plus le but vient vite, plus il rapporte ; un ballon qui touche un adversaire est perdu ; un contact du corps avec un adversaire est pénalisé. La situation dure jusqu’au but, à la perte du ballon ou 30 s.',
    place(d, L) { const P = d.m.players; place(P[0], L.P.x, L.P.y); place(d.m.ball, L.ball.x, L.ball.y); L.opps.forEach((o, i) => place(P[1 + i], o.x, o.y)); },
    opp(d, L) { L.opps.forEach((o, i) => { d.brs[1 + i].action = { type: 'support', spot: o, label: '' }; }); }
  });
  Dr.CATEGORIES.decision = { label: 'Décision', drills: ['relance', 'uneSolution', 'seDemarquer', 'deuxContreUn'] };

  /* ======================= Organisation du labo ======================= */
  // « Gestes » : un exercice par geste que le match utilise. L'exercice dit quoi faire, on vérifie que c'est bien fait
  //   (ce sont des contrôles, pas des cibles d'entraînement).
  // « Situations de jeu » : jeu libre du cerveau du match, noté sur le résultat.
  /* ======================= Supériorités numériques (échelle vers le match) ======================= */
  // Sur le vrai terrain, avec le vrai but et le gardien : n joueurs attaquent face à m défenseurs, de 3 contre 1 à 5 contre 4.
  // TOUT LE MONDE est joué par le cerveau du match (attaquantes ET défenseurs) : ce que le cerveau apprend ici, il l'a en match, et inversement.
  // Le dernier barreau, 5 contre 5 avec gardiens, c'est le match. Huit situations par passage, qui partent du fond de la défense ; chacune dure jusqu'au but, à la perte du ballon ou 25 s.
  const SUP = [[2, 1], [3, 1], [3, 2], [4, 2], [4, 3], [5, 3], [5, 4]], SUP_SLOTS = [3, 4, 5, 2, 1], SUP_X0 = 190, SUP_T = 1500;   // départ à 190 px de sa ligne de but ; 25 s par situation
  const layoutSup = (n, md) => (rng) => {
    const j = (k) => (rng() - 0.5) * k, cy = (v) => Math.max(-F.H + 45, Math.min(F.H - 45, v)), sg = rng() < 0.5 ? 1 : -1;
    const ax = -F.W + SUP_X0 + j(100), ay = j(240);                                              // la porteuse part du fond de sa défense (avant : du milieu du terrain, x = -70)
    const relA = [[60, -200], [60, 200], [230, 20], [-130, -30]], relD = [[190, 0], [330, 130], [340, -130], [470, 0]];
    const A = [{ x: ax, y: ay }]; for (let k = 0; k < n - 1; k++) A.push({ x: Math.max(-F.W + 60, ax + relA[k][0] + j(60)), y: cy(ay * 0.5 + sg * relA[k][1] + j(60)) });
    const D = []; for (let k = 0; k < md; k++) D.push({ x: Math.min(F.W - 150, ax + relD[k][0] + j(50)), y: cy(ay * 0.6 + sg * relD[k][1] + j(50)) });   // le premier défenseur face à elle, les autres en retrait
    return { A, D, ball: { x: ax + 24, y: ay }, info: `${n} contre ${md}` };
  };
  for (const [n, md] of SUP) {
    const key = `sup${n}${md}`;
    DR[key] = freePlay(key, {
      label: `${n} contre ${md}`, defLabel: 'Défenseurs', smartKeeper: true, newPlayer: true, n: 8, seed: 23.1 + n * 3 + md, layout: layoutSup(n, md), tmax: SUP_T, oppBrain: true, slots: SUP_SLOTS.slice(0, n),
      mates: Array.from({ length: n - 1 }, (_, i) => 'Partenaire ' + (i + 1)), opps: Array.from({ length: md }, (_, i) => 'Défenseur ' + (i + 1)),
      desc: `Jeu libre sur le vrai terrain, jusqu’au but : ${n} joueurs partent du fond de leur défense et attaquent face à ${md} défenseur${md > 1 ? 's' : ''} et au gardien. Attaquantes et défenseurs sont joués par le cerveau du match, sans rien d’imposé. Huit situations ; chacune dure jusqu’au but, à la perte du ballon ou 25 s. C’est un barreau de l’échelle des supériorités numériques, de 3 contre 1 à 5 contre 4 : ce que le cerveau sait faire ici, il le sait en match.`,
      place(d, L) { const P = d.m.players; L.A.forEach((a, i) => place(P[i], a.x, a.y)); L.D.forEach((a, i) => place(P[n + i], a.x, a.y)); place(d.m.ball, L.ball.x, L.ball.y); },
      opp() {}
    });
  }
  Dr.SUP = SUP.map(([n, md]) => `sup${n}${md}`);
  /* Finition, jouée par le cerveau du match : seule face au gardien (fin10, le défenseur part de très loin), puis la même poursuivie par un défenseur
     qui part dans son dos (fin11). Départ à 360 à 440 px du but, de face ou jusqu'à 35° de côté. */
  // mode : 'seule' (défenseur très loin) · 'poursuivie' (défenseur dans son dos) · 'deux' (deux attaquantes, défenseur très loin) · 'presse' (deux attaquantes, défenseur entre elles et le but)
  const layoutFin = (mode) => (rng) => {
    const two = mode === 'deux' || mode === 'presse', j = (k) => (rng() - 0.5) * k, an = j(mode === 'poursuivie' ? 40 : two ? 50 : 70) * Math.PI / 180, dist = (mode === 'poursuivie' ? 680 : two ? 480 : 400) + j(80), bx = F.W - Math.cos(an) * dist, by = Math.sin(an) * dist, u = { x: (F.W - bx) / dist, y: -by / dist };
    const cy = (v) => Math.max(-F.H + 45, Math.min(F.H - 45, v)), sg = by > 0 ? -1 : 1, back = 130 + j(40), side = j(120);
    const D = [mode === 'poursuivie' ? { x: bx - u.x * back - u.y * side, y: by - u.y * back + u.x * side } : mode === 'presse' ? { x: bx + u.x * (170 + j(40)), y: by + u.y * (170 + j(40)) + j(40) } : { x: -F.W + 90, y: j(200) }];
    const A = [{ x: bx - u.x * 24, y: by - u.y * 24 }]; if (two) A.push({ x: bx + j(60), y: cy(by + sg * (200 + j(50))) });
    return { A, D, ball: { x: bx, y: by }, info: mode };
  };
  const FIN = [['fin10', 'seule', '1 contre le gardien', 'Un joueur seule face au gardien, de face ou un peu de côté ; le défenseur part de très loin. Le gardien lit les tirs : il faut le déplacer puis tirer à contre-pied.'],
    ['fin11', 'poursuivie', '1 contre le gardien, poursuivie', 'Un joueur part du milieu de terrain avec un défenseur dans le dos, qui la rattrape si elle traîne. Elle doit conduire vite, puis battre le gardien avant son retour.'],
    ['fin20', 'deux', '2 contre le gardien', 'Deux joueurs face au gardien seul ; le défenseur part de très loin. Il faut déplacer le gardien, par la conduite ou par une passe, puis marquer.'],
    ['fin21', 'presse', '2 contre 1 près du but', 'Deux joueurs à 450 à 500 px du but, un défenseur entre elles et le but, qui vient presser, et le gardien. Il faut battre le presseur puis le gardien.']];
  for (const [key, mode, label, txt] of FIN) {
    const n = mode === 'deux' || mode === 'presse' ? 2 : 1;
    DR[key] = freePlay(key, {
      label, defLabel: 'Défenseur', smartKeeper: true, newPlayer: true, n: 8, seed: 41.7 + key.charCodeAt(3) * 3 + key.charCodeAt(4), layout: layoutFin(mode), tmax: 1100, oppBrain: true, slots: SUP_SLOTS.slice(0, n),
      mates: n === 2 ? ['Partenaire 1'] : [], opps: ['Défenseur'], desc: txt + ' Tout le monde est joué par le cerveau du match. Huit situations.',
      place(d, L) { const P = d.m.players; L.A.forEach((a, i) => place(P[i], a.x, a.y)); place(P[n], L.D[0].x, L.D[0].y); place(d.m.ball, L.ball.x, L.ball.y); },
      opp() {}
    });
  }
  Dr.FIN = FIN.map((f) => f[0]);

  /* Exercices du nouveau joueur (js/policy.js, interrupteur netOn) : un réseau choisit le geste, rien ne passe par js/possession.js.
     Ce sont aussi les situations d'entraînement du réseau (outils/reseau/), donc ce qu'on voit ici est ce qui est mesuré.
       net1 : seule, but vide. Départ entre 120 et 750 px du but, sous tous les angles, orientée n'importe comment, parfois déjà lancée.
       net3 : comme net2, avec un défenseur dans le dos jouée par le cerveau du match et vue par le réseau ; trois départs sur quatre de loin.
       net2 : seule face au gardien qui lit les tirs. Six départs sur dix près du but (80 à 320 px), les autres jusqu'à 750 px ; le gardien part
              du centre de son but, il est donc en mouvement au début.
     Un joueur adverse immobile reste rangée dans un coin (le moteur en a besoin) ; le réseau ne la voit pas (m.horsJeu). */
  const layoutNet = (etape) => (rng) => {
    const dist = etape >= 3 ? (rng() < 0.25 ? 80 + rng() * 240 : 320 + rng() * 430) : etape === 2 && rng() < 0.6 ? 80 + rng() * 240 : etape === 2 ? 320 + rng() * 430 : 120 + rng() * 630, an = (rng() - 0.5) * 2.6;   // étape 3 : trois départs sur quatre de loin, là où la poursuite compte
    const bx = Math.max(-F.W + 80, F.W - Math.cos(an) * dist), by = Math.max(-F.H + 40, Math.min(F.H - 40, Math.sin(an) * dist));
    const th = rng() < 0.5 ? Math.atan2(-by, F.W - bx) + (rng() - 0.5) : rng() * 6.2832, v0 = rng() < 0.5 ? 0 : rng() * 1.8;
    // étape 3 : le défenseur part derrière elle (du côté opposé au but), à 70–220 px sept fois sur dix, sinon loin (300 à 900 px, comme dans fin10)
    let D = { x: -F.W + 60, y: F.H - 40 };
    if (etape >= 3) { const dd = rng() < 0.7 ? 70 + rng() * 150 : 300 + rng() * 600, da = Math.atan2(-by, F.W - bx) + Math.PI + (rng() - 0.5) * 2; D = { x: Math.max(-F.W + 30, Math.min(F.W - 30, bx + Math.cos(da) * dd)), y: Math.max(-F.H + 30, Math.min(F.H - 30, by + Math.sin(da) * dd)) }; }
    return { A: [{ x: bx - Math.cos(th) * 25, y: by - Math.sin(th) * 25 }], v: { x: Math.cos(th) * v0, y: Math.sin(th) * v0 }, D: [D], ball: { x: bx, y: by }, info: 'net' + etape };
  };
  const NETX = [['net1', 1, 'Seule, but vide', 'Étape 1 du nouveau joueur : un joueur seule, pas de gardien. Le réseau choisit entre conduire dans une direction et tirer vers un point.'],
    ['net2', 2, 'Seule face au gardien', 'Étape 2 du nouveau joueur : un joueur seule face au gardien qui lit les tirs. Le réseau doit trouver seul comment le déplacer avant de tirer.'],
    ['net3', 3, 'Poursuivie', 'Étape 3 du nouveau joueur : face au gardien, avec un défenseur dans le dos jouée par le cerveau du match. Le réseau la voit.']];
  for (const [key, etape, label, txt] of NETX) {
    DR[key] = freePlay(key, {
      label, defLabel: etape >= 3 ? 'Défenseur' : 'Adversaire rangée', smartKeeper: true, netPlayer: true, netId: etape, hors: etape < 3, frozen: etape < 3, oppBrain: etape >= 3, noKeeper: etape === 1, n: 8, seed: 57.3 + etape, layout: layoutNet(etape), tmax: 900, slots: SUP_SLOTS.slice(0, 1),
      mates: [], opps: [etape >= 3 ? 'Défenseur' : 'Rangée'], desc: txt + ' Huit situations de 15 s au plus.',
      place(d, L) { const P = d.m.players; place(P[0], L.A[0].x, L.A[0].y); place(P[1], L.D[0].x, L.D[0].y); place(d.m.ball, L.ball.x, L.ball.y); P[0].vx = d.m.ball.vx = L.v.x; P[0].vy = d.m.ball.vy = L.v.y; },
      opp() {}
    });
  }
  Dr.NET = NETX.map((f) => f[0]);
  /* ---------- Le geste de conduite, seul : « conduire de A à B » (13 décembre 2026) ----------
     On impose un point B au joueur, seule sur le terrain, et on chronomètre. Le réseau de décision n'y joue pas : c'est l'exercice du geste
     de conduite (le geste écrit aujourd'hui, un geste appris plus tard). outils/reseau/conduite-ab.js joue ce même exercice pour les mesures.
       départ lancée (6 sur 10) : elle conduit d'abord tout droit pendant 40 à 100 images (l'élan), puis B apparaît ; l'angle se compte depuis le sens où roule le ballon
       départ à l'arrêt (2 sur 10) : ballon devant elle ; l'angle se compte depuis l'axe joueur → ballon
       ballon libre (1 sur 10) : ballon n'importe où autour d'elle, elle et le ballon lancés ou non
       près d'un bord (1 sur 10) : comme « lancée », avec B à moins de 45 px d'un bord
     B est à 60, 150, 250 ou 400 px du ballon, à 0, 30, 60, 90, 120, 150 ou 180°, à gauche ou à droite.
     La note : le nombre d'images entre l'apparition de B et l'arrivée (ballon à moins de 25 px de B et à moins de 45 px d'elle).
     Les limites : ballon à plus de 60 px d'elle = perdu ; 600 images = hors temps. Le reste est affiché, pas noté. */
  const AB = { ARR: 25, PRES: 45, LOST: 60, TMAX: 600, DIST: [60, 150, 250, 400], ANG: [0, 30, 60, 90, 120, 150, 180],
    DROIT: { 'lancée': [18, 59, 105, 170], 'mur': [18, 59, 105, 170], 'arrêt': [39, 86, 132, 198], 'libre': [36, 89, 137, 202] } };   // DROIT : images du geste écrit tout droit, par départ et par distance (mesure du 13 décembre dans cet exercice, 7 741 trajets)
  const abCoin = () => ({ x: F.W - 20, y: F.H - 40 });   // l'adversaire rangée (le moteur en a besoin) ; aucun trajet ne passe à moins de 330 px
  const abDedans = (p, mg) => Math.abs(p.x) <= F.W - mg && Math.abs(p.y) <= F.H - mg && hyp(p.x - abCoin().x, p.y - abCoin().y) > 330;
  const abBord = (p) => Math.min(F.W - Math.abs(p.x), F.H - Math.abs(p.y));
  function layoutAB(rng) {
    const f = Math.floor(rng() * 10), fam = f < 6 ? 'lancée' : f < 8 ? 'arrêt' : f < 9 ? 'libre' : 'mur';
    const D = AB.DIST[Math.floor(rng() * 4)], ang = AB.ANG[Math.floor(rng() * 7)], sg = rng() < 0.5 ? 1 : -1, th = sg * ang * Math.PI / 180;
    for (let essai = 0; essai < 300; essai++) {
      let B; if (fam === 'mur') { const e = 14 + rng() * 30, c = rng(); B = c < 0.5 ? { x: (rng() * 2 - 1) * (F.W - 60), y: (c < 0.25 ? -1 : 1) * (F.H - e) } : { x: (c < 0.75 ? -1 : 1) * (F.W - e), y: (rng() < 0.5 ? -1 : 1) * (130 + rng() * (F.H - 190)) }; }
      else B = { x: (rng() * 2 - 1) * (F.W - 60), y: (rng() * 2 - 1) * (F.H - 60) };
      const h = rng() * 6.2832, wf = 40 + Math.floor(rng() * 60), S = { x: B.x - D * Math.cos(h + th), y: B.y - D * Math.sin(h + th) }, ch = Math.cos(h), sh = Math.sin(h);
      if (!abDedans(B, 12) || !abDedans(S, 60)) continue;
      const base = { fam, D, ang, sg, th, info: 'conduite A → B' };
      if (fam === 'arrêt') return { ...base, B, P: { x: S.x - ch * 26, y: S.y - sh * 26 }, pv: { x: 0, y: 0 }, ball: S, bv: { x: 0, y: 0 }, wf: 0 };
      if (fam === 'libre') { const sp = rng() < 0.25 ? 0 : rng() * 2.75, ba = rng() * 6.2832, bd = 25.5 + rng() * 10.5, va = sp > 0.3 ? h : ba, P = { x: S.x - Math.cos(ba) * bd, y: S.y - Math.sin(ba) * bd };   // l'angle se compte depuis sa course, ou depuis l'axe joueur → ballon si elle est à l'arrêt
        const B2 = { x: S.x + D * Math.cos(va + th), y: S.y + D * Math.sin(va + th) }; if (!abDedans(B2, 60) || !abDedans(P, 60)) continue;
        return { ...base, B: B2, P, pv: { x: ch * sp, y: sh * sp }, ball: S, bv: { x: ch * sp + (rng() - 0.5), y: sh * sp + (rng() - 0.5) }, wf: 0 }; }
      // lancée, mur : un élan tout droit de wf images dans le sens h ; B sera posé à la fin de l'élan, à l'angle voulu du sens où roule le ballon
      const Lp = 2.1 * wf, W0 = { x: S.x - ch * Lp, y: S.y - sh * Lp }, far = { x: W0.x + ch * (Lp + 260), y: W0.y + sh * (Lp + 260) }, P = { x: W0.x - ch * 26, y: W0.y - sh * 26 };
      if (!abDedans(W0, 60) || !abDedans(P, 45) || Math.abs(far.x) > F.W - 20 || Math.abs(far.y) > F.H - 20) continue;
      return { ...base, B: null, P, pv: { x: 0, y: 0 }, ball: W0, bv: { x: 0, y: 0 }, wf, far };
    }
    return null;
  }
  /* ---------- La conduite apprise : les exercices des paliers (13 décembre 2026) ----------
     Le jeu : cinq touches dosées de 0 à 1 (haut, bas, gauche, droite, frappe), rien d'autre (PF.config.touches, js/engine.js).
     Aucune règle de comportement ici : l'exercice pose la situation et le point B, chronomètre, et laisse jouer celui qui tient les touches
     (le clavier dans le labo, un outil d'entraînement, plus tard un réseau). Les gestes écrits ne jouent pas : ils n'existent pas dans ce jeu.
       palier 1, à l'arrêt : ballon au contact devant elle, B à 60, 150, 250 ou 400 px, dans n'importe quelle direction
       palier 2, lancée   : elle et le ballon roulent déjà (1,2 à 2,4 px par image), B devant, sur le côté ou derrière
       palier 3, ballon qui arrive : elle n'a pas le ballon (à l'arrêt 3 fois sur 10, sinon en course) ; il part de 150 à 350 px d'elle, à 2,5–5 px par image,
                            vers l'endroit où elle sera (à 30 px près). B est à 60–400 px de ce point de rencontre. Tant qu'elle n'a pas touché le ballon,
                            il ne peut pas être « perdu » ; ne jamais le toucher finit hors temps.
       palier 4, mur puis coin : le ballon est à 11–40 px d'un bord (6 fois sur 10) ou dans un coin (4 fois sur 10), elle est du côté du terrain et regarde
                            le bord, à l'arrêt ou lancée vers lui. B est à 150, 250 ou 400 px, vers l'intérieur du terrain : il faut repartir à l'opposé.
     Arrivée : ballon à moins de 25 px de B et à moins de 45 px d'elle. Ballon à plus de 60 px d'elle : perdu. 600 images : hors temps.
     Au palier 4, le ballon n'est perdu qu'à plus de 250 px (CT.LOST4, décision de Pierre du 13 décembre, 18 h 48) : à 60 px, frapper le ballon contre le mur
     pour le reprendre au rebond était compté comme une perte, donc interdit de fait. */
  const CT = { ARR: 25, PRES: 45, LOST: 60, LOST4: 250, MUR0: 11, MUR1: 29,   /* MUR0, MUR1 : aux paliers 4 et 4b le ballon part à 11–40 px du bord. Essayé à 40–160 px le 13 décembre à 23 h 19 sur une remarque de Pierre, puis remis à 23 h 21 : les exemples l'ont convaincu que la tape contre le mur vaut le coup même collée au mur */
    TMAX: 600, DIST: [60, 150, 250, 400], ANG: [0, 30, 60, 90, 120, 150, 180], VMAX: 2.75, TIR_TOL: 30, ZERO: [0, 0, 0, 0, 0] };
  const layoutPalier = (palier) => (rng) => {
    // Palier 5, sous pression (plan du 13 décembre ; construit le 14 à 15 h, Pierre : « tu peux passer au palier suivant ») : un départ du palier 1 (3 fois sur 10)
    // ou du palier 2, plus un défenseur qui part à 70–160 px d'elle, derrière ou sur le côté (jamais entre elle et B : à moins de 110° de la direction opposée
    // à B) et qui court vers le ballon à 45–80 % de la vitesse maximale. Ballon perdu si le défenseur le touche. Aucune règle de comportement pour le joueur.
    if (palier === 5) { const L = layoutPalier(rng() < 0.3 ? 1 : 2)(rng); if (!L) return null;
      const a = Math.atan2(L.P.y - L.B.y, L.P.x - L.B.x) + (rng() * 2 - 1) * 1.92, R = 70 + rng() * 90, def = { x: L.P.x + Math.cos(a) * R, y: L.P.y + Math.sin(a) * R }, dvk = 0.45 + rng() * 0.35;
      if (!abDedans(def, 30)) return null;
      // 14 décembre, 22 h 10 (Pierre : « un joueur adverse pile sur la route empêche d'office, le problème viendra de la décision et non du geste ») : mesuré, une
      // défenseur qui part du côté du ballon (à moins de 45° du ballon, vue du joueur) laisse 22 % d'arrivées, contre 94 à 97 % quand elle part à 90° ou plus.
      // Ces départs sont retirés : le défenseur part à 60° au moins du ballon, sur le côté ou derrière. Elle la suit, elle ne lui fait pas face.
      { const ax = L.ball.x - L.P.x, ay = L.ball.y - L.P.y, bx = def.x - L.P.x, by = def.y - L.P.y; if ((ax * bx + ay * by) / ((hyp(ax, ay) || 1) * (hyp(bx, by) || 1)) > 0.5) return null; }
      return { ...L, fam: 'pression', def, dvk, info: 'palier 5' }; }
    const D = CT.DIST[Math.floor(rng() * 4)], ang = CT.ANG[Math.floor(rng() * 7)], sg = rng() < 0.5 ? 1 : -1, th = sg * ang * Math.PI / 180;
    for (let essai = 0; palier === 4 && essai < 400; essai++) {
      const coin = rng() < 0.4, D4 = [150, 250, 400][Math.floor(rng() * 3)], gap = rng() * 15, v0 = rng() < 0.4 ? 0 : 0.8 + rng() * 1.4; let b0, n;   // n : le sens qui mène vers l'intérieur du terrain
      if (coin) { const sx = rng() < 0.5 ? -1 : 1, sy = rng() < 0.5 ? -1 : 1; b0 = { x: sx * (F.W - CT.MUR0 - rng() * CT.MUR1), y: sy * (F.H - CT.MUR0 - rng() * CT.MUR1) }; n = Math.atan2(-sy, -sx); }
      else { const c = rng(); if (c < 0.6) { const sy = c < 0.3 ? -1 : 1; b0 = { x: (rng() * 2 - 1) * (F.W - 140), y: sy * (F.H - CT.MUR0 - rng() * CT.MUR1) }; n = Math.atan2(-sy, 0); }
        else { const sx = c < 0.8 ? -1 : 1; b0 = { x: sx * (F.W - CT.MUR0 - rng() * CT.MUR1), y: (rng() < 0.5 ? -1 : 1) * (130 + rng() * (F.H - 270)) }; n = Math.atan2(0, -sx); } }   // bords gauche et droit : hors de la bouche du but
      const f = n + Math.PI + (rng() * 2 - 1) * 0.6, P = { x: b0.x - Math.cos(f) * (25.5 + gap), y: b0.y - Math.sin(f) * (25.5 + gap) };   // f : le sens où elle regarde, vers le bord à 35° près
      const tb = n + (rng() * 2 - 1) * (coin ? 0.6 : 1.2), B = { x: b0.x + D4 * Math.cos(tb), y: b0.y + D4 * Math.sin(tb) }, dd = Math.atan2(Math.sin(tb - f), Math.cos(tb - f)), kb = rng();
      if (!abDedans(B, 60) || hyp(b0.x - abCoin().x, b0.y - abCoin().y) < 330) continue;
      return { fam: coin ? 'coin' : 'mur', D: D4, ang: Math.round(Math.abs(dd) * 180 / Math.PI / 30) * 30, sg: dd < 0 ? -1 : 1, th: dd, B, P, pv: { x: Math.cos(f) * v0, y: Math.sin(f) * v0 }, ball: b0, bv: { x: Math.cos(f) * v0 * kb, y: Math.sin(f) * v0 * kb }, v0, info: 'palier 4' };
    }
    // palier 4b (4,5), « le ballon revient du mur » (Pierre, 13 décembre, 22 h 37) : la deuxième moitié de la passe au mur. Elle est face à un bord, déjà derrière le ballon
    // et un peu de biais ; l'exercice frappe à sa place dès la première image (force 80 à 100 %, axe à 5–20° de la perpendiculaire, toujours du côté de B : Pierre, 13 décembre, 23 h 40, « au minimum perpendiculaire au mur » ; avant : 50 à 100 %, 0–35°, du côté de B 85 fois sur 100).
    // Ensuite c'est elle qui joue : courir vers B et prendre le ballon dans sa course. La frappe est le point de départ de l'exercice, pas une règle de son jeu.
    for (let essai = 0; palier === 4.5 && essai < 400; essai++) {
      const D4 = [150, 250, 400][Math.floor(rng() * 3)], gap = rng() * 2, v0 = 0.8 + rng() * 1.2, c = rng(); let b0, n;
      if (c < 0.6) { const sy = c < 0.3 ? -1 : 1; b0 = { x: (rng() * 2 - 1) * (F.W - 140), y: sy * (F.H - CT.MUR0 - rng() * CT.MUR1) }; n = Math.atan2(-sy, 0); }
      else { const sx = c < 0.8 ? -1 : 1; b0 = { x: sx * (F.W - CT.MUR0 - rng() * CT.MUR1), y: (rng() < 0.5 ? -1 : 1) * (130 + rng() * (F.H - 270)) }; n = Math.atan2(0, -sx); }
      const tb = n + (rng() * 2 - 1) * 1.2, B = { x: b0.x + D4 * Math.cos(tb), y: b0.y + D4 * Math.sin(tb) }, cote = Math.sin(tb - n) < 0 ? -1 : 1, phi = (5 + rng() * 15) * Math.PI / 180, k = 0.8 + rng() * 0.2;
      const f = n + Math.PI - cote * phi, P = { x: b0.x - Math.cos(f) * (25.5 + gap), y: b0.y - Math.sin(f) * (25.5 + gap) }, dd = Math.atan2(Math.sin(tb - f), Math.cos(tb - f));   // f : l'axe de la frappe
      if (!abDedans(B, 60) || hyp(b0.x - abCoin().x, b0.y - abCoin().y) < 330) continue;
      return { fam: 'retour', D: D4, ang: Math.round(Math.abs(dd) * 180 / Math.PI / 30) * 30, sg: dd < 0 ? -1 : 1, th: dd, B, P, pv: { x: Math.cos(f) * v0, y: Math.sin(f) * v0 }, ball: b0, bv: { x: Math.cos(f) * v0, y: Math.sin(f) * v0 }, v0, k, phiK: Math.round(phi * 180 / Math.PI), info: 'palier 4b' };
    }
    for (let essai = 0; palier === 3 && essai < 400; essai++) {
      const P = { x: (rng() * 2 - 1) * (F.W - 120), y: (rng() * 2 - 1) * (F.H - 120) }, hp = rng() * 6.2832, vp = rng() < 0.3 ? 0 : 0.8 + rng() * 1.6, R = 150 + rng() * 200, phi = rng() * 6.2832, s = 2.5 + rng() * 2.5;
      const b0 = { x: P.x + Math.cos(phi) * R, y: P.y + Math.sin(phi) * R }, T = R / (s * 0.8), k = 0.5 + rng() * 0.5, off = (rng() * 2 - 1) * 30;
      const A = { x: P.x + Math.cos(hp) * vp * T * k - Math.sin(phi) * off, y: P.y + Math.sin(hp) * vp * T * k + Math.cos(phi) * off }, dA = hyp(A.x - b0.x, A.y - b0.y);   // le point de rencontre visé par le ballon
      const ref = vp > 0.3 ? hp : phi + Math.PI, B = { x: A.x + D * Math.cos(ref + th), y: A.y + D * Math.sin(ref + th) };   // l'angle de B se compte depuis sa course, ou depuis le sens du ballon si elle est à l'arrêt
      if (dA > 70 * s || dA < 60 || !abDedans(b0, 40) || !abDedans(A, 60) || !abDedans(B, 60) || !abDedans(P, 60)) continue;
      return { fam: 'arrive', D, ang, sg, th, B, P, pv: { x: Math.cos(hp) * vp, y: Math.sin(hp) * vp }, ball: b0, bv: { x: (A.x - b0.x) / dA * s, y: (A.y - b0.y) / dA * s }, v0: vp, bal: { R: Math.round(R), s }, A, tA: dA / (s * 0.8), ref: hyp(A.x - P.x, A.y - P.y) + D, info: 'palier 3' };
    }
    for (let essai = 0; essai < 300; essai++) {
      const B = { x: (rng() * 2 - 1) * (F.W - 60), y: (rng() * 2 - 1) * (F.H - 60) }, h = rng() * 6.2832, ch = Math.cos(h), sh = Math.sin(h), v0 = palier === 1 ? 0 : 1.2 + rng() * 1.2;
      const S = { x: B.x - D * Math.cos(h + th), y: B.y - D * Math.sin(h + th) }, P = { x: S.x - ch * 25.5, y: S.y - sh * 25.5 };
      if (!abDedans(B, 60) || !abDedans(S, 60) || !abDedans(P, 60)) continue;
      return { fam: palier === 1 ? 'arrêt' : 'lancée', D, ang, sg, th, B, P, pv: { x: ch * v0, y: sh * v0 }, ball: S, bv: { x: ch * v0, y: sh * v0 }, v0, info: 'palier ' + palier };
    }
    return null;
  };
  /* ---------- La passe apprise (13 décembre 2026, paliers proposés par Pierre) ----------
     Même fabrique que la conduite, avec une partenaire à la place du point B. Les paliers de passe portent les numéros 11, 12… (11 = palier 1 de la passe).
       palier 1, à l'arrêt vers partenaire immobile : ballon au contact devant elle, partenaire immobile à distance variable (80 à 500 px), dans n'importe quelle direction.
     Passe réussie (Pierre, 20 h 51) : le ballon touche la partenaire, rien de plus. J'avais ajouté « passeuse à plus de 45 px du ballon » pour qu'un ballon poussé
     jusque dans les pieds ne compte pas ; retiré à 21 h 05 sur l'avis de Pierre : on optimise le temps, et une passe est toujours plus rapide qu'une conduite.
     Pas de règle de ballon perdu. 600 images : manquée.
     Le repère de temps est le vol du ballon seul après une frappe à fond (r.vol, en images) : 5,94 px par image au départ, 1 % perdu à chaque image. */
  const volBallon = (dist) => { const a = dist / 594; return a >= 0.985 ? 420 : Math.log(1 - a) / Math.log(0.99); };
  // Palier 3 de la passe (Pierre, 14 décembre, 0 h 03) : pas de situation perdue d'avance. La partenaire peut partir de loin, mais elle doit rester à portée d'une
  // frappe à l'arrêt (5,94 px par image, 1 % perdu par image) pendant la première seconde : pour une frappe donnée à l'image 0, 30 ou 60 depuis
  // le point de départ du ballon, le ballon doit pouvoir la rejoindre en vol. Calcul sans son arrêt près d'une ligne, qui ne fait qu'aider. Essayé aussi : frappe immédiate seulement (il reste des cas perdus, 95 % avant entraînement), deux secondes (plus aucune partenaire rapide qui s'éloigne ou court de côté).
  const passeAPortee = (S, B, qv) => { for (let s0 = 0; s0 <= 60; s0 += 30) { let ok = false; for (let t = 1; t < 300 && !ok; t++) ok = hyp(B.x + qv.x * (s0 + t) - S.x, B.y + qv.y * (s0 + t) - S.y) - 25.6 <= 594 * (1 - Math.pow(0.99, t)); if (!ok) return false; } return true; };
  const layoutPasse = (palier) => (rng) => {
    // palier 1 (11) : à l'arrêt, partenaire immobile à 80–500 px. Palier 2 (12) : elle et le ballon roulent déjà (1,2 à 2,4 px par image), partenaire immobile à 80–600 px
    // (en course, la frappe s'ajoute à la vitesse du ballon : les passes longues deviennent possibles). Palier 3 (13) : en course, et la partenaire court tout droit
    // à 1,4–2,75 px par image sans s'adapter (décision de Pierre, 20 h 44) ; elle s'arrête si elle arrive à 40 px d'une ligne.
    // Paliers 4 et 5 (14, 15), la passe en réception : elle n'a pas le ballon, il roule vers elle (même tirage que le palier 3 de la conduite : parti de 150–350 px
    // à 2,5–5 px par image) et elle a déjà décidé de passer. Partenaire immobile (palier 4) ou qui court tout droit (palier 5), à 60, 150, 250 ou 400 px du point de rencontre.
    // Palier 6 (16), la passe face au mur (convenu avec Pierre le 13 décembre, 20 h 42 ; construit le 14 à 12 h 50) : même départ que le palier 4 de la conduite
    // (ballon à 11–40 px d'un bord ou dans un coin, elle regarde le mur, à l'arrêt ou lancée vers lui), et la partenaire, immobile, est dans son dos, à 150, 250
    // ou 400 px vers l'intérieur du terrain. Se retourner puis passer, ou passer par le mur : à elle de trouver le plus rapide.
    // Palier 7 (17), la partenaire est marquée (liste de Pierre du 13 décembre ; construit le 14 à 22 h 10) : un départ du palier 1 (4 fois sur 10) ou du palier 2,
    // partenaire immobile, et un marqueur immobile à 35–70 px de la partenaire, dans n'importe quelle direction. Passe interceptée si le ballon touche le marqueur.
    // Quand le marqueur est sur la ligne de passe, il faut d'abord se déplacer pour ouvrir un angle.
    // Palier 8 (18), sous pression (22 décembre) : un départ du palier 1, 2 ou 3, et un défenseur écrit (js/gardien.js) qui part à 150–250 px du ballon (90–200 avant le 23 décembre : trop près, il prend le ballon avant toute décision, Pierre), dans n'importe quelle direction, et court à pleine
    // vitesse vers l'endroit où il peut prendre le ballon le plus tôt. Jamais pile sur la ligne de passe au départ (Pierre, 14 décembre : ce cas relève de la décision).
    if (palier === 18) { const u = rng(), L = layoutPasse(u < 0.3 ? 11 : u < 0.6 ? 12 : 13)(rng); if (!L) return null; const a = rng() * 2 * Math.PI, R = 150 + rng() * 100, def = { x: L.ball.x + Math.cos(a) * R, y: L.ball.y + Math.sin(a) * R };
      if (!abDedans(def, 20) || hyp(def.x - L.P.x, def.y - L.P.y) < 60 || hyp(def.x - L.B.x, def.y - L.B.y) < 45) return null;
      { const dx = L.B.x - L.ball.x, dy = L.B.y - L.ball.y, l = hyp(dx, dy) || 1, t = ((def.x - L.ball.x) * dx + (def.y - L.ball.y) * dy) / (l * l); if (t > 0 && t < 1 && Math.abs((def.x - L.ball.x) * dy - (def.y - L.ball.y) * dx) / l < 25) return null; }
      return { ...L, def, dvk: 0, court: true, info: 'passe, palier 8' }; }
    if (palier === 17) { const L = layoutPasse(rng() < 0.4 ? 11 : 12)(rng); if (!L) return null; const a = rng() * 2 * Math.PI, R = 35 + rng() * 35, def = { x: L.B.x + Math.cos(a) * R, y: L.B.y + Math.sin(a) * R };
      if (!abDedans(def, 20) || hyp(def.x - L.ball.x, def.y - L.ball.y) < 60) return null;
      // 14 décembre, 23 h 40 (Pierre : « c'est normal qu'ils perdent la balle, la correction dans le jeu viendra de la décision ») : mesuré, un marqueur placée entre
      // le ballon et la partenaire à moins de 25 px de la ligne de passe laisse 19 % de passes reçues (82 % à 25–40 px, 98 % au-delà). Ces tirages sont retirés.
      { const dx = L.B.x - L.ball.x, dy = L.B.y - L.ball.y, l = hyp(dx, dy) || 1, t = ((def.x - L.ball.x) * dx + (def.y - L.ball.y) * dy) / (l * l); if (t > 0 && t < 1 && Math.abs((def.x - L.ball.x) * dy - (def.y - L.ball.y) * dx) / l < 25) return null; }
      return { ...L, def, dvk: 0, info: 'passe, palier 7' }; }
    if (palier === 16) { const L4 = layoutPalier(4)(rng); if (!L4) return null; const vol = volBallon(Math.max(1, L4.D - 25)); return { ...L4, mur: L4.fam, fam: 'passe', qv: null, qd: null, vq: 0, vol, ref: vol * CT.VMAX, info: 'passe, palier 6' }; }
    if (palier >= 14) { const L3 = layoutPalier(3)(rng); if (!L3) return null; let qv = null, qd = null, vq = 0;
      if (palier === 15) { vq = 1.4 + rng() * 1.35; const hq = rng() * 6.2832; qd = { x: Math.cos(hq), y: Math.sin(hq) }; if (!abDedans({ x: L3.B.x + qd.x * vq * 150, y: L3.B.y + qd.y * vq * 150 }, 45)) return null; qv = { x: qd.x * vq, y: qd.y * vq };
        if (!passeAPortee(L3.A, { x: L3.B.x + qv.x * L3.tA, y: L3.B.y + qv.y * L3.tA }, qv)) return null; }   // palier 5 : même règle qu'au palier 3, comptée à partir du moment où le ballon arrive au point de rencontre (14 décembre)
      const vol = volBallon(Math.max(1, L3.D - 25)); return { ...L3, fam: 'passe', qv, qd, vq, vol, ref: vol * CT.VMAX, info: 'passe, palier ' + (palier - 10) }; }
    const lancee = palier >= 12, D = Math.round(80 + rng() * (palier === 12 ? 520 : palier === 13 ? 370 : 420)), a = rng() * 180, ang = Math.round(a / 30) * 30, sg = rng() < 0.5 ? 1 : -1, th = sg * a * Math.PI / 180;
    for (let essai = 0; essai < 300; essai++) {
      const B = { x: (rng() * 2 - 1) * (F.W - 60), y: (rng() * 2 - 1) * (F.H - 60) }, h = rng() * 6.2832, ch = Math.cos(h), sh = Math.sin(h), v0 = lancee ? 1.2 + rng() * 1.2 : 0;
      const S = { x: B.x - D * Math.cos(h + th), y: B.y - D * Math.sin(h + th) }, P = { x: S.x - ch * 25.5, y: S.y - sh * 25.5 };
      if (!abDedans(B, 60) || !abDedans(S, 60) || !abDedans(P, 60)) continue;
      let qv = null, vq = 0, qd = null;
      if (palier === 13) { vq = 1.4 + rng() * 1.35; const hq = rng() * 6.2832; qd = { x: Math.cos(hq), y: Math.sin(hq) }; if (!abDedans({ x: B.x + qd.x * vq * 150, y: B.y + qd.y * vq * 150 }, 45)) continue; qv = { x: qd.x * vq, y: qd.y * vq }; if (!passeAPortee(S, B, qv)) continue; }   // 150 images de course libre au moins, et jamais hors de portée d'une passe pendant la première seconde
      const vol = volBallon(Math.max(1, D - 25));
      return { fam: 'passe', D, ang, sg, th, B, P, pv: { x: ch * v0, y: sh * v0 }, ball: S, bv: { x: ch * v0, y: sh * v0 }, v0, qv, qd, vq, vol, ref: vol * CT.VMAX, info: 'passe, palier ' + (palier - 10) };
    }
    return null;
  };
  /* ---------- Le tir appris (Pierre, 15 décembre, 11 h 48 : « réfléchir aux paliers du tir » ; 16 décembre, 19 h 52 : « implémenter des exercices de tir ») ----------
     Même fabrique que la conduite et la passe. Les paliers de tir portent les numéros 21, 22… (21 = palier 1 du tir). Elle attaque le but de droite.
     Le geste est « tirer vers tel point » (Pierre, 11 décembre, 19 h 36 : « le geste de tir n'est pas frapper droit devant mais tirer vers tel point, le placement
     derrière le ballon en fait partie ») : chaque situation donne un point visé sur la ligne de but, que la décision choisira plus tard. Tir réussi : but, et le ballon
     passe la ligne à moins de CT.TIR_TOL (30 px) du point visé. Un but plus loin du point est noté « but, loin du point visé » : il ne compte pas, sinon le geste
     n'apprendrait pas à viser. Si le ballon touche l'adversaire (gardien ou défenseur), c'est manqué. 600 images : hors temps. Pas de règle de ballon perdu.
       palier 1 (21), à l'arrêt, but vide : ballon au contact, elle regarde n'importe où, point visé à 80–450 px (une frappe à l'arrêt porte à 594 px).
       palier 2 (22), lancée, but vide : elle et le ballon roulent déjà, point visé à 80–600 px (la frappe s'ajoute à la vitesse du ballon).
       palier 3 (23), angle fermé : départ du palier 1 ou 2, ballon à 60–82° de l'axe du but, à 80–300 px ; la ligne ballon → point visé passe à côté du premier poteau.
       palier 4 (24), ballon qui arrive : elle n'a pas le ballon, il roule vers elle (même tirage que le palier 3 de la conduite) : le tir en un temps.
       palier 5 (25), gardien immobile : sur sa ligne ou jusqu'à 40 px devant, jamais sur la ligne de tir (à 40 px au moins, et à 55 px au moins du point visé le long
                      de la ligne) : un gardien sur la trajectoire relève de la décision (règle de Pierre du 14 décembre pour la conduite et la passe).
       palier 6 (26), gardien qui traverse son but : elle part du côté du point visé et glisse vers l'autre poteau à 30–70 % de sa vitesse, sans s'adapter (comme la
                      partenaire qui court tout droit). Il faut choisir son moment : aucune situation n'est perdue d'avance, le point visé finit toujours découvert.
       palier 7 (27), sous pression : but vide, un défenseur court vers le ballon (même tirage que le palier 5 de la conduite), jamais entre le ballon et le point visé.
     Le repère de temps est le vol du ballon seul jusqu'au point visé après une frappe à fond. */
  const tirCoin = () => ({ x: -(F.W - 20), y: F.H - 40 });   // au tir, l'adversaire inutilisée est rangée en bas à gauche, loin du but attaqué
  const tirDedans = (p, mg) => Math.abs(p.x) <= F.W - mg && Math.abs(p.y) <= F.H - mg && hyp(p.x - tirCoin().x, p.y - tirCoin().y) > 200;
  const distSeg = (q, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / l2)); return hyp(q.x - a.x - t * dx, q.y - a.y - t * dy); };
  const layoutTir = (palier) => (rng) => {
    const C = { x: F.W, y: (rng() * 2 - 1) * (F.GY - 22) }, deg = Math.PI / 180;   // le point visé, sur la ligne de but
    const fiche = (S, P, pv, bv, v0, h, extra) => { const D = Math.round(hyp(C.x - S.x, C.y - S.y)), aT = Math.atan2(C.y - S.y, C.x - S.x), dd = Math.atan2(Math.sin(aT - h), Math.cos(aT - h)), vol = volBallon(Math.max(1, D));
      return { fam: 'tir', D, ang: Math.round(Math.abs(dd) / deg / 30) * 30, sg: dd < 0 ? -1 : 1, th: dd, B: C, P, pv, ball: S, bv, v0, vol, ref: vol * CT.VMAX, phi: Math.round(Math.abs(Math.atan2(C.y - S.y, C.x - S.x)) / deg), info: 'tir, palier ' + (palier - 20), ...extra }; };
    // un départ ballon au contact : à l'arrêt ou lancée, à D px du point visé, à phi de l'axe du but
    const contact = (lancee, Dmin, Dmax, phiMin, phiMax) => { for (let essai = 0; essai < 300; essai++) {
      const D = Dmin + rng() * (Dmax - Dmin), phi = (rng() < 0.5 ? -1 : 1) * (phiMin + rng() * (phiMax - phiMin)) * deg, S = { x: C.x - D * Math.cos(phi), y: C.y + D * Math.sin(phi) };
      const h = rng() * 6.2832, ch = Math.cos(h), sh = Math.sin(h), v0 = lancee ? 1.2 + rng() * 1.2 : 0, P = { x: S.x - ch * 25.5, y: S.y - sh * 25.5 };
      if (S.x > F.W - 35 || !tirDedans(S, 30) || !tirDedans(P, 30)) continue;
      if (Math.min(distSeg({ x: F.W, y: -F.GY }, S, C), distSeg({ x: F.W, y: F.GY }, S, C)) < F.POST + F.BR + 3) continue;   // la ligne de tir ne passe pas dans un poteau
      return { S, P, pv: { x: ch * v0, y: sh * v0 }, bv: { x: ch * v0, y: sh * v0 }, v0, h }; } return null; };
    if (palier === 24) { for (let essai = 0; essai < 400; essai++) {   // ballon qui arrive : A est le point de rencontre, à 80–400 px du point visé
        const D = 80 + rng() * 320, phi = (rng() * 2 - 1) * 60 * deg, A = { x: C.x - D * Math.cos(phi), y: C.y + D * Math.sin(phi) };
        const hp = rng() * 6.2832, vp = rng() < 0.3 ? 0 : 0.8 + rng() * 1.6, R = 150 + rng() * 200, ph = rng() * 6.2832, s = 2.5 + rng() * 2.5, T = R / (s * 0.8), k = 0.5 + rng() * 0.5, off = (rng() * 2 - 1) * 30;
        const P = { x: A.x - Math.cos(hp) * vp * T * k + Math.sin(ph) * off, y: A.y - Math.sin(hp) * vp * T * k - Math.cos(ph) * off }, b0 = { x: P.x + Math.cos(ph) * R, y: P.y + Math.sin(ph) * R }, dA = hyp(A.x - b0.x, A.y - b0.y);
        if (dA > 70 * s || dA < 60 || A.x > F.W - 35 || !tirDedans(b0, 40) || !tirDedans(A, 40) || !tirDedans(P, 40)) continue;
        const L = fiche(A, P, { x: Math.cos(hp) * vp, y: Math.sin(hp) * vp }, { x: (A.x - b0.x) / dA * s, y: (A.y - b0.y) / dA * s }, vp, vp > 0.3 ? hp : ph + Math.PI, { bal: { R: Math.round(R), s }, A, tA: dA / (s * 0.8) });
        return { ...L, ball: b0 }; } return null; }
    if (palier >= 28) { for (let essai = 0; essai < 300; essai++) {   // face au gardien écrit (js/gardien.js) : six départs sur dix à 80–320 px du but, les autres jusqu'à 750 px, tous les angles ; le but compte où qu'il entre
        const O2 = { x: F.W, y: 0 }, D = rng() < 0.6 ? 80 + rng() * 240 : 320 + rng() * 430, an = (rng() - 0.5) * 2.6, S = { x: F.W - Math.cos(an) * D, y: Math.max(-F.H + 40, Math.min(F.H - 40, Math.sin(an) * D)) };
        const h = rng() < 0.5 ? Math.atan2(-S.y, F.W - S.x) + (rng() - 0.5) : rng() * 6.2832, v0 = rng() < 0.5 ? 0 : rng() * 1.8, P = { x: S.x - Math.cos(h) * 25.5, y: S.y - Math.sin(h) * 25.5 }, v = { x: Math.cos(h) * v0, y: Math.sin(h) * v0 }, def = { x: F.W - 12, y: 0 };
        if (S.x > F.W - 35 || !tirDedans(S, 30) || !tirDedans(P, 20) || hyp(def.x - S.x, def.y - S.y) < 60 || hyp(def.x - P.x, def.y - P.y) < 60) continue;
        let def2 = null;
        if (palier === 29) { const a = Math.atan2(P.y, P.x - F.W) + (rng() * 2 - 1) * 1.57, R = 70 + rng() * 90; def2 = { x: P.x + Math.cos(a) * R, y: P.y + Math.sin(a) * R }; const ax = S.x - P.x, ay = S.y - P.y, bx = def2.x - P.x, by = def2.y - P.y; if ((ax * bx + ay * by) / (hyp(ax, ay) * hyp(bx, by)) > 0.5) continue; }   // dans le dos ou sur le côté, à 60° au moins du ballon
        if (palier === 30) { if (D < 220) continue; const a = Math.atan2(-S.y, F.W - S.x) + (rng() * 2 - 1) * 0.7, R = 90 + rng() * Math.min(160, D - 180); def2 = { x: S.x + Math.cos(a) * R, y: S.y + Math.sin(a) * R }; }   // entre le ballon et le but
        if (def2 && (!tirDedans(def2, 20) || hyp(def2.x - S.x, def2.y - S.y) < 55 || hyp(def2.x - def.x, def2.y - def.y) < 45)) continue;
        return { ...fiche(S, P, v, { ...v }, v0, h, { def, def2, dvk: 0, garde: 'écrit', ecrit: true, libre: true }), B: O2 }; } return null; }
    const lancee = palier === 22 || (palier !== 21 && rng() >= 0.4), K = palier === 23 ? contact(lancee, 80, 300, 60, 82) : contact(lancee, 80, palier === 22 ? 600 : 450, 0, 60); if (!K) return null;
    if (palier === 25 || palier === 26) {
      const cote = C.y < 0 ? -1 : 1, yMax = F.GY - F.PR;
      if (palier === 25) { const def = { x: F.W - 20 - rng() * 40, y: (rng() * 2 - 1) * yMax }; if (Math.abs(def.y - C.y) < 55 || distSeg(def, K.S, C) < 40 || hyp(def.x - K.S.x, def.y - K.S.y) < 70) return null;
        return fiche(K.S, K.P, K.pv, K.bv, K.v0, K.h, { def, dvk: 0, garde: 'immobile' }); }
      const def = { x: F.W - 20, y: cote * rng() * yMax }, vq = 0.3 + rng() * 0.4; if (hyp(def.x - K.S.x, def.y - K.S.y) < 70 || Math.abs(C.y + cote * yMax) < 55) return null;
      return fiche(K.S, K.P, K.pv, K.bv, K.v0, K.h, { def, dvk: 0, garde: 'traverse', gk: { yFin: -cote * yMax, v: vq } }); }
    if (palier === 27) { const a = Math.atan2(K.P.y - C.y, K.P.x - C.x) + (rng() * 2 - 1) * 1.92, R = 70 + rng() * 90, def = { x: K.P.x + Math.cos(a) * R, y: K.P.y + Math.sin(a) * R }, dvk = 0.45 + rng() * 0.35;
      if (!tirDedans(def, 30) || distSeg(def, K.S, C) < 25) return null;
      { const ax = K.S.x - K.P.x, ay = K.S.y - K.P.y, bx = def.x - K.P.x, by = def.y - K.P.y; if ((ax * bx + ay * by) / ((hyp(ax, ay) || 1) * (hyp(bx, by) || 1)) > 0.5) return null; }   // comme au palier 5 de la conduite : elle part à 60° au moins du ballon
      return fiche(K.S, K.P, K.pv, K.bv, K.v0, K.h, { def, dvk, pression: true }); }
    return fiche(K.S, K.P, K.pv, K.bv, K.v0, K.h, {});
  };
  const PALIERS = [['tir1', 21, '1 · À l\'arrêt, but vide', 'Palier 1 du tir appris : elle est à l\'arrêt, le ballon au contact, et doit l\'envoyer au point visé dans le but, le plus vite possible. Le point est à 80–450 px ; elle regarde dans n\'importe quelle direction.'],
    ['tir2', 22, '2 · Lancée, but vide', 'Palier 2 du tir appris : elle et le ballon roulent déjà. Le point visé peut être jusqu\'à 600 px : en course, la frappe s\'ajoute à la vitesse du ballon.'],
    ['tir3', 23, '3 · Angle fermé', 'Palier 3 du tir appris : le ballon est sur le côté du but, à 60–82° de son axe et à 80–300 px. La fenêtre entre les poteaux est étroite : le tir doit être précis.'],
    ['tir4', 24, '4 · Ballon qui arrive', 'Palier 4 du tir appris : elle n\'a pas le ballon, il roule vers elle, et elle a déjà décidé de tirer. La frappe s\'ajoute à la vitesse du ballon qui arrive : c\'est le tir en un temps.'],
    ['tir5', 25, '5 · Gardien immobile', 'Palier 5 du tir appris : un gardien immobile se tient sur sa ligne ou un peu devant. Elle n\'est jamais sur la ligne de tir (ce cas relève de la décision, pas du geste), mais elle peut en être proche : si le ballon la touche, le tir est arrêté.'],
    ['tir6', 26, '6 · Gardien qui traverse', 'Palier 6 du tir appris : le gardien part du côté du point visé et glisse vers l\'autre poteau, à vitesse constante, sans s\'adapter. Il faut choisir son moment : tirer trop tôt, c\'est tirer sur elle.'],
    ['tir7', 27, '7 · Sous pression', 'Palier 7 du tir appris : but vide, mais un défenseur part derrière elle ou sur le côté et court vers le ballon. Si elle le touche, le tir est manqué.'],
    ['tir8', 28, '8 · Face au gardien', 'Palier 8 : marquer face au gardien écrit, qui lit les tirs. Il se place sur la bissectrice de l\'angle entre le ballon et les poteaux, sort de 22 à 70 px, et court couper la trajectoire dès que le ballon file vers son but. Le but compte où qu\'il entre ; un ballon touché par le gardien est un tir arrêté.'],
    ['tir9', 29, '9 · Gardien, défenseur dans le dos', 'Palier 9 : le gardien du palier 8, et un défenseur qui part derrière lui ou sur le côté, à 70–160 px. Il court à pleine vitesse vers l\'endroit où il peut prendre le ballon le plus tôt. S\'il touche le ballon, c\'est perdu.'],
    ['tir10', 30, '10 · Gardien, défenseur devant', 'Palier 10 : le même défenseur, mais il part entre le ballon et le but, à 90–250 px.'],
    ['passe1', 11, '1 · À l\'arrêt, partenaire immobile', 'Palier 1 de la passe apprise : elle est à l\'arrêt, le ballon au contact, et doit l\'envoyer à une partenaire immobile, le plus vite possible. La partenaire est à distance variable, devant, sur le côté ou derrière.'],
    ['passe2', 12, '2 · En course, partenaire immobile', 'Palier 2 de la passe apprise : elle et le ballon roulent déjà. La partenaire est immobile, jusqu\'à 600 px : en course, la frappe s\'ajoute à la vitesse du ballon et les passes longues deviennent possibles.'],
    ['passe4', 14, '4 · En réception, partenaire immobile', 'Palier 4 de la passe apprise : elle n\'a pas le ballon, il roule vers elle, et elle a déjà décidé de passer à une partenaire immobile. La frappe s\'ajoute à la vitesse du ballon qui arrive : c\'est la passe en une touche.'],
    ['passe5', 15, '5 · En réception, partenaire en course', 'Palier 5 de la passe apprise : le ballon roule vers elle, et la partenaire court tout droit sans s\'adapter.'],
    ['passe8', 18, '8 · Sous pression', 'Palier 8 de la passe : un défenseur part à 150–250 px du ballon et court à pleine vitesse vers l\'endroit où il peut le prendre le plus tôt. S\'il touche le ballon, la passe est interceptée.'],
    ['passe7', 17, '7 · Partenaire marquée', 'Palier 7 de la passe apprise : un marqueur immobile se tient à côté de la partenaire. Si le ballon la touche, la passe est interceptée. Elle n\'est jamais pile sur la ligne de passe (ce cas relève de la décision, pas du geste), mais elle peut en être tout près : la passe doit être précise.'],
    ['passe6', 16, '6 · Face au mur, partenaire dans le dos', 'Palier 6 de la passe apprise : elle est face à un mur ou dans un coin avec le ballon, et la partenaire, immobile, est dans son dos. Se retourner puis passer, ou passer par le mur : à elle de trouver le plus rapide.'],
    ['passe3', 13, '3 · En course, partenaire en course', 'Palier 3 de la passe apprise : elle et le ballon roulent déjà, et la partenaire court tout droit sans s\'adapter. Il faut passer dans sa course : viser où elle sera. La partenaire reste à portée d\'une passe pendant la première seconde : aucune situation n\'est perdue d\'avance.'],
    ['cond1', 1, '1 · À l\'arrêt', 'Palier 1 de la conduite apprise : elle est à l\'arrêt, le ballon au contact, et doit l\'amener au point B le plus vite possible.'],
    ['cond2', 2, '2 · Lancée', 'Palier 2 de la conduite apprise : elle et le ballon roulent déjà. Le point B est devant, sur le côté ou derrière : il faut changer de cap.'],
    ['cond3', 3, '3 · Ballon qui arrive', 'Palier 3 de la conduite apprise : elle n\'a pas le ballon. Il roule vers elle, et elle sait déjà où l\'emmener : c\'est le contrôle en mouvement.'],
    ['cond4b', 4.5, '4b · Le ballon revient du mur', 'Palier intermédiaire de la conduite apprise : face à un bord, l\'exercice frappe le ballon contre le mur à sa place, dès la première image, fort (80 à 100 %) et presque perpendiculairement au mur (5 à 20°, du côté de B). Ensuite c\'est elle qui joue : courir vers B et prendre le ballon dans sa course.'],
    ['cond5', 5, '5 · Sous pression', 'Palier 5 de la conduite apprise : un défenseur part derrière elle ou sur le côté et court vers le ballon, plus ou moins vite. Elle doit amener le ballon en B sans se le faire prendre : si le défenseur touche le ballon, il est perdu.'],
    ['cond4', 4, '4 · Mur, puis coin', 'Palier 4 de la conduite apprise : le ballon est contre un bord ou dans un coin, elle regarde le bord, et le point B est derrière elle, vers l\'intérieur du terrain. Il faut repartir à l\'opposé.']];
  /* Les exemples de passe au mur montrés dans le labo (demande de Pierre, 13 décembre, 23 h 13) : ce sont ceux que le réseau a reçus à imiter (outils/conduite/imite.js).
     Un pilote d'outil tourne autour du ballon jusqu'à l'axe voulu, frappe contre le mur, court vers B pendant quelques images, puis le réseau de conduite reprend.
     L'axe, la force et la durée de la course sont choisis trajet par trajet : on essaie 108 combinaisons et on garde la plus rapide, si elle bat le réseau seul d'au moins 5 images. */
  const exVers = (ux, uy, fr) => [Math.max(-uy, 0), Math.max(uy, 0), Math.max(-ux, 0), Math.max(ux, 0), fr || 0];
  function exPilote(p, b, phi, k) {
    const horiz = F.W - Math.abs(b.x) < F.H - Math.abs(b.y), nx = horiz ? Math.sign(b.x) : 0, ny = horiz ? 0 : Math.sign(b.y), tx = -ny, ty = nx;
    const ux = Math.cos(phi) * nx + Math.sin(phi) * tx, uy = Math.cos(phi) * ny + Math.sin(phi) * ty, aT = Math.atan2(-uy, -ux), aC = Math.atan2(p.y - b.y, p.x - b.x);
    let da = Math.atan2(Math.sin(aT - aC), Math.cos(aT - aC)); const L = hyp(p.x - b.x, p.y - b.y) || 1;
    if (Math.abs(da) < 0.10) return exVers((b.x - p.x) / L, (b.y - p.y) / L, k);
    da = Math.max(-0.45, Math.min(0.45, da)); const gx = b.x + 29.5 * Math.cos(aC + da), gy = b.y + 29.5 * Math.sin(aC + da), l = hyp(gx - p.x, gy - p.y) || 1; return exVers((gx - p.x) / l, (gy - p.y) / l, 0);
  }
  function exTouches(d, m, p) {
    const ch = d.exChoix && d.exChoix[d.rep], b = m.ball; if (p.lock && !d.exF) { d.exF = true; d.exT = d.phaseT; }
    if (ch && !d.exF && d.phaseT < 90) return exPilote(p, b, ch.phi * Math.PI / 180, ch.k);
    if (ch && ch.tw && d.exF && d.phaseT - d.exT < ch.tw) { const l = hyp(d.B.x - p.x, d.B.y - p.y) || 1; return exVers((d.B.x - p.x) / l, (d.B.y - p.y) / l, 0); }
    return PF.conduite.touches(m, p, d.B, null);
  }
  Dr.exemplesMur = (key, prof, seed, opts) => {
    const joue = (choix) => { const d = Dr.create(key, prof, seed, opts || {}); d.reseau = !choix; d.exemple = !!choix; d.exChoix = choix; let g = 0; while (!d.done && g++ < 8 * 700) Dr.tick(d); return d; };
    const d0 = joue(null), sits = d0.L.sits, base = d0.results.map((r) => (r.ok ? r.t : 9999)), best = sits.map((s, i) => ({ t: base[i], c: null }));
    const cote = sits.map((s) => { const b = s.ball, horiz = F.W - Math.abs(b.x) < F.H - Math.abs(b.y), nx = horiz ? Math.sign(b.x) : 0, ny = horiz ? 0 : Math.sign(b.y); return ((s.B.x - b.x) * -ny + (s.B.y - b.y) * nx) < 0 ? -1 : 1; });
    for (const ph of [0, 10, 15, 20, 30, 45]) for (const k of [0.6, 0.8, 1]) for (const tw of [0, 15, 30, 45, 60, 80]) { const ch = sits.map((s, i) => ({ phi: cote[i] * ph, k, tw })), r = joue(ch).results;
      r.forEach((x, i) => { if (x.ok && x.t < best[i].t) best[i] = { t: x.t, c: ch[i] }; }); }
    return { choix: best.map((b, i) => (b.c && b.t <= base[i] - 5 ? b.c : null)), base, temps: best.map((b) => b.t) };
  };
  for (const [key, palier, label, txt] of PALIERS) {
    const tir = palier > 20, passe = palier > 10 && !tir, G = () => (palier >= 28 ? PF.finition : tir ? PF.tir : passe ? PF.passe : PF.conduite);   // le geste joué : passe ou conduite
    const O = DR[key] = {
      label, timeout: 400, defLabel: palier >= 28 ? 'Gardien' : 'Rangée', pitch: true, toGoal: true, sansAides: true, clavier: true, n: 8, after: 45, CT, palier, geste: palier >= 28 ? 'finition' : tir ? 'tir' : passe ? 'passe' : 'conduite', exemples: palier === 4,
      desc: tir ? txt + ' Huit tirs, joués par le réseau de tir (premier réseau du 19 décembre 2026) ; au clavier : flèches ou ZQSD pour courir, Espace pour frapper, Maj pour doser à 50 %. '
        + 'Tir réussi : but, et le ballon passe la ligne à moins de ' + CT.TIR_TOL + ' px du point visé (le cercle jaune). La frappe part toujours dans l\'axe elle → ballon.'
        : passe ? txt + ' Huit passes. « Qui joue » : le réseau de passe, ou toi au clavier (flèches ou ZQSD pour courir, Espace pour frapper ; avec Maj, les touches sont dosées à 50 %). '
        + 'Passe réussie : le ballon touche la partenaire. La frappe part toujours dans l\'axe elle → ballon : pour passer sur le côté ou derrière, il faut d\'abord se replacer.'
        : txt + ' Huit trajets. « Qui joue » : le réseau de conduite, ou toi au clavier (flèches ou ZQSD pour courir, Espace pour frapper ; avec Maj, les touches sont dosées à 50 %). '
        + 'Le pavé en haut à gauche du terrain montre les cinq touches et leur intensité. Arrivée : ballon dans le cercle et à moins de 45 px d\'elle ; ballon à plus de ' + (palier >= 4 && palier < 5 ? '250 px d\'elle : perdu (elle a le droit de jouer avec le mur).' : '60 px d\'elle : perdu.'),
      build(rng) { const sits = [], lay = tir ? layoutTir(palier) : passe ? layoutPasse(palier) : layoutPalier(palier); for (let i = 0; i < O.n; i++) { let L = null; while (!L) L = lay(rng); sits.push(L); } return { cones: [], steps: [], sits, start: sits[0].ball, info: `${sits.length} ${tir ? 'tirs' : 'trajets'}` }; },
      teams: (prof) => { const q = Dr.defenderProfile(PF.niveauAdv || 100); q.name = palier === 25 || palier === 26 || palier >= 28 ? 'Gardien' : palier === 27 || palier === 18 ? 'Défenseur' : 'Rangée'; if (palier >= 29) { const q2 = Dr.defenderProfile(PF.niveauAdv || 100); q2.name = 'Défenseur'; return [[prof], [q, q2]]; } if (!passe) return [[prof], [q]]; const pa = JSON.parse(JSON.stringify(prof)); pa.name = 'Partenaire'; return [[prof, pa], [q]]; },
      setup(d) {
        const m = d.m; d.adv2 = palier >= 29 ? m.players[2] : null; d.adv = palier >= 29 ? m.players[1] : m.players[m.players.length - 1]; d.part = passe ? m.players[1] : null;   // l'adversaire rangée dans un coin ; la partenaire (passe)
        Object.assign(d, { brs: m.players.map((q, i) => brain(q, 61.7 + i * 2.3)), rep: 0, results: [], phase: 'play', phaseT: 0, carrier: 0 });
        m.ai = { teams: [{ roles: {}, phase: 'att' }, { roles: {}, phase: 'def' }], brains: d.brs, pass: null };
        d.adv.slot = 1; m.horsJeu = {}; m.horsJeu[d.adv.id] = 1; if (d.adv2) { d.adv2.slot = 2; m.horsJeu[d.adv2.id] = 1; }
        O.rep(d);
      },
      rep(d) {
        const m = d.m, L = d.L.sits[d.rep], p = m.players[0], b = m.ball, c = tir ? tirCoin() : abCoin(); if (tir) { m.phase = 'play'; m.goalT = 0; }   // après un but, le moteur attend puis remet en jeu : au tir, on repart tout de suite
        place(p, L.P.x, L.P.y); p.vx = L.pv.x; p.vy = L.pv.y; p.lock = false; p.kicking = false; place(b, L.ball.x, L.ball.y); b.vx = L.bv.x; b.vy = L.bv.y; place(d.adv, L.def ? L.def.x : c.x, L.def ? L.def.y : c.y); d.adv.vx = 0; d.adv.vy = 0; m.lastTouch = null; if (d.adv2) { place(d.adv2, L.def2.x, L.def2.y); d.adv2.vx = 0; d.adv2.vy = 0; }
        if (d.part) { place(d.part, L.B.x, L.B.y); d.part.vx = L.qv ? L.qv.x : 0; d.part.vy = L.qv ? L.qv.y : 0; d.part.lock = false; d.part.kicking = false; }
        resetHist(m); d.trail.length = 0; d.brs[p.id].action = { type: 'support', spot: L.B, label: '' };
        Object.assign(d, { phase: 'play', phaseT: 0, B: L.B, fam: L.fam, S: { x: b.x, y: b.y }, loin: 0, dmax: 0, touches: CT.ZERO, touche: palier !== 3 && palier !== 24, kOK: false, exF: false, exT: 0 });   // touche : elle a déjà eu le ballon (au palier 3, pas avant son premier contact)
      },
      // qui tient les touches : un outil (d.impose), le réseau de conduite (d.reseau), sinon le clavier du labo (d.clavier, que la page renseigne à chaque image)
      think(d) {
        const m = d.m, p = m.players[0], L = d.L.sits[d.rep], inp = [];
        let T = CT.ZERO;
        if (L && L.k && d.phase === 'play' && !d.kOK) { if (p.lock || d.phaseT > 6) d.kOK = true; }   // palier 4b : l'exercice frappe à sa place, puis lui rend la main
        if (L && L.k && d.phase === 'play' && !d.kOK) { const l = hyp(m.ball.x - p.x, m.ball.y - p.y) || 1, ux = (m.ball.x - p.x) / l, uy = (m.ball.y - p.y) / l; T = [Math.max(-uy, 0), Math.max(uy, 0), Math.max(-ux, 0), Math.max(ux, 0), L.k]; }
        else if (d.tas && L && d.phase === 'play' && (d.tasRep === d.rep || ((d.tasRep = d.rep), (d.tasI = 0), true)) && d.tas[d.rep] && d.tas[d.rep].seq && d.tas[d.rep].seq[d.tasI]) T = d.tas[d.rep].seq[d.tasI++];   // le meilleur trajet trouvé par recherche (TAS, js/tas-donnees.js), rejoué image par image ; ensuite le réseau reprend
        else if (d.exemple && L && d.phase === 'play' && PF.conduite && PF.conduite.pret()) T = exTouches(d, m, p);   // l'exemple montré dans le labo
        else if (d.impose) T = d.impose;
        else if (L && d.phase === 'play' && d.reseau && G() && G().pret()) T = G().touches(m, p, passe ? d.part : d.B, L.def ? d.adv : null, d.adv2);   // le réseau du geste (js/conduite-reseau.js ou js/passe-reseau.js)
        else if (L && d.phase === 'play') T = d.clavier || CT.ZERO;
        d.touches = T; inp[p.id] = { t: T }; inp[d.adv.id] = { t: CT.ZERO }; if (d.adv2) inp[d.adv2.id] = { t: L && d.phase === 'play' ? PF.gardien.defend(m, d.adv2) : CT.ZERO };
        if (L && L.court && d.phase === 'play') inp[d.adv.id] = { t: PF.gardien.defend(m, d.adv) };   // passe, palier 8 : le défenseur écrit
        else if (L && L.ecrit && d.phase === 'play') inp[d.adv.id] = { t: PF.gardien.touches(m, d.adv, 1) };   // palier 8 : le gardien écrit
        else if (L && L.gk && d.phase === 'play') { const q = d.adv, dy = Math.abs(L.gk.yFin - q.y) > 3 ? Math.sign(L.gk.yFin - q.y) * L.gk.v : 0; inp[q.id] = { t: [Math.max(-dy, 0), Math.max(dy, 0), 0, 0, 0] }; }   // tir, palier 6 : le gardien glisse le long de sa ligne jusqu'à l'autre poteau
        else if (L && L.def && d.phase === 'play') { const q = d.adv, l = hyp(m.ball.x - q.x, m.ball.y - q.y) || 1, dx = (m.ball.x - q.x) / l * L.dvk, dy = (m.ball.y - q.y) / l * L.dvk;   // palier 5 : le défenseur court vers le ballon, à sa vitesse
          inp[q.id] = { t: [Math.max(-dy, 0), Math.max(dy, 0), Math.max(-dx, 0), Math.max(dx, 0), 0] }; }
        if (d.part) { const q = d.part, X = L && L.qd && d.phase === 'play' && abDedans(q, 40) ? L.vq / CT.VMAX : 0, dx = X ? L.qd.x * X : 0, dy = X ? L.qd.y * X : 0;   // la partenaire : immobile, ou tout droit à sa vitesse (elle s'arrête près des lignes)
          inp[q.id] = { t: X ? [Math.max(-dy, 0), Math.max(dy, 0), Math.max(-dx, 0), Math.max(dx, 0), 0] : CT.ZERO }; }
        return inp;
      },
      rules(d) {
        const m = d.m, b = m.ball, p = m.players[0], L = d.L.sits[d.rep]; if (!L) return;
        d.phaseT++;
        if (d.phase === 'after') { if (d.phaseT >= O.after) { d.rep++; if (d.rep >= d.L.sits.length) { d.done = true; d.ok = d.results.every((r) => r.ok); } else O.rep(d); } return; }
        const dpb = hyp(b.x - p.x, b.y - p.y);
        if (!d.touche && m.lastTouch === p) d.touche = true;
        if (passe) d.B = { x: d.part.x, y: d.part.y };   // la cible suit la partenaire
        const fin = (r) => { if (d.tas && d.tas[d.rep] && r.out) r = { ...r, out: r.out + ' · le réseau : ' + (d.tas[d.rep].reseau ? d.tas[d.rep].reseau + ' images' : 'manqué') }; d.results.push({ fam: d.fam, D: L.D, ang: L.ang, sg: L.sg, v0: L.v0, vq: L.vq, k: L.k, phiK: L.phiK, phi: L.phi, garde: L.garde, pression: L.pression, ex: d.exemple ? (d.exChoix && d.exChoix[d.rep] ? `frappe à ${Math.round(100 * d.exChoix[d.rep].k)} %, axe à ${Math.abs(d.exChoix[d.rep].phi)}°, ${d.exChoix[d.rep].tw} images de course` : 'pas de mur') : null, tBase: d.exemple && d.exBase ? d.exBase[d.rep] : null, ref: L.ref, vol: L.vol, bal: L.bal, t: d.phaseT, ok: false, lost: false, loin: d.loin / Math.max(1, d.phaseT), dmax: d.dmax, dArr: dpb, vArr: hyp(b.vx, b.vy), ...r, goal: !!r.ok }); d.phase = 'after'; d.phaseT = 0; };
        if (passe) {   // passe réussie : le ballon touche la partenaire
          const q = d.part, vb = hyp(b.vx, b.vy), touchee = hyp(b.x - q.x, b.y - q.y) <= F.PR + F.BR + 0.6; if (!touchee) d.vAv = vb;
          if (L.def && !touchee && hyp(b.x - d.adv.x, b.y - d.adv.y) <= F.PR + F.BR + 0.6) return fin({ lost: true, out: 'Passe interceptée' });   // palier 7 : le marqueur a touché le ballon
          if (touchee) return fin({ ok: true, out: 'Passe reçue', vArr: d.vAv || vb });
          if (d.phaseT >= CT.TMAX) return fin({ out: 'Manquée' });
          return;
        }
        if (tir) {   // tir réussi : but, à moins de CT.TIR_TOL du point visé
          if (d.adv2 && hyp(b.x - d.adv2.x, b.y - d.adv2.y) <= F.PR + F.BR + 0.6) return fin({ lost: true, out: 'Ballon pris' });
          if (L.def && hyp(b.x - d.adv.x, b.y - d.adv.y) <= F.PR + F.BR + 0.6) return fin({ lost: true, out: L.garde ? 'Arrêt du gardien' : 'Ballon pris' });
          if (Math.abs(b.x) > F.W && Math.abs(b.y) < F.GY) { if (b.x < 0) return fin({ lost: true, out: 'Contre son camp' }); const ecart = Math.abs(b.y - L.B.y), ok = L.libre || ecart <= CT.TIR_TOL;
            return fin({ ok, but: true, ecart, out: ok ? 'But' : 'But, loin du point visé' }); }
          if (d.phaseT >= CT.TMAX) return fin({ out: d.touche ? 'Hors temps' : 'Ballon jamais touché' });
          return;
        }
        if (d.touche) { if (dpb > d.dmax) d.dmax = dpb; if (dpb > CT.PRES) d.loin++; }
        if (L.def && hyp(b.x - d.adv.x, b.y - d.adv.y) <= F.PR + F.BR + 0.6) return fin({ lost: true, out: 'Ballon pris' });   // palier 5 : le défenseur a touché le ballon
        if (d.touche && dpb > (palier >= 4 && palier < 5 ? CT.LOST4 : CT.LOST)) return fin({ lost: true, out: 'Ballon perdu' });
        if (hyp(b.x - d.B.x, b.y - d.B.y) <= CT.ARR && dpb <= CT.PRES) return fin({ ok: true, out: 'Arrivée' });
        if (d.phaseT >= CT.TMAX) return fin({ out: d.touche ? 'Hors temps' : 'Ballon jamais touché' });
      },
      score(d) {
        const rs = d.results, n = d.L.sits.length, ok = rs.filter((r) => r.ok), lostN = rs.filter((r) => r.lost).length, tM = ok.length ? ok.reduce((s, r) => s + r.t, 0) / ok.length : 0;
        return { time: d.t / 60, whip: 0, lost: lostN, touch: 0, miss: rs.length - ok.length, stops: 0, ok: d.done && ok.length === rs.length, prog: rs.length / n, n, succ: ok.length, goals: ok.length, tM, total: tM / 60 + 10 * (rs.length - ok.length),
          res: `${ok.length}/${rs.length} ${tir ? 'tirs au point visé' : passe ? 'passes reçues' : 'arrivées'}` + (ok.length ? ` · ${Math.round(tM)} images en moyenne (${(tM / 60).toFixed(1).replace('.', ',')} s)` : '') + ` · ${lostN} ballon${lostN > 1 ? 's' : ''} perdu${lostN > 1 ? 's' : ''}` };
      },
      hud(d) {
        const L = d.L.sits[d.rep], n = d.L.sits.length, last = d.results[d.results.length - 1], cote = (r) => r.ang === 0 || r.ang === 180 ? '' : r.sg > 0 ? ' à droite' : ' à gauche';
        return { clock: `${tir ? 'Tir' : passe ? 'Passe' : 'Trajet'} ${Math.min(d.rep + 1, n)} / ${n}` + (d.phase === 'play' ? (d.phaseT === 0 && !d.reseau && !d.exemple ? ' · appuie sur une touche' : ` · ${d.phaseT} images`) : ''),
          pen: (d.exemple ? (d.exChoix && d.exChoix[d.rep] ? `Exemple : frappe à ${Math.round(100 * d.exChoix[d.rep].k)} %, axe à ${Math.abs(d.exChoix[d.rep].phi)}° de la perpendiculaire, puis ${d.exChoix[d.rep].tw} images de course vers B` : 'Exemple : pas de mur ici, le réseau seul fait aussi bien') + (d.exBase && d.exBase[d.rep] < 9999 ? ` · le réseau seul : ${d.exBase[d.rep]} images · ` : ' · ') : '') + (L ? `${tir ? 'Point visé' : passe ? 'Partenaire' : 'B'} à ${L.D} px, ${L.ang}°${cote(L)}` + (tir ? ` · à ${L.phi}° de l'axe du but` + (L.garde === 'immobile' ? ' · gardien immobile' : L.ecrit ? ' · gardien qui lit les tirs' : L.garde ? ` · gardien à ${Math.round(100 * L.gk.v)} % de sa vitesse` : L.pression ? ' · défenseur à ' + Math.round(100 * L.dvk) + ' %' : '') + (L.bal ? ' · ballon qui arrive' : L.v0 ? ', lancée' : ', à l\'arrêt') : '') + (tir ? '' : L.fam === 'retour' ? ` · frappe de l'exercice à ${Math.round(100 * L.k)} %, axe à ${L.phiK}°` : L.fam === 'mur' || L.fam === 'coin' ? (L.fam === 'coin' ? ' · dans un coin' : ' · face à un bord') + (L.v0 ? ', lancée' : ', à l\'arrêt') : L.bal ? ` · ballon parti de ${L.bal.R} px à ${L.bal.s.toFixed(1).replace('.', ',')} px par image` : L.v0 ? ` · lancée à ${L.v0.toFixed(1).replace('.', ',')} px par image` : '') : '') + (last ? ` · dernier : ${last.out.toLowerCase()}` + (last.ok ? ` en ${last.t} images` : '') + (last.but ? ` (à ${Math.round(last.ecart)} px du point)` : '') : '') };
      },
      endText: (d) => O.score(d).res,
      panel(d) {
        const rows = d.results.map((r, i) => { const ref = Math.round((r.ref || r.D) / CT.VMAX), cote = r.ang === 0 || r.ang === 180 ? '' : r.sg > 0 ? ' à droite' : ' à gauche';
          return `<tr><td>${i + 1}</td><td>${r.D} px</td><td>${r.ang}°${cote}</td><td>${r.fam === 'retour' ? 'frappe de l\'exercice à ' + Math.round(100 * r.k) + ' %, axe à ' + r.phiK + '°' : r.fam === 'mur' || r.fam === 'coin' ? (r.fam === 'coin' ? 'dans un coin' : 'face à un bord') + (r.v0 ? ', lancée' : ', à l\'arrêt') : r.bal ? 'ballon de ' + r.bal.R + ' px, ' + r.bal.s.toFixed(1).replace('.', ',') + ' px/image' : r.v0 ? r.v0.toFixed(1).replace('.', ',') + ' px/image' : 'à l\'arrêt'}</td><td>${r.out}</td><td>${r.ok ? r.t : '–'}</td><td>${ref}</td><td>${r.ok ? '× ' + (r.t / ref).toFixed(1).replace('.', ',') : '–'}</td><td>${Math.round(r.dmax)} px</td>${r.ex ? `<td>${r.ex}</td><td>${r.tBase < 9999 ? r.tBase : '–'}</td>` : ''}</tr>`; }).join('');
        if (tir) return { title: 'Les tirs', note: 'Images : entre le départ et le moment où le ballon passe la ligne de but (60 images = 1 seconde). « Vol du ballon seul » : le temps que mettrait le ballon jusqu\'au point visé après une frappe à fond, à l\'arrêt et déjà dans l\'axe ; c\'est un repère, pas une limite. « Écart » : distance entre le point visé et l\'endroit où le ballon a passé la ligne ; au-delà de ' + CT.TIR_TOL + ' px, le but ne compte pas. L\'angle est celui du point visé par rapport à la direction où elle regarde au départ.',
          html: '<thead><tr><th></th><th>Point visé à</th><th>Angle</th><th>Axe du but</th><th>Départ</th><th>Résultat</th><th>Images</th><th>Vol du ballon seul</th><th>Rapport</th><th>Écart</th></tr></thead><tbody>' + d.results.map((r, i) => `<tr><td>${i + 1}</td><td>${r.D} px</td><td>${r.ang}°${r.ang === 0 || r.ang === 180 ? '' : r.sg > 0 ? ' à droite' : ' à gauche'}</td><td>${r.phi}°</td><td>${r.bal ? 'ballon qui arrive de ' + r.bal.R + ' px' : r.v0 ? 'lancée' : 'à l\'arrêt'}${r.garde === 'immobile' ? ', gardien immobile' : r.garde === 'écrit' ? ', gardien qui lit les tirs' : r.garde ? ', gardien qui traverse' : r.pression ? ', sous pression' : ''}</td><td>${r.out}</td><td>${r.ok ? r.t : '–'}</td><td>${Math.round(r.vol)}</td><td>${r.ok ? '× ' + (r.t / r.vol).toFixed(1).replace('.', ',') : '–'}</td><td>${r.but ? Math.round(r.ecart) + ' px' : '–'}</td></tr>`).join('') + '</tbody>' };
        if (passe) return { title: 'Les passes', note: 'Images : entre le départ et le moment où le ballon touche la partenaire (60 images = 1 seconde). « Vol du ballon seul » : le temps que mettrait le ballon après une frappe à fond, à l\'arrêt et déjà dans l\'axe. C\'est un repère, pas une limite : en poussant d\'abord le ballon pour prendre de l\'élan, la frappe s\'ajoute à sa vitesse et la passe va plus vite (rapport sous 1). L\'angle est celui de la partenaire par rapport à la direction où la passeuse regarde au départ.',
          html: '<thead><tr><th></th><th>Partenaire à</th><th>Angle</th><th>Départ</th><th>Résultat</th><th>Images</th><th>Vol du ballon seul</th><th>Rapport</th><th>Vitesse à l\'arrivée</th></tr></thead><tbody>' + d.results.map((r, i) => `<tr><td>${i + 1}</td><td>${r.D} px</td><td>${r.ang}°${r.ang === 0 || r.ang === 180 ? '' : r.sg > 0 ? ' à droite' : ' à gauche'}</td><td>${r.bal ? 'ballon qui arrive de ' + r.bal.R + ' px' : r.v0 ? 'lancée' : 'à l\'arrêt'}${r.vq ? ', partenaire à ' + r.vq.toFixed(1).replace('.', ',') + ' px/image' : ''}</td><td>${r.out}</td><td>${r.ok ? r.t : '–'}</td><td>${Math.round(r.vol)}</td><td>${r.ok ? '× ' + (r.t / r.vol).toFixed(1).replace('.', ',') : '–'}</td><td>${r.ok ? r.vArr.toFixed(1).replace('.', ',') + ' px/image' : '–'}</td></tr>`).join('') + '</tbody>' };
        return { title: 'Les trajets', note: 'Images : entre le départ et l\'arrivée (60 images = 1 seconde). « Course sans ballon » : le temps qu\'elle mettrait à courir tout droit jusqu\'à B à pleine vitesse, sans ballon (au palier 3 : jusqu\'au point de rencontre, puis jusqu\'à B) ; c\'est un repère, personne ne peut faire mieux. Ballon au contact : 25 px.',
          html: '<thead><tr><th></th><th>B à</th><th>Angle</th><th>Départ</th><th>Résultat</th><th>Images</th><th>Course sans ballon</th><th>Rapport</th><th>Ballon au plus loin</th>' + (d.results.some((r) => r.ex) ? '<th>L\'exemple</th><th>Le réseau seul, en images</th>' : '') + '</tr></thead><tbody>' + rows + '</tbody>' };
      },
      draw(ctx, d, { circle }) {
        const B = d.B, L = d.L.sits[d.rep];
        if (L && !d.done && B) {
          const last = d.results[d.results.length - 1], fini = d.phase === 'after' && last, col = fini ? (last.ok ? '#7be08a' : '#e5584a') : '#ffe066';
          ctx.strokeStyle = 'rgba(255,224,102,.45)'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(d.S.x, d.S.y); ctx.lineTo(B.x, B.y); ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(255,255,255,.75)'; circle(d.S.x, d.S.y, 3); ctx.fill();
          ctx.fillStyle = fini && last.ok ? 'rgba(123,224,138,.22)' : 'rgba(255,224,102,.18)'; circle(B.x, B.y, tir ? CT.TIR_TOL : CT.ARR); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.stroke();
          ctx.fillStyle = col; if (!passe) { circle(B.x, B.y, 3); ctx.fill(); } ctx.font = '700 13px Rubik, sans-serif'; ctx.textAlign = 'center'; ctx.textAlign = tir ? 'right' : 'center'; ctx.fillText(palier >= 28 ? 'but libre' : tir ? 'point visé' : passe ? 'partenaire' : 'B', B.x - (tir ? CT.TIR_TOL + 8 : 0), tir ? B.y + 4 : B.y - CT.ARR - 7);
        }
        // le pavé des cinq touches, en haut à gauche du terrain : chaque case se remplit selon l'intensité de la touche
        const T = d.touches || CT.ZERO, x0 = -F.W + 22, y0 = -F.H + 22, c = 38, g = 5;
        const cases = [[x0 + c + g, y0, c, c, T[0], '↑'], [x0 + c + g, y0 + c + g, c, c, T[1], '↓'], [x0, y0 + c + g, c, c, T[2], '←'], [x0 + 2 * (c + g), y0 + c + g, c, c, T[3], '→'], [x0, y0 + 2 * (c + g), 3 * c + 2 * g, 28, T[4], 'frappe']];
        ctx.save(); ctx.font = '700 15px Rubik, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (const [x, y, w, h, v, nom] of cases) { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x, y, w, h); if (v > 0) { ctx.fillStyle = '#ffe066'; ctx.fillRect(x, y + h * (1 - v), w, h * v); }
          ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.5; ctx.strokeRect(x, y, w, h); ctx.fillStyle = v > 0.5 ? '#222' : '#fff'; ctx.fillText(nom, x + w / 2, y + h / 2 + 1); }
        ctx.restore();
      }
    };
  }
  DR.condAB = {
    label: 'De A à B', timeout: 400, defLabel: 'Rangée', pitch: true, toGoal: true, sansAides: true, qui: true, n: 8, after: 45, mode: 'point', AB,
    desc: 'Le geste de conduite, seul : on impose un point B au joueur et on chronomètre. B apparaît à 60, 150, 250 ou 400 px du ballon, devant, sur le côté ou derrière ; six fois sur dix elle est déjà lancée. '
      + 'La note est le nombre d\'images pour arriver avec le ballon jouable (60 images = 1 seconde). Ballon à plus de 60 px d\'elle : perdu. Huit trajets. C\'est le geste écrit qui joue (du code, rien d\'appris). Quand un geste appris sera chargé, une ligne « Qui joue » permettra de le voir à côté.',
    build(rng) { const sits = []; for (let i = 0; i < DR.condAB.n; i++) { let L = null; while (!L) L = layoutAB(rng); sits.push(L); } return { cones: [], steps: [], sits, start: sits[0].ball, info: `${sits.length} trajets` }; },
    teams: (prof) => { const q = Dr.defenderProfile(PF.niveauAdv || 100); q.name = 'Rangée'; return [[prof], [q]]; },
    setup(d) {
      const m = d.m;
      Object.assign(d, { brs: m.players.map((q, i) => brain(q, 61.7 + i * 2.3)), rep: 0, results: [], phase: 'play', phaseT: 0, carrier: 0 });
      m.ai = { teams: [{ roles: {}, phase: 'att' }, { roles: {}, phase: 'def' }], brains: d.brs, pass: null };
      m.players[1].slot = 1; m.horsJeu = {}; m.horsJeu[m.players[1].id] = 1;
      DR.condAB.rep(d);
    },
    rep(d) {
      const m = d.m, L = d.L.sits[d.rep], p = m.players[0], b = m.ball, c = abCoin(), br = d.brs[p.id];
      place(p, L.P.x, L.P.y); p.vx = L.pv.x; p.vy = L.pv.y; p.lock = false; p.kicking = false; place(b, L.ball.x, L.ball.y); b.vx = L.bv.x; b.vy = L.bv.y; place(m.players[1], c.x, c.y); m.lastTouch = null;
      resetHist(m); br.action = null; br.next = 0; br.mpcPlan = null; br.anc = null; br.unstick = 0; d.trail.length = 0;
      Object.assign(d, { phase: L.wf ? 'elan' : 'play', phaseT: 0, B: L.B, fam: L.fam, S: { x: b.x, y: b.y }, loin: 0, dmax: 0, act: null, actA: null }); br.gv = null;
    },
    think(d) {
      const m = d.m, p = m.players[0], b = m.ball, br = d.brs[p.id], L = d.L.sits[d.rep], inp = [], mode = DR.condAB.mode;
      if (!L || d.phase === 'after') br.action = d.act || (d.act = { type: 'support', spot: { x: p.x, y: p.y }, label: '' });
      else if (d.phase === 'elan') br.action = d.act || (d.act = { type: 'carry', T: L.far, path: [{ x: L.ball.x, y: L.ball.y }, L.far], label: 'Élan' });
      else if (mode === 'dir10') {   // comme le réseau de décision d'aujourd'hui : toutes les 10 images, un nouveau point à 150 px du ballon dans la direction de B
        if (!d.act || d.phaseT % 10 === 0) { const n = norm(d.B.x - b.x, d.B.y - b.y), T = { x: b.x + n.x * 150, y: b.y + n.y * 150 }; d.act = { type: 'carry', T, path: [{ x: b.x, y: b.y }, T], label: 'Conduit vers B' }; }
        br.action = d.act; }
      else br.action = d.act || (d.act = mode === 'trace' ? { type: 'carry', T: d.B, path: [{ x: b.x, y: b.y }, d.B], label: 'Conduit vers B' } : { type: 'carry', T: d.B, label: 'Conduit vers B' });   // « point » : B donné une fois, le geste refait son tracé depuis le ballon ; « trace » : tracé fixé au départ
      // qui joue : une touche imposée par un outil d'entraînement (d.impose), le geste appris (d.appris, js/geste-vers.js), sinon le geste écrit
      const G = PF.gesteVers;
      if (d.impose) inp[p.id] = d.impose;
      else if (d.appris && L && d.phase === 'play' && G && G.pret()) { const o = G.out(m, br, { T: d.B });   // null : le geste appris laisse le geste écrit jouer cette décision
        if (o) { br.action = d.actA || (d.actA = { type: 'support', spot: d.B, label: 'Touche apprise' }); inp[p.id] = o; d.nApp = (d.nApp || 0) + 1; } else { inp[p.id] = play(d, br); d.nEcr = (d.nEcr || 0) + 1; } }
      else inp[p.id] = play(d, br);
      inp[m.players[1].id] = { dx: 0, dy: 0, k: false };
      return inp;
    },
    rules(d) {
      const m = d.m, b = m.ball, p = m.players[0], L = d.L.sits[d.rep], O = DR.condAB; if (!L) return;
      d.phaseT++;
      if (d.phase === 'after') { if (d.phaseT >= O.after) { d.rep++; if (d.rep >= d.L.sits.length) { d.done = true; d.ok = d.results.every((r) => r.ok || r.saute); } else O.rep(d); } return; }
      const dpb = hyp(b.x - p.x, b.y - p.y);
      const fin = (r) => { d.results.push({ fam: d.fam, D: L.D, ang: L.ang, sg: L.sg, t: d.phaseT, ok: false, lost: false, saute: false, loin: d.loin / Math.max(1, d.phaseT), dmax: d.dmax, dArr: dpb, vArr: hyp(b.vx, b.vy), ...r, goal: !!r.ok }); d.phase = 'after'; d.phaseT = 0; d.act = null; };
      if (d.phase === 'elan') {
        if (dpb > AB.LOST) return fin({ saute: true, out: 'Élan raté' });
        if (d.phaseT >= L.wf) {
          const v = hyp(b.vx, b.vy), dir = v > 0.3 ? Math.atan2(b.vy, b.vx) : Math.atan2(b.y - p.y, b.x - p.x), B = { x: b.x + L.D * Math.cos(dir + L.th), y: b.y + L.D * Math.sin(dir + L.th) };
          if (!abDedans(B, 12)) return fin({ saute: true, out: 'Trajet sauté (B hors du terrain)' });
          Object.assign(d, { B, fam: abBord(B) <= 45 ? 'mur' : 'lancée', S: { x: b.x, y: b.y }, phase: 'play', phaseT: 0, loin: 0, dmax: 0, act: null, actA: null }); d.brs[p.id].mpcPlan = null; d.trail.length = 0;
        }
        return;
      }
      if (dpb > d.dmax) d.dmax = dpb; if (dpb > AB.PRES) d.loin++;
      if (dpb > AB.LOST) return fin({ lost: true, out: 'Ballon perdu' });
      if (hyp(b.x - d.B.x, b.y - d.B.y) <= AB.ARR && dpb <= AB.PRES) return fin({ ok: true, out: 'Arrivée' });
      if (d.phaseT >= AB.TMAX) return fin({ out: 'Hors temps' });
    },
    score(d) {
      const rs = d.results.filter((r) => !r.saute), n = d.L.sits.length, ok = rs.filter((r) => r.ok), lostN = rs.filter((r) => r.lost).length, tM = ok.length ? ok.reduce((s, r) => s + r.t, 0) / ok.length : 0;
      return { time: d.t / 60, whip: 0, lost: lostN, touch: 0, miss: rs.length - ok.length, stops: 0, ok: d.done && ok.length === rs.length, prog: d.results.length / n, n, succ: ok.length, goals: ok.length, tM, total: tM / 60 + 10 * (rs.length - ok.length),
        res: `${ok.length}/${rs.length} arrivées` + (ok.length ? ` · ${Math.round(tM)} images en moyenne (${(tM / 60).toFixed(1).replace('.', ',')} s)` : '') + ` · ${lostN} ballon${lostN > 1 ? 's' : ''} perdu${lostN > 1 ? 's' : ''}` };
    },
    hud(d) {
      const L = d.L.sits[d.rep], n = d.L.sits.length, last = d.results[d.results.length - 1], cote = (r) => r.ang === 0 || r.ang === 180 ? '' : r.sg > 0 ? ' à droite' : ' à gauche';
      return { clock: `Trajet ${Math.min(d.rep + 1, n)} / ${n}` + (d.phase === 'play' ? ` · ${d.phaseT} images` : d.phase === 'elan' ? ' · élan' : ''),
        pen: (L ? `départ ${d.fam === 'mur' ? 'lancée, B près d\'un bord' : d.fam === 'libre' ? 'ballon libre' : d.fam === 'arrêt' ? 'à l\'arrêt' : 'lancée'} · B à ${L.D} px, ${L.ang}°${cote(L)}` : '') + (last ? ` · dernier : ${last.out.toLowerCase()}` + (last.ok ? ` en ${last.t} images` : '') : '') };
    },
    endText: (d) => DR.condAB.score(d).res,
    panel(d, d2) {
      const nom = { 'lancée': 'Lancée', 'arrêt': 'À l\'arrêt', 'libre': 'Ballon libre', 'mur': 'Lancée, B près d\'un bord' };
      if (d2) {   // deux terrains : le geste écrit en haut, le geste appris en bas, sur les mêmes trajets
        const n = Math.max(d.results.length, d2.results.length), im = (r) => !r ? '…' : r.ok ? r.t : r.out, rows = []; let s1 = 0, s2 = 0, k = 0;
        for (let i = 0; i < n; i++) { const a = d.results[i], b = d2.results[i], r = a || b, cote = r.ang === 0 || r.ang === 180 ? '' : r.sg > 0 ? ' à droite' : ' à gauche', both = a && b && a.ok && b.ok; if (both) { s1 += a.t; s2 += b.t; k++; }
          rows.push(`<tr><td>${i + 1}</td><td>${nom[r.fam]}</td><td>${r.D} px</td><td>${r.ang}°${cote}</td><td>${im(a)}</td><td>${im(b)}</td><td style="font-weight:800;color:${both ? (b.t < a.t ? '#7be08a' : b.t > a.t ? '#e5584a' : 'inherit') : 'inherit'}">${both ? (b.t > a.t ? '+' : '') + (b.t - a.t) : '–'}</td><td>${a && !a.saute ? Math.round(a.dmax) + ' px' : '–'}</td><td>${b && !b.saute ? Math.round(b.dmax) + ' px' : '–'}</td></tr>`); }
        if (k) rows.push(`<tr style="font-weight:800"><td></td><td>Total</td><td></td><td>${k} trajets</td><td>${s1}</td><td>${s2}</td><td>${s2 > s1 ? '+' : ''}${s2 - s1} (${s2 > s1 ? '+' : ''}${Math.round(100 * (s2 / s1 - 1))} %)</td><td></td><td></td></tr>`);
        return { title: 'Les trajets : geste écrit et geste appris', note: 'Images : entre l\'apparition de B et l\'arrivée (60 images = 1 seconde). Écart en vert quand le geste appris arrive plus vite. Ballon au contact : 25 px ; perdu au-delà de 60 px.',
          html: '<thead><tr><th></th><th>Départ</th><th>B à</th><th>Angle</th><th>Écrit (images)</th><th>Appris (images)</th><th>Écart</th><th>Ballon au plus loin, écrit</th><th>appris</th></tr></thead><tbody>' + rows.join('') + '</tbody>' };
      }
      const rows = d.results.map((r, i) => { const ref = AB.DROIT[r.fam][AB.DIST.indexOf(r.D)], cote = r.ang === 0 || r.ang === 180 ? '' : r.sg > 0 ? ' à droite' : ' à gauche';
        return `<tr><td>${i + 1}</td><td>${nom[r.fam]}</td><td>${r.D} px</td><td>${r.ang}°${cote}</td><td>${r.out}</td><td>${r.ok ? r.t : '–'}</td><td>${r.ok ? (r.t / 60).toFixed(1).replace('.', ',') + ' s' : '–'}</td><td>${r.ok ? (r.t - ref > 0 ? '+' : '') + (r.t - ref) : '–'}</td><td>${r.saute ? '–' : Math.round(r.dmax) + ' px'}</td></tr>`; }).join('');
      return { title: 'Les trajets', note: 'Images : entre l\'apparition de B et l\'arrivée (60 images = 1 seconde). « Par rapport à tout droit » : images de plus que le geste écrit pour aller tout droit à la même distance avec le même départ (mesure du 13 décembre) ; c\'est le coût du virage. Ballon au contact : 25 px.',
        html: '<thead><tr><th></th><th>Départ</th><th>B à</th><th>Angle</th><th>Résultat</th><th>Images</th><th>Temps</th><th>Par rapport à tout droit</th><th>Ballon au plus loin</th></tr></thead><tbody>' + rows + '</tbody>' };
    },
    draw(ctx, d, { circle }) {
      const B = d.B, L = d.L.sits[d.rep]; if (!L || d.done) return;
      if (!B) { ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(L.ball.x, L.ball.y); ctx.lineTo(L.far.x, L.far.y); ctx.stroke(); ctx.setLineDash([]); return; }   // l'élan : la ligne droite qu'elle suit
      const last = d.results[d.results.length - 1], fini = d.phase === 'after' && last, col = fini ? (last.ok ? '#7be08a' : '#e5584a') : '#ffe066';
      ctx.strokeStyle = 'rgba(255,224,102,.45)'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(d.S.x, d.S.y); ctx.lineTo(B.x, B.y); ctx.stroke(); ctx.setLineDash([]);   // la ligne droite du ballon à B au moment où B apparaît
      ctx.fillStyle = 'rgba(255,255,255,.75)'; circle(d.S.x, d.S.y, 3); ctx.fill();
      ctx.fillStyle = fini && last.ok ? 'rgba(123,224,138,.22)' : 'rgba(255,224,102,.18)'; circle(B.x, B.y, AB.ARR); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.stroke();   // la zone d'arrivée (25 px)
      ctx.fillStyle = col; circle(B.x, B.y, 3); ctx.fill(); ctx.font = '700 13px Rubik, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('B', B.x, B.y - AB.ARR - 7);
    }
  };

  // Les autres exercices restent dans le code (outils, garde-fous) mais ne sont plus proposés : Dr.MASQUES les liste,
  // et Dr.ANCIENNES garde l'ancien rangement (Possession, Passing, Tir, Décision).
  Dr.ANCIENNES = JSON.parse(JSON.stringify(Dr.CATEGORIES));
  for (const k of Object.keys(Dr.CATEGORIES)) delete Dr.CATEGORIES[k];
  Dr.CATEGORIES.gestes = { label: 'Gestes', drills: ['slalom', 'protection', 'controleOriente', 'controleCourse', 'controleAppuye', 'quatrePlots', 'remiseDeviation', 'passeCourse', 'tirConduite', 'faceAFace'] };
  // Pour l'instant une seule situation de jeu : le 2 contre 1, avec quatre façons de défendre. Les autres (relance, une seule
  // solution, ancien 2 contre 1) restent dans le code, masquées.
  Dr.CATEGORIES.situations = { label: 'Situations de jeu', drills: ['seDemarquer', ...Dr.FIN, ...Dr.SUP, 'toro', 'quatreDeux', 'quatreDeuxOriente'] };
  // 13 décembre 2026, décision de Pierre : le labo se range geste par geste. « Gestes » a un onglet par geste (sous), chacun avec ses exercices ;
  // « Décision » garde les exercices joués par le réseau de décision (js/policy.js), dans l'ordre des étapes.
  // Palier 4b masqué (Pierre, 14 décembre, 9 h 58 : « le 4 fait le taf, le 4b on peut le drop ») : l'exercice cond4b reste défini, il n'est plus dans les menus.
  Dr.CATEGORIES.gestesNJ = { label: 'Gestes', sous: { conduite: { label: 'Conduite', drills: ['cond1', 'cond2', 'cond3', 'cond4', 'cond5'] }, passe: { label: 'Passe', drills: ['passe1', 'passe2', 'passe3', 'passe4', 'passe5', 'passe6', 'passe7', 'passe8'] }, tir: { label: 'Tir', drills: ['tir1', 'tir2', 'tir3', 'tir4', 'tir5', 'tir6', 'tir7', 'tir8', 'tir9', 'tir10'] } }, drills: ['cond1', 'cond2', 'cond3', 'cond4', 'cond5', 'passe1', 'passe2', 'passe3', 'passe4', 'passe5', 'passe6', 'passe7', 'tir1', 'tir2', 'tir3', 'tir4', 'tir5', 'tir6', 'tir7'] };
  // Depuis le jeu aux cinq touches (PF.config.touches), les gestes écrits ne jouent plus : les exercices qui en dépendent sont masqués, pas supprimés
  // (Dr.MASQUEES_TOUCHES) : les trois exercices du réseau de décision, et « De A à B » joué par le geste écrit.
  Dr.MASQUEES_TOUCHES = { reseau: { label: 'Décision', drills: [...Dr.NET] }, conduiteEcrite: { label: 'Conduite (geste écrit)', drills: ['condAB'] } };
  // Chaque geste peut avoir sa version « situation de jeu » (même geste, en jeu libre) : une case à cocher dans l'onglet Gestes
  DR.slalom.situation = 'slalomJeu';
  { const vus = new Set(Object.values(Dr.CATEGORIES).flatMap((c) => c.drills)); for (const k in DR) if (DR[k].situation) vus.add(DR[k].situation); Dr.MASQUES = Object.keys(DR).filter((k) => !vus.has(k)); }
  // 13 décembre 2026, décision de Pierre : le labo ne montre plus que le nouveau joueur. Les catégories de l'ancien joueur restent dans le code
  // (Dr.MASQUEES), rien n'est supprimé ; pour les revoir, les remettre dans Dr.CATEGORIES.
  Dr.MASQUEES = { gestes: Dr.CATEGORIES.gestes, situations: Dr.CATEGORIES.situations }; delete Dr.CATEGORIES.gestes; delete Dr.CATEGORIES.situations;
  // Type de chaque exercice proposé (petite icône dans la liste) : conduite / contrôle / passe / tir / jeu
  const TYPE = { slalom: 'conduite', protection: 'conduite', controleOriente: 'controle', controleCourse: 'controle', controleAppuye: 'controle', quatrePlots: 'passe', remiseDeviation: 'passe', passeCourse: 'passe', tirConduite: 'tir', faceAFace: 'tir',
    relance: 'jeu', uneSolution: 'jeu', deuxContreUn: 'jeu', seDemarquer: 'jeu', toro: 'jeu', quatreDeux: 'jeu', quatreDeuxOriente: 'jeu', net1: 'jeu', net2: 'jeu', net3: 'jeu', condAB: 'conduite', cond1: 'conduite', cond2: 'conduite', cond3: 'conduite', cond4: 'conduite', fin10: 'jeu', fin11: 'jeu', fin20: 'jeu', fin21: 'jeu', sup21: 'jeu', sup31: 'jeu', sup32: 'jeu', sup42: 'jeu', sup43: 'jeu', sup53: 'jeu', sup54: 'jeu', slalomJeu: 'conduite' };
  for (const k in TYPE) if (DR[k]) DR[k].geste = TYPE[k];
  Dr.TYPES = { conduite: 'Conduite', controle: 'Contrôle', passe: 'Passe', tir: 'Tir', jeu: 'Situation de jeu' };
})();
