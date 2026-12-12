/* Exercices de passing à plusieurs joueurs : relais en mouvement, passe longue, rondo 3 contre 1, une-deux contre le mur.
   Chaque joueur est piloté par l'IA actuelle (mêmes gestes qu'en match) : l'exercice ne donne que les intentions.
   Aucune optimisation ici. */
(function () {
  const PF = window.PF, F = PF.F, Dr = PF.drills, DR = Dr.DRILLS;
  const hyp = Math.hypot, norm = (x, y) => { const l = hyp(x, y) || 1; return { x: x / l, y: y / l }; };
  const core = () => PF.aiCore;
  const R = F.PR + F.BR, W = () => PF.aiParams;
  function copyProf(name, base) { return { name, poste: '', attr: { ...base.attr } }; }
  function brain(p, seed) { return { p, action: null, next: 0, seed, view: null, cands: [], role: '' }; }
  function play(d, br) {                    // perception + exécution de l'action courante
    const A = core().attrs(br.p), v = core().perceive(d.m, br, A); br.view = v;
    return core().execute(d.m, br, A, v);
  }
  const kicked = (m, p) => m.events.some((e) => e.type === 'kick' && e.p === p);
  const touchedNow = (m, p) => m.lastTouch === p && p.lastTouchTick === m.tick;
  const err = (p) => core().gauss() * (1 - p.prof.attr.technique / 100) * 0.35;
  const place = (q, x, y) => { q.x = x; q.y = y; q.vx = 0; q.vy = 0; };

  /* ======================= 1. Relais en mouvement ======================= */
  DR.relais = {
    label: 'Relais en mouvement', timeout: 60,
    desc: 'Deux joueurs avancent côte à côte, une série de portes entre leurs couloirs : conduite jusqu’à la porte, passe à travers elle au partenaire lancé, qui contrôle, conduit et repasse à la porte suivante.',
    build(rng) {
      const n = 5 + Math.floor(rng() * 2), lane = 80 + rng() * 30, x0 = -F.W + 120, gap = Math.min(200, (2 * F.W - 420) / n);
      const gates = [], cones = [];
      for (let i = 0; i < n; i++) { const gx = x0 + 170 + i * gap; gates.push({ x: gx }); cones.push({ x: gx - 40, y: 0 }, { x: gx + 40, y: 0 }); }
      return { cones, rgates: gates, lane, x0, finishX: gates[n - 1].x + 150, steps: [], start: { x: x0, y: -lane }, info: `${n} portes, couloirs à ±${Math.round(lane)} px` };
    },
    teams: (prof) => [[prof, copyProf('Partenaire', prof)]],
    setup(d) {
      const [a, b] = d.m.players, L = d.L;
      place(a, L.x0, -L.lane); place(b, L.x0, L.lane); place(d.m.ball, L.x0 + 24, -L.lane);
      Object.assign(d, { brs: [brain(a, 1.1), brain(b, 2.2)], carrier: 0, gate: 0, phase: 'carry', gateOk: false, fails: 0, phaseT: 0 });
    },
    think(d) {
      const L = d.L, m = d.m, c = d.carrier, r = 1 - c, P = m.players, inp = [];
      const yc = c === 0 ? -L.lane : L.lane, yr = -yc, g = L.rgates[d.gate];
      const bc = d.brs[c], brr = d.brs[r];
      if (d.phase === 'finish') {
        bc.action = { type: 'carry', T: { x: L.finishX + 40, y: yc }, path: [{ x: m.ball.x, y: m.ball.y }, { x: L.finishX + 40, y: yc }], label: 'Vers l’arrivée' };
        brr.action = { type: 'support', spot: { x: L.finishX, y: yr }, label: 'Accompagne' };
      } else if (d.phase === 'carry') {
        // retour dans son couloir puis conduite vers la porte, en contournant les plots
        const T = { x: Math.max(g.x - W().leadTrigger, m.ball.x + 30), y: yc };
        if (!bc.action || bc.action.type !== 'carry' || m.tick % 12 === 0) {
          const path = core().planAround([{ x: m.ball.x, y: m.ball.y }, T], L.cones.map((c) => ({ x: c.x, y: c.y, r: 7 })), PF.aiParams);
          bc.action = { type: 'carry', T: path[1], path, label: 'Conduite vers la porte' };
        }
        brr.action = { type: 'support', spot: { x: g.x + 60, y: yr }, label: 'Se démarque' };
        if (m.ball.x > g.x - W().leadTrigger - 20 && Math.abs(m.ball.y - yc) < 40 && m.ball.x < g.x - 25) { d.phase = 'pass'; d.phaseT = 0; }
        else if (m.ball.x >= g.x - 25 && Math.abs(m.ball.y - yc) < 40) { d.fails++; d.gate++; if (d.gate >= L.rgates.length) d.phase = 'finish'; }   // porte dépassée sans passe
      } else if (d.phase === 'pass') {
        // passe dans la course du partenaire, toujours vers l'avant (le point suit le ballon s'il a avancé)
        // On vise À TRAVERS la porte : le point d'arrivée est sur la ligne ballon → centre de la porte, prolongée
        // jusqu'au couloir du partenaire, plus une avance pour sa course (le ballon roule pendant qu'on se place).
        const bb = m.ball, gc = { x: g.x, y: 0 }, k = (yr - bb.y) / ((gc.y - bb.y) || 1e-6);
        const aim = { x: bb.x + (gc.x - bb.x) * k, y: yr }, dG = hyp(gc.x - bb.x, gc.y - bb.y) || 1, dA = hyp(aim.x - bb.x, aim.y - bb.y);
        const tw = Math.max(8, (40 - F.BR * 0.7 - 4) * dA / dG);       // demi-largeur utile de la porte, ramenée à la distance du point visé
        if (!bc.action || bc.action.type !== 'pass') bc.action = { type: 'pass', aim, tw, vEnd: W().leadVEnd, noInstinct: true, err: err(bc.p), label: 'Passe dans la porte' };
        else { bc.action.aim = aim; bc.action.tw = tw; }
        brr.action = { type: 'support', spot: { x: aim.x + W().leadAhead * 0.5, y: yr }, label: 'Appelle le ballon' };
      } else if (d.phase === 'flight') {
        // le receveur reste dans son couloir jusqu'à ce que le ballon ait passé la porte, puis va le contrôler
        const b = m.ball, tl = b.vy !== 0 ? (yr - b.y) / b.vy : -1;
        if (!d.crossed && tl > 0 && Math.abs(b.y - yr) > 45) {
          const meet = { x: Math.max(brr.p.x - 20, b.x + b.vx * Math.min(tl, 90)), y: yr };
          brr.action = { type: 'support', spot: meet, label: 'Attend dans son couloir' };
        } else brr.action = { type: 'receive', planDir: { x: 1, y: 0 }, planLabel: 'l’avant', label: 'Contrôle orienté vers l’avant' };
        const ng = L.rgates[d.gate + 1];
        bc.action = { type: 'support', spot: { x: ng ? ng.x + 60 : L.finishX, y: yc }, label: 'Se relance' };
      }
      for (const br of d.brs) inp[br.p.id] = play(d, br);
      return inp;
    },
    rules(d, pb) {
      const m = d.m, b = m.ball, L = d.L, P = m.players, c = d.carrier, r = 1 - c; d.phaseT++;
      if (d.phase === 'pass' && d.phaseT > 180 && !kicked(m, P[c])) { d.phase = 'carry'; d.phaseT = 0; d.brs[c].action = null; }
      if (d.phase === 'pass' && kicked(m, P[c])) { d.phase = 'flight'; d.phaseT = 0; d.gateOk = false; d.crossed = false; }
      if (d.phase === 'flight' && !d.crossed && Math.sign(pb.y) !== Math.sign(b.y) && b.y !== 0) {
        d.crossed = true; const g = L.rgates[d.gate]; d.gateOk = Math.abs(b.x - g.x) < 40 - F.BR * 0.3;
      }
      if (d.phase === 'flight' && touchedNow(m, P[r])) {
        if (!d.gateOk) d.fails++;
        d.carrier = r; d.gate++; d.phaseT = 0; d.phase = d.gate >= L.rgates.length ? 'finish' : 'carry';
      } else if (d.phase === 'flight' && d.phaseT > 240) {        // ballon perdu : le partenaire va le chercher
        d.fails++; d.carrier = r; d.gate++; d.phase = d.gate >= L.rgates.length ? 'finish' : 'carry';
      }
      if (d.phase === 'finish' && b.x > L.finishX) { d.done = true; d.ok = d.fails === 0; }
    },
    score(d) {
      const time = d.t / 60, left = Math.max(0, d.L.rgates.length - d.gate);
      return { time, whip: 0, lost: 0, touch: d.st.touch, miss: d.fails + left, stops: 0, ok: d.done && d.ok, prog: Math.min(1, d.gate / d.L.rgates.length),
        total: time + 12 * (d.fails + left) + 1 * d.st.touch, res: `${d.L.rgates.length - d.fails - left}/${d.L.rgates.length} passes dans les portes` };
    },
    draw(ctx, d, h) {
      ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.setLineDash([6, 8]); ctx.lineWidth = 2;
      for (const y of [-d.L.lane, d.L.lane]) { ctx.beginPath(); ctx.moveTo(d.L.x0 - 30, y); ctx.lineTo(d.L.finishX + 40, y); ctx.stroke(); }
      ctx.setLineDash([]);
      d.L.rgates.forEach((g, i) => { ctx.strokeStyle = i === d.gate ? '#ffe066' : i < d.gate ? 'rgba(255,255,255,.25)' : 'rgba(255,255,255,.6)'; ctx.lineWidth = i === d.gate ? 3 : 2; ctx.beginPath(); ctx.moveTo(g.x - 40, 0); ctx.lineTo(g.x + 40, 0); ctx.stroke(); });
      ctx.strokeStyle = '#fff'; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.moveTo(d.L.finishX, -d.L.lane - 60); ctx.lineTo(d.L.finishX, d.L.lane + 60); ctx.stroke(); ctx.setLineDash([]);
    },
    hud: (d) => ({ clock: `${(d.t / 60).toFixed(1)} s · porte ${Math.min(d.gate + 1, d.L.rgates.length)} / ${d.L.rgates.length}`, pen: `Passes hors porte ${d.fails} · plots touchés ${d.st.touch}` }),
    endText: (d) => (d.ok ? `${(d.t / 60).toFixed(1)} s, toutes les portes` : d.done ? `${d.fails} passe(s) hors porte` : 'Temps dépassé')
  };

  /* ======================= 2. Passe longue de précision ======================= */
  DR.passeLongue = {
    label: 'Passe longue', timeout: 70,
    desc: 'Une cible ronde s’allume à 300–500 px : poser le ballon dedans (il doit s’y arrêter, pas la traverser). 6 ballons.',
    build(rng) {
      const P0 = { x: -F.W + 140, y: (rng() - 0.5) * 120 }, targets = [];
      while (targets.length < 6) {
        const a = (rng() - 0.5) * 1.6, dist = 300 + rng() * 220, t = { x: P0.x + Math.cos(a) * dist, y: P0.y + Math.sin(a) * dist };
        if (Math.abs(t.x) < F.W - 60 && Math.abs(t.y) < F.H - 50) targets.push(t);
      }
      return { cones: [], steps: [], P0, targets, TR: 35, start: P0, info: '6 cibles entre 300 et 520 px' };
    },
    teams: (prof) => [[prof]],
    setup(d) {
      const p = d.m.players[0]; place(p, d.L.P0.x, d.L.P0.y); place(d.m.ball, d.L.P0.x + 24, d.L.P0.y);
      Object.assign(d, { brs: [brain(p, 4.4)], rep: 0, phase: 'wait', phaseT: 0, results: [] });
    },
    think(d) {
      const br = d.brs[0], T = d.L.targets[d.rep], inp = [];
      if (d.phase === 'aim' && (!br.action || br.action.type !== 'pass'))
        br.action = { type: 'pass', aim: T, tw: d.L.TR, vEnd: 0.25, noInstinct: true, err: err(br.p), label: 'Passe longue sur la cible' };
      else if (d.phase !== 'aim') br.action = { type: 'support', spot: { x: br.p.x, y: br.p.y }, label: d.phase === 'flight' ? 'Regarde sa passe' : 'Se prépare' };
      inp[br.p.id] = play(d, br); return inp;
    },
    rules(d) {
      const m = d.m, b = m.ball, p = m.players[0]; d.phaseT++;
      if (d.phase === 'wait' && d.phaseT > 30) { d.phase = 'aim'; d.phaseT = 0; }
      else if (d.phase === 'aim' && kicked(m, p)) { d.phase = 'flight'; d.phaseT = 0; }
      else if (d.phase === 'aim' && d.phaseT > 300) { d.results.push({ ok: false, err: 999, why: 'Passe jamais jouée' }); next(); }
      else if (d.phase === 'flight' && ((hyp(b.vx, b.vy) < 0.08 && d.phaseT > 20) || d.phaseT > 420)) {
        const T = d.L.targets[d.rep], e = hyp(b.x - T.x, b.y - T.y);
        d.results.push({ ok: e < d.L.TR, err: e }); next();
      }
      function next() {
        d.rep++; d.phase = 'wait'; d.phaseT = 0; d.trail = [];
        if (d.rep >= d.L.targets.length) { d.done = true; d.ok = d.results.every((r) => r.ok); return; }
        place(p, d.L.P0.x, d.L.P0.y); place(b, d.L.P0.x + 24, d.L.P0.y); d.brs[0].action = null;
      }
    },
    score(d) {
      const rs = d.results, hits = rs.filter((r) => r.ok).length, avg = rs.length ? rs.reduce((a, r) => a + Math.min(r.err, 300), 0) / rs.length : 300;
      return { time: d.t / 60, whip: 0, lost: 0, touch: 0, miss: rs.length - hits, stops: 0, ok: d.done && hits === d.L.targets.length, prog: rs.length / d.L.targets.length,
        hits, avgErr: avg, total: avg / 10 + 3 * (d.L.targets.length - hits), res: `${hits}/${d.L.targets.length} dans la cible · écart moyen ${avg.toFixed(0)} px` };
    },
    draw(ctx, d, h) {
      d.L.targets.forEach((T, i) => {
        const cur = i === d.rep && !d.done, r = d.results[i];
        ctx.fillStyle = cur ? 'rgba(255,224,102,.28)' : r ? (r.ok ? 'rgba(120,220,140,.25)' : 'rgba(229,88,74,.22)') : 'rgba(255,255,255,.06)';
        h.circle(T.x, T.y, d.L.TR); ctx.fill(); ctx.strokeStyle = cur ? '#ffe066' : 'rgba(255,255,255,.45)'; ctx.lineWidth = cur ? 3 : 1.5; ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.8)'; h.circle(T.x, T.y, 3); ctx.fill();
      });
    },
    hud: (d) => { const s = DR.passeLongue.score(d); return { clock: `Ballon ${Math.min(d.rep + 1, 6)} / 6 · ${s.hits} dans la cible`, pen: `Écart moyen ${s.avgErr.toFixed(0)} px` }; },
    endText: (d) => DR.passeLongue.score(d).res
  };

  /* ======================= 3. Toro / rondo 3 contre 1 ======================= */
  DR.rondo = {
    label: 'Toro 3 contre 1', timeout: 20, usesDef: true,
    desc: 'Trois joueurs dans un carré gardent le ballon face à un défenseur au milieu, pendant 20 secondes. Ballon perdu si le défenseur le touche ou s’il sort du carré.',
    build(rng) { const half = 140 + rng() * 30; return { cones: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => ({ x: x * half, y: y * half })), steps: [], half, start: { x: 0, y: 0 }, info: `carré de ${Math.round(2 * half)} px` }; },
    teams: (prof, o) => [[prof, copyProf('Partenaire 1', prof), copyProf('Partenaire 2', prof)], [Dr.defenderProfile(o.defLevel ?? 60)]],
    setup(d) { Object.assign(d, { brs: d.m.players.map((q, i) => brain(q, 1.3 + i)), passes: 0, losses: 0, passFrom: null, passTo: null, reset: 0, spots: {} }); resetRondo(d); },
    think(d) {
      const m = d.m, b = m.ball, half = d.L.half, A3 = m.players.filter((q) => q.team === 0), def = m.players[3], inp = [];
      if (d.reset > 0) { for (const br of d.brs) { br.action = { type: 'support', spot: { x: br.p.x, y: br.p.y }, label: 'Replacement' }; inp[br.p.id] = play(d, br); } return inp; }
      const opp = [{ x: def.x, y: def.y, seen: true }];
      let near = null, nd = 1e9; for (const q of A3) { const dd = hyp(q.x - b.x, q.y - b.y); if (dd < nd) { nd = dd; near = q; } }
      for (const q of A3) {
        const br = d.brs[q.id];
        if (d.passTo === q.id) {
          // réception orientée vers le partenaire le plus libre
          const mates = A3.filter((x) => x !== q);
          let best = mates[0], bl = -1; for (const e of mates) { const l = PF.aiUtil.laneClear(q.x, q.y, e.x, e.y, opp); if (l > bl) { bl = l; best = e; } }
          br.action = { type: 'receive', planDir: norm(best.x - q.x, best.y - q.y), planLabel: best.prof.name, label: 'Contrôle orienté' };
        } else if (q === near && d.passTo == null) {
          // porteur : passe au partenaire le plus libre quand le défenseur arrive, sinon protège
          const press = hyp(def.x - b.x, def.y - b.y) < 170 || (br.hold = (br.hold || 0) + 1) > 25;   // en toro, on joue vite
          let best = null, bl = 0.45;
          for (const e of A3) { if (e === q) continue; const L = { x: e.x + e.vx * 10, y: e.y + e.vy * 10 }, dist = hyp(L.x - b.x, L.y - b.y); if (dist < 70) continue;
            const l = PF.aiUtil.laneClear(b.x, b.y, L.x, L.y, opp, 4); if (l > bl) { bl = l; best = { e, L }; } }
          if (press && best) { if (!br.action || br.action.type !== 'pass' || br.action.mate !== best.e.id) br.action = { type: 'pass', aim: best.L, mate: best.e.id, tw: 26, vEnd: 1.3, err: err(q), label: 'Passe → ' + best.e.prof.name }; }
          else br.action = { type: 'protect', noReflex: true, C: { x: 0, y: 0 }, R: half * 0.95, label: 'Garde le ballon' };
        } else {
          // soutien : une place sur le bord du carré, ligne de passe libre, loin du défenseur
          const old = d.spots[q.id];
          if (!old || m.tick % 20 === q.id) {
            let bs = -1e9, bp = old || { x: q.x, y: q.y };
            for (let k = 0; k < 16; k++) {
              const t = k / 16 * 8, side = Math.floor(t / 2), u = (t % 2) - 1, mg = half - 22;
              const pt = side === 0 ? { x: u * mg, y: -mg } : side === 1 ? { x: mg, y: u * mg } : side === 2 ? { x: -u * mg, y: mg } : { x: -mg, y: -u * mg };
              let crowd = 0; for (const e of A3) if (e !== q && hyp(e.x - pt.x, e.y - pt.y) < 90) crowd++;
              const sc = 0.6 * PF.aiUtil.laneClear(b.x, b.y, pt.x, pt.y, opp) + 0.3 * Math.min(1, hyp(def.x - pt.x, def.y - pt.y) / 150) - Math.abs(hyp(pt.x - b.x, pt.y - b.y) - 170) / 400 - 0.5 * crowd;
              if (sc > bs) { bs = sc; bp = pt; }
            }
            d.spots[q.id] = bp;
          }
          br.action = { type: 'support', spot: d.spots[q.id], label: 'Offre une solution' };
        }
        inp[q.id] = play(d, br);
      }
      // le défenseur entre quand le jeu démarre (petit temps de réaction après chaque remise en jeu)
      d.brs[3].action = d.defWait > 0 ? { type: 'support', spot: { x: def.x, y: def.y }, label: 'Attend' } : { type: 'chase', tackle: true, label: 'Presse et tacle' };
      if (d.defWait > 0) d.defWait--;
      inp[def.id] = play(d, d.brs[3]);
      return inp;
    },
    rules(d) {
      const m = d.m, b = m.ball, half = d.L.half, def = m.players[3];
      if (d.reset > 0) { if (--d.reset === 0) resetRondo(d); return; }
      for (const e of m.events) if (e.type === 'kick' && e.p.team === 0 && e.p.intent === 'pass') { d.passFrom = e.p.id; d.passTo = d.brs[e.p.id].action && d.brs[e.p.id].action.mate; }
      if (m.events.some((e) => e.type === 'kick' && e.p.team === 1)) lose('défenseur');     // tacle : compté même si le ballon rebondit sur une joueuse dans la même image
      const L = m.lastTouch;
      if (L && L.lastTouchTick === m.tick && !(d.reset > 0)) {
        if (L.team === 1) lose('défenseur');
        else if (d.passFrom != null && L.id !== d.passFrom) { d.passes++; d.passFrom = null; d.passTo = null; }
      }
      if (Math.abs(b.x) > half || Math.abs(b.y) > half) lose('sorti');
      function lose(w) { if (d.reset > 0) return; d.why = d.why || {}; d.why[w] = (d.why[w] || 0) + 1; d.losses++; d.passFrom = null; d.passTo = null; d.reset = 40; place(b, b.x, b.y); }
      if (d.t >= 20 * 60) { d.done = true; d.ok = d.losses === 0; }
    },
    score(d) { return { time: d.t / 60, whip: 0, lost: d.losses, touch: 0, miss: d.losses, stops: 0, ok: d.done && d.losses === 0, prog: Math.min(1, d.t / 1200), passes: d.passes,
      total: 30 - d.passes + 6 * d.losses, res: `${d.passes} passes, ${d.losses} ballon(s) perdu(s)` }; },
    draw(ctx, d) { const h = d.L.half; ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fillRect(-h, -h, 2 * h, 2 * h); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.strokeRect(-h, -h, 2 * h, 2 * h); },
    hud: (d) => ({ clock: `${(d.t / 60).toFixed(1)} / 20 s · ${d.passes} passes`, pen: `Ballons perdus ${d.losses}` }),
    endText: (d) => `${d.passes} passes, ${d.losses} perdu(s)`
  };
  /* ======================= Taureau 3 contre 1 (nouvelle version, 11 déc.) ======================= */
  // Trois joueuses gardent le ballon dans un carré de 500 px face à un défenseur. Rien n'est scripté d'avance : elles décident avec ce
  // que le cerveau SAIT maintenant.
  //   · la porteuse ne passe que si la passe a le temps de partir (temps de frappe mesuré, table TX, contre le temps du presseur) ;
  //   · la receveuse rejoue en UNE touche dès que l'angle le permet (remise / déviation), sinon contrôle orienté vers sa prochaine passe ;
  //   · les deux autres se placent là où la passe arrive ET d'où la passe suivante sera jouable vite (triangle ouvert, loin du défenseur).
  // L'ancien « Toro 3 contre 1 » (clé rondo) reste dans le code, masqué.
  const TORO = { half: 250, T: 20, margin: 60, safe: 15, dyn: 1, apart: 180, stay: 0.15, walk: 250, step: 25, vEnd: 5, vOT: 5, ctl: 25, pose: 1, feint: 0.5, cutD: 110, look: 20, otPhys: 1 };   // ctl : contrôle posé dès ce nombre d'images d'avance (sinon une touche) · feint : part des choix du défenseur qui ne sont pas « presser » (0 = il court toujours au ballon) · cutD : distance à laquelle il coupe la ligne · look : images d'anticipation de sa course par les joueuses   // dyn : placements par la valeur dynamique (0 = anciens placements) · walk : coût du déplacement (px pour 1 point) · vEnd / vOT : vitesse d'arrivée voulue des passes (appuyées)   // demi-côté du carré · durée (s) · marge des placements au bord · avance exigée sur le défenseur pour jouer en une touche (images)
  /* Valeur dynamique d'une place (recalculée en continu selon le défenseur) : si la passe m'arrive là, combien d'images d'avance
     j'aurai sur le défenseur, comparées au temps de ma passe suivante (table mesurée) — fois le couloir pour me trouver, fois le couloir d'après. */
  const toroValue = (c, src, O, def) => {
    const U = PF.aiUtil, W = PF.aiParams, D = hyp(c.x - src.x, c.y - src.y), tB = U.travelTime(D, Math.min(6, TORO.vEnd + 0.01 * D)); if (tB === Infinity) return 0;
    const M = U.reachTime(def, c.x, c.y, def.acc) - tB;                                           // avance de la receveuse sur le défenseur (images)
    const u1 = norm(src.x - c.x, src.y - c.y), u2 = norm(O.x - c.x, O.y - c.y), tex = PF.execT(u1.x * u2.x + u1.y * u2.y, 1.5);   // temps de la passe suivante vers la troisième
    const time = 1 / (1 + Math.exp(-(M - W.txP * tex - W.txLat) / W.txScale));
    return toroLane(src.x, src.y, c.x, c.y, def) * time * (0.6 + 0.4 * toroLane(c.x, c.y, O.x, O.y, def));
  };
  // couloir de passe face au défenseur, là où il SERA dans TORO.look images s'il garde sa course (il peut se jeter dans une ligne)
  const toroLane = (ax, ay, bx, by, def, v0 = 4) => Math.min(PF.aiUtil.laneClear(ax, ay, bx, by, [{ x: def.x, y: def.y, vx: def.vx, vy: def.vy, seen: true, q: def }], v0),
    TORO.look > 0 ? PF.aiUtil.laneClear(ax, ay, bx, by, [{ x: def.x + def.vx * TORO.look, y: def.y + def.vy * TORO.look, vx: def.vx, vy: def.vy, seen: true, q: def }], v0) : 1);
  Dr.TORO = TORO;
  DR.toro = {
    label: 'Taureau 3 contre 1', timeout: TORO.T, usesDef: true, defLabel: 'Défenseur', geste: 'passe',
    desc: 'Trois joueuses gardent le ballon dans un carré de 500 px face à un défenseur, pendant 20 secondes. Le défenseur ne court pas toujours droit au ballon : une fois sur deux il se jette dans une ligne de passe, à gauche ou à droite, ou il feinte de presser avant de la couper. La porteuse ne passe que si sa passe a le temps de partir ; la receveuse contrôle et redonne proprement quand elle en a le temps, et ne joue en une touche que si le défenseur est trop près ; les deux autres se placent selon la valeur dynamique des places (en vert : là où elles auraient le temps de rejouer avant le défenseur). Ballon perdu si le défenseur le touche ou s’il sort du carré. Mesure : ballons perdus, passes, plus longue série sans perte.',
    build() { const half = TORO.half; return { cones: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => ({ x: x * half, y: y * half })), steps: [], half, start: { x: 0, y: 0 }, info: `carré de ${2 * half} px` }; },
    teams: (prof, o) => [[prof, copyProf('Partenaire 1', prof), copyProf('Partenaire 2', prof)], [Dr.defenderProfile(o.defLevel ?? 100)]],
    setup(d) { Object.assign(d, { brs: d.m.players.map((q, i) => brain(q, 1.3 + i)), passes: 0, one: 0, losses: 0, passFrom: null, passTo: null, reset: 0, spots: {}, streak0: 0, best: 0 }); resetRondo(d); },
    think(d) {
      const m = d.m, b = m.ball, half = d.L.half, A3 = m.players.filter((q) => q.team === 0), def = m.players[3], inp = [], U = PF.aiUtil;
      if (d.reset > 0) { for (const br of d.brs) { br.action = { type: 'support', spot: { x: br.p.x, y: br.p.y }, label: 'Replacement' }; inp[br.p.id] = play(d, br); } return inp; }
      const bv = hyp(b.vx, b.vy), tp = U.intercept(def, b, def.acc, 120).t;                       // images avant que le défenseur rejoigne le ballon
      let near = null, nd = 1e9; for (const q of A3) { const dd = hyp(q.x - b.x, q.y - b.y); if (dd < nd) { nd = dd; near = q; } }
      const where = (e) => ({ x: e.x + e.vx * 10, y: e.y + e.vy * 10 });
      const inside = (p, mg = 30) => Math.abs(p.x) < half - mg && Math.abs(p.y) < half - mg;
      for (const q of A3) {
        const br = d.brs[q.id], mates = A3.filter((x) => x !== q);
        if (d.passTo === q.id) {
          // --- RECEVEUSE : en une touche si l'angle le permet, sinon contrôle orienté vers la meilleure suite ---
          const back = bv > 0.3 ? { x: -b.vx / bv, y: -b.vy / bv } : norm(b.x - q.x, b.y - q.y);   // d'où vient le ballon
          let best = null, bs = 0, plan = mates[0], ps = -1;
          for (const e of mates) {
            const L = where(e), dir = norm(L.x - q.x, L.y - q.y), dev = Math.acos(Math.max(-1, Math.min(1, back.x * dir.x + back.y * dir.y))) * 180 / Math.PI;
            const lane = toroLane(q.x, q.y, L.x, L.y, def), far = Math.min(1, hyp(def.x - L.x, def.y - L.y) / 170), ok = inside(L, 24) ? 1 : 0.3;
            const vo = TORO.otPhys > 0 ? Math.min(q.kick, otSpeed(bv, back.x * dir.x + back.y * dir.y, q.kick)) : q.kick, need = Math.min(q.kick, 2 + 0.01 * hyp(L.x - q.x, L.y - q.y));   // vitesse possible en une touche
            const s1 = (vo < need ? 0 : lane) * (0.45 + 0.55 * far) * ok * (dev < 35 ? 0.97 : dev < 95 ? 0.9 : dev < 135 ? 0.75 : 0);      // réussite mesurée du geste selon l'angle
            if (s1 > bs) { bs = s1; best = { e, L, dev }; }
            const s2 = lane * (0.45 + 0.55 * far) * ok; if (s2 > ps) { ps = s2; plan = e; }
          }
          if (br.planId != null && br.planId !== plan.id) d.changes = (d.changes || 0) + 1; br.planId = plan.id;                          // elle change de suite prévue pendant que le ballon arrive
          // une touche seulement si le défenseur ne peut pas être sur le ballon avant qu'il m'arrive (marge TORO.safe images)
          const tBall = bv > 0.3 ? Math.max(0, hyp(b.x - q.x, b.y - q.y) - R) / bv : 0, safe = tp > tBall + TORO.safe;
          // temps dont elle disposera une fois le ballon arrivé : assez pour contrôler et bien rejouer → contrôle ; sinon une touche pour l'écarter vite
          const M = U.reachTime(def, q.x, q.y, def.acc) - tBall, calm = TORO.ctl > 0 && M >= TORO.ctl;
          if (best && bs >= 0.5 && safe && !calm) { if (!br.action || !br.action.oneTouch || br.action.mate !== best.e.id) br.action = { type: 'pass', mate: best.e.id, aim: best.L, oneTouch: true, noInstinct: true, noReflex: true, tw: 28, vEnd: TORO.vOT, err: err(q), label: (best.dev < 35 ? 'Remise' : 'Déviation') + ' en une touche → ' + best.e.prof.name }; }
          else if (!br.action || !br.action.oneTouch || hyp(b.x - q.x, b.y - q.y) > 70) br.action = { type: 'receive', orient: true, pose: !!TORO.pose, planDir: norm(where(plan).x - q.x, where(plan).y - q.y), planLabel: plan.prof.name, noOT: true, label: (TORO.pose ? 'Contrôle posé → ' : 'Contrôle orienté → ') + plan.prof.name };
        } else if (q === near && d.passTo == null) {
          // --- PORTEUSE : la passe a-t-elle le temps de partir ? ---
          const bl = hyp(b.x - q.x, b.y - q.y) || 1, ax = { x: (b.x - q.x) / bl, y: (b.y - q.y) / bl };
          let best = null, bs = 0;
          for (const e of mates) {
            const L = where(e), dist = hyp(L.x - b.x, L.y - b.y); if (dist < 80) continue;
            const dir = norm(L.x - b.x, L.y - b.y), tex = PF.execT(ax.x * dir.x + ax.y * dir.y, bv), part = 1 / (1 + Math.exp(-(tp - W().txP * tex - W().txLat) / W().txScale));
            const sc = part * toroLane(b.x, b.y, L.x, L.y, def) * (0.45 + 0.55 * Math.min(1, hyp(def.x - L.x, def.y - L.y) / 170)) * (inside(L, 24) ? 1 : 0.3);
            if (sc > bs) { bs = sc; best = { e, L, tex }; }
          }
          br.hold = (br.hold || 0) + 1;
          const go = best && (bs >= 0.6 || (tp < 45 && bs >= 0.35) || (br.hold > 45 && bs >= 0.4));     // bonne passe : tout de suite ; pressée : la moins mauvaise ; sinon elle attend un peu
          if (br.action && br.action.type === 'pass' && !br.action.oneTouch && (!go || br.action.mate !== best.e.id)) d.changes = (d.changes || 0) + 1;      // elle change d'avis : autre partenaire, ou elle renonce à sa passe
          if (go) { if (!br.action || br.action.type !== 'pass' || br.action.mate !== best.e.id) br.action = { type: 'pass', mate: best.e.id, aim: best.L, noInstinct: true, noReflex: true, tw: 28, vEnd: TORO.vEnd, err: err(q), label: 'Passe → ' + best.e.prof.name }; }
          else br.action = { type: 'protect', noReflex: true, C: { x: 0, y: 0 }, R: half * 0.8, label: tp < 45 ? 'Protège le ballon' : 'Attend une solution' };
        } else {
          // --- PARTENAIRE SANS BALLON : se placer pour recevoir, et pour que la passe d'après soit jouable vite ---
          const src = d.passTo != null && d.passTo !== q.id ? m.players[d.passTo] : b, other = mates.find((x) => x !== near && x.id !== d.passTo) || mates[0], O = d.spots[other.id] || other, old = d.spots[q.id];
          if (!old || m.tick % 10 === q.id) {
            let bsc = -1e9, bp = old || { x: q.x, y: q.y }; const mg = half - TORO.margin;
            for (let gx = -mg; gx <= mg; gx += TORO.step) for (let gy = -mg; gy <= mg; gy += TORO.step) {
              const db = hyp(gx - src.x, gy - src.y); if (db < 150) continue;
              const u1 = norm(src.x - gx, src.y - gy), u2 = norm(O.x - gx, O.y - gy), ang = Math.acos(Math.max(-1, Math.min(1, u1.x * u2.x + u1.y * u2.y))) * 180 / Math.PI;
              const sc = TORO.dyn
                ? toroValue({ x: gx, y: gy }, src, O, def) - (hyp(gx - O.x, gy - O.y) < TORO.apart ? 0.6 : 0) + (old && hyp(gx - old.x, gy - old.y) < 60 ? TORO.stay : 0) - hyp(gx - q.x, gy - q.y) / TORO.walk
                : 0.9 * toroLane(src.x, src.y, gx, gy, def) + 0.5 * Math.min(1, hyp(def.x - gx, def.y - gy) / 220) + 0.35 * Math.max(0, 1 - Math.abs(ang - 70) / 60)
                + 0.3 * toroLane(gx, gy, O.x, O.y, def) - Math.abs(db - 230) / 250 - (hyp(gx - O.x, gy - O.y) < 180 ? 0.6 : 0) + (old && hyp(gx - old.x, gy - old.y) < 60 ? 0.15 : 0) - hyp(gx - q.x, gy - q.y) / 900;
              if (sc > bsc) { bsc = sc; bp = { x: gx, y: gy }; }
            }
            d.spots[q.id] = bp; (d.ctx || (d.ctx = {}))[q.id] = { src: { x: src.x, y: src.y }, O: { x: O.x, y: O.y } };
          }
          br.hold = 0; br.action = { type: 'support', spot: d.spots[q.id], label: 'Se place pour la suite' };
        }
        inp[q.id] = play(d, br);
      }
      // --- DÉFENSEUR : il ne court pas toujours droit sur le ballon. À chaque passe (et de temps en temps), il choisit : presser, se jeter
      // dans une ligne de passe (à gauche ou à droite de celle qui a le ballon), ou feinter (presser, puis couper une ligne au dernier moment).
      const holder = d.passTo != null ? m.players[d.passTo] : near, opts = A3.filter((x) => x !== holder), rng = d.rrng || Math.random;
      let dm = d.dm;
      if (TORO.feint > 0 && d.defWait <= 0 && (!dm || d.t >= dm.until || dm.h !== holder.id)) {
        const r = rng(), f = TORO.feint, e = opts[rng() < 0.5 ? 0 : 1];
        dm = d.dm = r < 1 - f ? { mode: 'presse', h: holder.id, until: d.t + 40 + Math.floor(rng() * 50) }
          : r < 1 - f * 0.35 ? { mode: 'coupe', e: e.id, h: holder.id, until: d.t + 35 + Math.floor(rng() * 45) }
          : { mode: 'feinte', e: e.id, h: holder.id, t1: d.t + 12 + Math.floor(rng() * 18), until: d.t + 50 + Math.floor(rng() * 40) };
        d.feints = (d.feints || 0) + (dm.mode === 'presse' ? 0 : 1);
      }
      const cut = dm && TORO.feint > 0 && (dm.mode === 'coupe' || (dm.mode === 'feinte' && d.t >= dm.t1)) && hyp(b.x - def.x, b.y - def.y) > 55;
      if (d.defWait > 0) d.brs[3].action = { type: 'support', spot: { x: def.x, y: def.y }, label: 'Attend' };
      else if (cut) {
        const e = m.players[dm.e], u = norm(e.x - holder.x, e.y - holder.y), L = hyp(e.x - holder.x, e.y - holder.y), k = Math.min(TORO.cutD, 0.45 * L);
        d.brs[3].action = { type: 'support', spot: { x: holder.x + u.x * k, y: holder.y + u.y * k }, label: (dm.mode === 'feinte' ? 'Feinte : coupe la ligne vers ' : 'Coupe la ligne vers ') + e.prof.name };
      } else d.brs[3].action = { type: 'chase', tackle: true, label: 'Presse et tacle' };
      if (d.defWait > 0) d.defWait--;
      inp[def.id] = play(d, d.brs[3]);
      return inp;
    },
    rules(d) {
      const m = d.m, b = m.ball, half = d.L.half;
      if (d.reset > 0) { if (--d.reset === 0) { resetRondo(d); d.streak0 = d.t; d.dm = null; } return; }
      for (const e of m.events) if (e.type === 'kick' && e.p.team === 0 && e.p.intent === 'pass') { const a = d.brs[e.p.id].action; if (d.passTo === e.p.id) { d.passes++; if (a && a.oneTouch) d.one++; } d.passFrom = e.p.id; d.passTo = a && a.mate; d.brs[e.p.id].action = null; d.brs[e.p.id].hold = 0; d.brs[e.p.id].planId = null; d.brs[e.p.id].randH = null; delete d.spots[e.p.id]; }   // la passe précédente est arrivée (rejouée en une touche) ; la passeuse se replace
      if (m.events.some((e) => e.type === 'kick' && e.p.team === 1)) lose('défenseur');     // tacle : compté même si le ballon rebondit sur une joueuse dans la même image
      const L = m.lastTouch;
      if (L && L.lastTouchTick === m.tick && !(d.reset > 0)) {
        if (L.team === 1) lose('défenseur');
        else if (d.passFrom != null && L.id !== d.passFrom) { d.passes++; d.passFrom = null; if (d.passTo !== L.id) d.passTo = null; else if (!(d.brs[L.id].action && d.brs[L.id].action.oneTouch)) d.passTo = null; }
      }
      if (d.passTo != null && d.passFrom == null && !(d.brs[d.passTo].action && d.brs[d.passTo].action.oneTouch)) d.passTo = null;
      if (Math.abs(b.x) > half || Math.abs(b.y) > half) lose('sorti');
      d.best = Math.max(d.best, (d.t - d.streak0) / 60);
      function lose(w) { if (d.reset > 0) return; d.why = d.why || {}; d.why[w] = (d.why[w] || 0) + 1; d.losses++; if (d.first == null) d.first = d.t / 60; d.passFrom = null; d.passTo = null; d.reset = 40; place(b, b.x, b.y); }
      if (d.t >= TORO.T * 60) { d.done = true; d.ok = d.losses === 0; }
    },
    score(d) { return { time: d.t / 60, whip: 0, lost: d.losses, touch: 0, miss: d.losses, stops: 0, ok: d.done && d.losses === 0, prog: Math.min(1, d.t / (TORO.T * 60)), passes: d.passes, one: d.one, best: d.best,
      total: 6 * d.losses + Math.max(0, 20 - d.passes) * 0.5, res: `${d.losses} ballon(s) perdu(s) · ${d.passes} passes dont ${d.one} en une touche · plus longue série ${d.best.toFixed(1).replace('.', ',')} s` }; },
    draw(ctx, d) {
      const h = d.L.half; ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fillRect(-h, -h, 2 * h, 2 * h);
      // valeur dynamique des places (vert = la receveuse y aurait le temps de rejouer avant le défenseur), et les deux places choisies
      if (TORO.dyn && d.ctx && !(d.reset > 0)) {
        const def = d.m.players[3], cs = Object.keys(d.ctx).filter((id) => d.spots[id]).map((id) => d.ctx[id]), st = 50;
        if (cs.length) for (let gx = -h + st / 2; gx < h; gx += st) for (let gy = -h + st / 2; gy < h; gy += st) {
          let v = 0; for (const c of cs) v = Math.max(v, toroValue({ x: gx, y: gy }, c.src, c.O, def));
          if (v > 0.05) { ctx.fillStyle = `rgba(120,255,140,${(0.32 * v).toFixed(3)})`; ctx.fillRect(gx - st / 2 + 1, gy - st / 2 + 1, st - 2, st - 2); }
        }
        ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.5;
        for (const id in d.spots) { const sp = d.spots[id]; ctx.beginPath(); ctx.arc(sp.x, sp.y, 9, 0, Math.PI * 2); ctx.stroke(); }
      }
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.strokeRect(-h, -h, 2 * h, 2 * h);
    },
    hud: (d) => ({ clock: `${(d.t / 60).toFixed(1)} / ${TORO.T} s · ${d.passes} passes`, pen: `Ballons perdus ${d.losses} · changements de décision ${d.changes || 0} · feintes du défenseur ${d.feints || 0}` }),
    endText: (d) => DR.toro.score(d).res
  };

  /* ======================= 3 ter. Quatre contre deux ======================= */
  // Le pas d'après le taureau : deux défenseurs. L'un presse le ballon (et feinte parfois), l'autre COUVRE : il se tient entre les deux
  // meilleures solutions de la porteuse et saute sur la passe s'il peut l'intercepter. Mêmes principes pour les quatre joueuses :
  // passe seulement si elle a le temps de partir, contrôle posé si la receveuse a le temps (sinon une touche), placements par la valeur dynamique.
  // Réglages des joueuses trouvés par les recherches automatiques de la nuit du 12 décembre.
  // 1) PC, génération 9 : 1,8 → 1,3 ballon perdu (200 essais neufs). 2) GitHub « 4c2-forme-1 », avec l'ORGANISATION À PLUSIEURS (shape) : 1,2 → 0,2 ballon perdu,
  //    81 % d'essais sans perte (300 essais neufs rejoués dans le cloud ; les 8 recherches indépendantes arrivent toutes entre 0,18 et 0,29).
  // Avant toute recherche : margin 60, safe 15, apart 170, stay 0.15, walk 250, vEnd 5, vOT 5, ctl 25, go 0.6, goP 0.35, goH 0.4, val 0, carryT 60, carryD 70, carryP 0.6, ctlT 0, minD 150, pressT 45, holdT 45, shape 0.
  // Après la recherche du PC (sans organisation) : margin 35, safe 11.5, apart 229, stay 0.167, walk 421, vEnd 5.33, vOT 4.69, ctl 16.2, go 0.677, goP 0.269, goH 0.534, val 0.143, carryT 47.4, carryD 76.9, carryP 0.368, ctlT 5.8, minD 191, pressT 36.7, holdT 45.3, rad 2000, spotT 10, dK 0, leadT 10, planAway 0, shape 0.
  const KA = { hx: 320, hy: 250, T: 20, margin: 33, safe: 17, apart: 198, stay: 0.168, walk: 419, step: 25, vEnd: 5.39, vOT: 3.49, ctl: 12.8, look: 20, feint: 0.5, cutD: 110, cover: 0.5, jump: 3, smart: 1, swap: 12, shadeD: 70, gap: 80, sep: 130, v0: 5, rand: 0, model: 1,
    go: 0.417, goP: 0.285, goH: 0.285, val: 0.486, otPhys: 1, carry: 1, carryT: 88.3, carryD: 79.8, carryP: 0.179, meet: 1, ctlT: 5.3, minD: 116, pressT: 33.8, holdT: 17.8,
    rad: 1804, spotT: 4.57, dK: 0.125, leadT: 20.2, planAway: 0.416, spK: 0, spH: 0, spA: 85, srcMeet: 0, resp: 0, cvT: 30,
    shape: 1, aS: 52.7, dS: 305, dF: 461, shR: 31.4 };
  let KC = KA;   // réglages de l'exercice de conservation en cours (KA pour le quatre contre deux, KZ pour sa version orientée)
  // rad : rayon de recherche d'une place autour de soi · spotT : images entre deux choix de place · dK : poids de l'éloignement des défenseurs · leadT : avance donnée à la passe · planAway : part du contrôle orienté à l'opposé du défenseur
  // shape : organisation à plusieurs (0 = chacune pour soi) · aS : angle des deux soutiens de côté par rapport à la direction du centre · dS : leur distance à la porteuse · dF : distance de la joueuse placée vers l'intérieur · shR : liberté autour de son rôle (px)
  // hx, hy : demi-côtés du rectangle · cover : où se tient le défenseur de couverture entre la porteuse (0) et le milieu de ses deux meilleures solutions (1) · jump : avance (images) qu'il lui faut pour sauter sur une passe
  const kaOpp = (D, look) => D.map((o) => ({ x: o.x + o.vx * look, y: o.y + o.vy * look, vx: o.vx, vy: o.vy, seen: true, q: o }));
  const kaLane = (ax, ay, bx, by, D, v0 = KC.v0) => Math.min(PF.aiUtil.laneClear(ax, ay, bx, by, kaOpp(D, 0), v0), KC.look > 0 ? PF.aiUtil.laneClear(ax, ay, bx, by, kaOpp(D, KC.look), v0) : 1);
  /* Chance qu'une passe appuyée ARRIVE — modèle mesuré (outils/passe-interception.js : 14 000 passes imposées au hasard dans le quatre contre deux).
     Deux grandeurs : (1) la marge du défenseur le mieux placé = le minimum, sur la trajectoire AVANT le point où la receveuse rejoint le ballon,
     de (son temps pour y être − le temps du ballon pour y arriver) ; à +15 images la passe arrive toujours, à −40 jamais ; (2) la durée du trajet. */
  const KAP = { c0: -1.2731, m: 0.2008, t: 3.2521, v0: 5.9 };
  // kaPass : la passe de A vers B. Renvoie p (chance d'arriver), le point où la receveuse rejoint le ballon (x, y), quand (tr, images),
  // et M : l'avance qu'elle y aura sur le défenseur le plus proche (images) — c'est là, et pas à sa place de départ, qu'elle devra contrôler et rejouer.
  const kaPass = (ax, ay, bx, by, D, rec, vk) => {
    const U = PF.aiUtil, dx = bx - ax, dy = by - ay, L = hyp(dx, dy); if (L < 1) return { p: 1, x: bx, y: by, tr: 0, M: 0 }; const ux = dx / L, uy = dy / L, v0 = vk || KAP.v0;
    let sr = L;                                                                           // où la receveuse rejoint le ballon (elle va à sa rencontre)
    if (rec) for (let s = 40; s <= L; s += 20) { const t = U.travelTime(s, v0); if (t === Infinity) break; if (U.reachTime(rec, ax + ux * s, ay + uy * s, rec.acc) <= t) { sr = s; break; } }
    let mg = 1e9;
    for (const o of D) for (let s = 0; s <= sr - 10; s += 20) { const t = U.travelTime(s, v0); if (t === Infinity) break; const g = U.reachTime(o, ax + ux * s, ay + uy * s, o.acc) - t; if (g < mg) mg = g; }
    const se = Math.min(sr, 589), tr = U.travelTime(se, v0), x = ax + ux * se, y = ay + uy * se;
    let M = 1e9; for (const o of D) M = Math.min(M, U.reachTime(o, x, y, o.acc) - tr);
    return { p: 1 / (1 + Math.exp(-(KAP.c0 + KAP.m * Math.max(-20, Math.min(25, mg)) + KAP.t * Math.min(tr, 100) / 100))), x, y, tr, M };
  };
  const kaArr = (ax, ay, bx, by, D, rec, vk) => kaPass(ax, ay, bx, by, D, rec, vk).p;
  // couloir vu par les joueuses : le modèle mesuré (KC.model) ou l'ancienne règle approximative
  const kaWay = (ax, ay, bx, by, D, rec, vk) => (KC.model > 0 ? kaArr(ax, ay, bx, by, D, rec, vk) : kaLane(ax, ay, bx, by, D));
  /* Vitesse qu'une passe EN UNE TOUCHE peut avoir : la frappe (au plus `kick` px par image, dans l'axe joueur → ballon) s'AJOUTE à la vitesse du ballon qui arrive.
     Renvoyer vers l'arrière un ballon rapide donne donc une passe molle (6 − sa vitesse) ; le dévier sur le côté ou dans son sens garde de la vitesse.
     cosDev = cosinus de l'angle entre « d'où vient le ballon » et la passe voulue (1 = remise au passeur). */
  const otSpeed = (bv, cosDev, kick) => { const along = -bv * cosDev, perp2 = bv * bv * (1 - cosDev * cosDev); return perp2 >= kick * kick ? 0 : along + Math.sqrt(kick * kick - perp2); };
  const kaReach = (D, x, y) => { let t = 1e9; for (const o of D) t = Math.min(t, PF.aiUtil.reachTime(o, x, y, o.acc)); return t; };
  const kaNear = (D, x, y) => { let t = 1e9; for (const o of D) t = Math.min(t, hyp(o.x - x, o.y - y)); return t; };
  // valeur dynamique d'une place : couloir pour m'y trouver × la meilleure suite que j'y aurais (temps d'avance sur le défenseur le plus proche, comparé au temps de ma passe suivante, et couloir de cette passe)
  const kaValue = (c, src, nexts, D, rec) => {
    const U = PF.aiUtil, W = PF.aiParams, R0 = rec || { x: c.x, y: c.y, vx: 0, vy: 0, acc: D[0].acc };
    if (KC.model > 0 && KC.meet > 0) {
      // avec le modèle mesuré : tout se juge au point où elle REJOINT le ballon (souvent bien avant sa place : elle va à sa rencontre, et les défenseurs aussi)
      const ps = kaPass(src.x, src.y, c.x, c.y, D, R0), u1 = norm(src.x - ps.x, src.y - ps.y); let best = 0;
      for (const O of nexts) { const u2 = norm(O.x - ps.x, O.y - ps.y), tex = PF.execT(u1.x * u2.x + u1.y * u2.y, 1.5);
        best = Math.max(best, (0.6 + 0.4 * kaArr(ps.x, ps.y, O.x, O.y, D, { x: O.x, y: O.y, vx: 0, vy: 0, acc: D[0].acc })) / (1 + Math.exp(-(ps.M - W.txP * tex - W.txLat - KC.ctlT) / W.txScale))); }
      return ps.p * best;
    }
    const dist = hyp(c.x - src.x, c.y - src.y), tB = U.travelTime(dist, Math.min(6, KC.vEnd + 0.01 * dist)); if (tB === Infinity) return 0;
    const M = kaReach(D, c.x, c.y) - tB, u1 = norm(src.x - c.x, src.y - c.y); let best = 0;
    for (const O of nexts) { const u2 = norm(O.x - c.x, O.y - c.y), tex = PF.execT(u1.x * u2.x + u1.y * u2.y, 1.5); best = Math.max(best, (0.6 + 0.4 * kaWay(c.x, c.y, O.x, O.y, D, { x: O.x, y: O.y, vx: 0, vy: 0, acc: D[0].acc })) / (1 + Math.exp(-(M - W.txP * tex - W.txLat) / W.txScale))); }
    return kaWay(src.x, src.y, c.x, c.y, D, R0) * best;
  };
  /* Écart d'angle entre les solutions d'une porteuse placée en o (degrés) : le plus petit écart entre deux solutions voisines.
     Pourquoi ça compte : le presseur ferme une solution extrême, et le défenseur de couverture tient les deux autres À LA FOIS si elles sont
     à moins de 80° l'une de l'autre. Au-delà, il doit en choisir une, et l'autre est libre. */
  const kaGap = (o, pts) => {
    const cx = pts.reduce((t, e) => t + e.x, 0) / pts.length - o.x, cy = pts.reduce((t, e) => t + e.y, 0) / pts.length - o.y;
    const an = pts.map((e) => Math.atan2(cx * (e.y - o.y) - cy * (e.x - o.x), cx * (e.x - o.x) + cy * (e.y - o.y)) * 180 / Math.PI).sort((x, y) => x - y);
    let g = 360; for (let k = 1; k < an.length; k++) g = Math.min(g, an[k] - an[k - 1]); return g;
  };
  Dr.KA = KA; Dr.kaValue = kaValue; Dr.kaPass = kaPass; Dr.kaUse = (K) => { KC = K || KA; };
  DR.quatreDeux = {
    label: 'Quatre contre deux', timeout: KC.T, usesDef: true, defLabel: 'Défenseurs', geste: 'jeu',
    desc: 'Quatre joueuses gardent le ballon dans un rectangle de 640 × 500 px face à deux défenseurs, pendant 20 secondes. Un défenseur presse le ballon (et feinte parfois), l’autre couvre : il se tient entre les deux meilleures solutions et saute sur la passe s’il peut l’intercepter. La porteuse ne passe que si sa passe a le temps de partir ; la receveuse contrôle et redonne quand elle en a le temps, sinon elle joue en une touche ; les trois autres s’organisent autour d’elle, un soutien de chaque côté et une joueuse plus loin vers l’intérieur, et chacune affine sa place selon la valeur dynamique (en vert). Ballon perdu si un défenseur le touche ou s’il sort. Mesure : ballons perdus, passes, plus longue série sans perte.',
    build() { const { hx, hy } = KA; return { cones: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => ({ x: x * hx, y: y * hy })), steps: [], hx, hy, start: { x: 0, y: 0 }, info: `rectangle de ${2 * hx} × ${2 * hy} px` }; },
    teams: (prof, o) => [[prof, copyProf('Partenaire 1', prof), copyProf('Partenaire 2', prof), copyProf('Partenaire 3', prof)], [0, 1].map((i) => { const q = Dr.defenderProfile(o.defLevel ?? 100); q.name = i ? 'Défenseur 2' : 'Défenseur 1'; return q; })],
    setup(d) { Object.assign(d, { brs: d.m.players.map((q, i) => brain(q, 2.7 + i)), passes: 0, one: 0, losses: 0, passFrom: null, passTo: null, reset: 0, spots: {}, streak0: 0, best: 0 }); resetKA(d); },
    think(d) {
      KC = d.K || KA;
      const m = d.m, b = m.ball, { hx, hy } = d.L, A4 = m.players.filter((q) => q.team === 0), D2 = m.players.filter((q) => q.team === 1), inp = [], U = PF.aiUtil;
      if (d.reset > 0) { for (const br of d.brs) { br.action = { type: 'support', spot: { x: br.p.x, y: br.p.y }, label: 'Replacement' }; inp[br.p.id] = play(d, br); } return inp; }
      const bv = hyp(b.vx, b.vy); let tp = 1e9; for (const o of D2) tp = Math.min(tp, U.intercept(o, b, o.acc, 120).t);     // images avant qu'un défenseur rejoigne le ballon
      let near = null, nd = 1e9; for (const q of A4) { const dd = hyp(q.x - b.x, q.y - b.y); if (dd < nd) { nd = dd; near = q; } }
      const where = (e) => ({ x: e.x + e.vx * KC.leadT, y: e.y + e.vy * KC.leadT });
      const inside = (p, mg = 30) => Math.abs(p.x) < hx - mg && Math.abs(p.y) < hy - mg;
      const holder = d.passTo != null ? m.players[d.passTo] : near;
      // ORGANISATION À PLUSIEURS (KC.shape) : autour de la porteuse, un soutien de chaque côté (à ±aS de la direction du centre, à dS) et une joueuse
      // plus loin vers l'intérieur (dF). Les trois rôles sont répartis au plus court ; chacune cherche ensuite sa meilleure place PRÈS de son rôle.
      let roleT = null;
      if (KC.shape > 0) {
        const cn = hyp(holder.x, holder.y), nc = cn > 30 ? { x: -holder.x / cn, y: -holder.y / cn } : (d.shN || { x: 1, y: 0 });
        // jeu orienté (KC.dir) : l'organisation regarde vers la zone à atteindre (à droite), pas vers le centre
        const n0 = KC.dir > 0 ? norm(KC.dirW + (1 - KC.dirW) * nc.x, (1 - KC.dirW) * nc.y) : nc; d.shN = n0;
        const rot = (v, a) => ({ x: v.x * Math.cos(a) - v.y * Math.sin(a), y: v.x * Math.sin(a) + v.y * Math.cos(a) }), aS = KC.aS * Math.PI / 180, mgn = KC.margin;
        const cl = (p) => ({ x: Math.max(-hx + mgn, Math.min(hx - mgn, p.x)), y: Math.max(-hy + mgn, Math.min(hy - mgn, p.y)) });
        const L1 = rot(n0, aS), R1 = rot(n0, -aS), T3 = [cl({ x: holder.x + L1.x * KC.dS, y: holder.y + L1.y * KC.dS }), cl({ x: holder.x + R1.x * KC.dS, y: holder.y + R1.y * KC.dS }), cl({ x: holder.x + n0.x * KC.dF, y: holder.y + n0.y * KC.dF })];
        const off = A4.filter((x) => x !== holder), perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
        let bestP = null, bestC = 1e9; for (const pm of perms) { let c = 0; for (let k = 0; k < 3; k++) c += hyp(off[k].x - T3[pm[k]].x, off[k].y - T3[pm[k]].y); if (d.shA && d.shA.h === holder.id && pm.every((v, k) => d.shA.ids[k] === off[k].id && d.shA.pm[k] === v)) c -= 60; if (c < bestC) { bestC = c; bestP = pm; } }
        d.shA = { h: holder.id, ids: off.map((x) => x.id), pm: bestP }; roleT = {}; off.forEach((x, k) => { roleT[x.id] = T3[bestP[k]]; });
      }
      for (const q of A4) {
        const br = d.brs[q.id], mates = A4.filter((x) => x !== q);
        if (d.passTo === q.id) {
          // --- RECEVEUSE ---
          const back = bv > 0.3 ? { x: -b.vx / bv, y: -b.vy / bv } : norm(b.x - q.x, b.y - q.y);
          let best = null, bs = 0, plan = mates[0], ps = -1;
          for (const e of mates) {
            const L = where(e), dir = norm(L.x - q.x, L.y - q.y), dev = Math.acos(Math.max(-1, Math.min(1, back.x * dir.x + back.y * dir.y))) * 180 / Math.PI;
            const lane = kaWay(q.x, q.y, L.x, L.y, D2, e), far = Math.min(1, kaNear(D2, L.x, L.y) / 170), ok = inside(L, 24) ? 1 : 0.3;
            // une touche : la passe ne peut pas partir plus vite que ce que la physique permet (ballon rapide renvoyé vers l'arrière = passe molle)
            const vo = KC.otPhys > 0 ? Math.min(q.kick, otSpeed(bv, back.x * dir.x + back.y * dir.y, q.kick)) : q.kick, need = Math.min(q.kick, 2 + 0.01 * hyp(L.x - q.x, L.y - q.y));
            const s1 = (KC.otPhys > 0 ? (vo < need ? 0 : kaWay(q.x, q.y, L.x, L.y, D2, e, vo)) : lane) * (0.45 + 0.55 * far) * ok * (dev < 35 ? 0.97 : dev < 95 ? 0.9 : dev < 135 ? 0.75 : 0);
            if (s1 > bs) { bs = s1; best = { e, L, dev }; }
            const s2 = KC.val > 0 ? kaValue(L, q, A4.filter((x) => x !== e).map(where), D2, e) * ok : lane * (0.45 + 0.55 * far) * ok; if (s2 > ps) { ps = s2; plan = e; }
          }
          if (br.planId != null && br.planId !== plan.id) d.changes = (d.changes || 0) + 1; br.planId = plan.id;
          const tBall = bv > 0.3 ? Math.max(0, hyp(b.x - q.x, b.y - q.y) - R) / bv : 0, safe = tp > tBall + KC.safe;
          const M = kaReach(D2, q.x, q.y) - tBall, calm = KC.rand > 0 || (KC.ctl > 0 && M >= KC.ctl);      // assez de temps pour contrôler et bien rejouer ? (toujours contrôle en mode mesure)
          if (best && bs >= 0.5 && safe && !calm) { if (!br.action || !br.action.oneTouch || br.action.mate !== best.e.id) br.action = { type: 'pass', mate: best.e.id, aim: best.L, oneTouch: true, noInstinct: true, noReflex: true, tw: 28, vEnd: KC.vOT, err: err(q), label: (best.dev < 35 ? 'Remise' : 'Déviation') + ' en une touche → ' + best.e.prof.name }; }
          else if (!br.action || !br.action.oneTouch || hyp(b.x - q.x, b.y - q.y) > 70) {
            let pd = norm(where(plan).x - q.x, where(plan).y - q.y);
            if (KC.planAway > 0) { let no = D2[0]; for (const o of D2) if (hyp(o.x - q.x, o.y - q.y) < hyp(no.x - q.x, no.y - q.y)) no = o; const aw = norm(q.x - no.x, q.y - no.y); pd = norm((1 - KC.planAway) * pd.x + KC.planAway * aw.x, (1 - KC.planAway) * pd.y + KC.planAway * aw.y); }
            br.action = { type: 'receive', orient: true, pose: true, planDir: pd, planLabel: plan.prof.name, noOT: true, label: 'Contrôle posé → ' + plan.prof.name };
          }
        } else if (q === near && d.passTo == null) {
          // --- PORTEUSE ---
          const bl = hyp(b.x - q.x, b.y - q.y) || 1, ax = { x: (b.x - q.x) / bl, y: (b.y - q.y) / bl };
          let best = null, bs = 0;
          for (const e of mates) {
            const L = where(e), dist = hyp(L.x - b.x, L.y - b.y); if (dist < 80) continue;
            const dir = norm(L.x - b.x, L.y - b.y), tex = PF.execT(ax.x * dir.x + ax.y * dir.y, bv), part = 1 / (1 + Math.exp(-(tp - W().txP * tex - W().txLat) / W().txScale));
            // la passe vaut ce que vaut la place où elle arrive (y arriver, puis avoir le temps d'y contrôler et de rejouer) : part KC.val, le reste à l'ancienne règle
            const sOld = KC.val < 1 ? kaWay(b.x, b.y, L.x, L.y, D2, e) * (0.45 + 0.55 * Math.min(1, kaNear(D2, L.x, L.y) / 170)) : 0, sNew = KC.val > 0 ? kaValue(L, b, A4.filter((x) => x !== e).map(where), D2, e) : 0;
            const sc = part * ((1 - KC.val) * sOld + KC.val * sNew) * (inside(L, 24) ? 1 : 0.3) * (KC.dir > 0 ? 1 + KC.prog * Math.max(-1, Math.min(1, (L.x - b.x) / 300)) : 1);   // jeu orienté : une passe qui fait avancer vaut plus
            if (sc > bs) { bs = sc; best = { e, L, tex }; }
          }
          if (KC.dir > 0) {
            // jeu orienté : s'il y a de l'espace devant, elle avance balle au pied (sauf si une bonne passe fait gagner plus de terrain)
            const ahead = { x: Math.min(hx - 20, b.x + KC.runD), y: b.y }, free = kaReach(D2, ahead.x, ahead.y) - KC.runD / 2.3;
            if (free >= KC.runM && !(best && bs >= KC.go && best.L.x - b.x > KC.runD)) { br.hold = 0; br.cs = null; br.action = { type: 'carry', T: ahead, path: [{ x: b.x, y: b.y }, ahead], label: 'Avance balle au pied' }; inp[q.id] = play(d, br); continue; }
          }
          br.hold = (br.hold || 0) + 1;
          if (KC.rand > 0) {
            // MODE MESURE : après une attente tirée au hasard, passe imposée à une partenaire tirée au hasard, quel que soit le couloir
            // (sert à apprendre quand une passe est interceptée, sans le biais de « elle ne tente que celles qu'elle croit bonnes »)
            const rr = d.rrng || Math.random;
            if (br.randH == null) { br.randH = 3 + Math.floor(rr() * 30); br.randM = mates[Math.floor(rr() * mates.length)].id; }
            const e = m.players[br.randM];
            if (br.hold >= br.randH && hyp(e.x - b.x, e.y - b.y) >= 80) { if (!br.action || br.action.type !== 'pass' || br.action.mate !== e.id) br.action = { type: 'pass', mate: e.id, aim: where(e), noInstinct: true, noReflex: true, tw: 28, vEnd: KC.vEnd, err: err(q), label: 'Passe imposée → ' + e.prof.name }; }
            else br.action = { type: 'protect', noReflex: true, C: { x: 0, y: 0 }, R: Math.min(hx, hy) * 0.8, label: 'Attend (mesure)' };
            inp[q.id] = play(d, br); continue;
          }
          const go = best && (bs >= KC.go || (tp < KC.pressT && bs >= KC.goP) || (br.hold > KC.holdT && bs >= KC.goH));
          if (br.action && br.action.type === 'pass' && !br.action.oneTouch && (!go || br.action.mate !== best.e.id)) d.changes = (d.changes || 0) + 1;
          if (go) { if (!br.action || br.action.type !== 'pass' || br.action.mate !== best.e.id) br.action = { type: 'pass', mate: best.e.id, aim: best.L, noInstinct: true, noReflex: true, tw: 28, vEnd: KC.vEnd, err: err(q), label: 'Passe → ' + best.e.prof.name }; }
          else if (KC.carry > 0 && tp < KC.carryT) {
            // Pas de solution et le presseur arrive : au lieu de protéger sur place, elle CONDUIT vers l'endroit qui lui donne le plus de temps
            // et la meilleure passe (les angles changent, les partenaires se replacent)
            if (!br.cs || d.t >= br.cs.until) {
              let bv2 = -1e9, bp = null;
              for (let k = 0; k < 12; k++) { const an = k * Math.PI / 6, c = { x: b.x + Math.cos(an) * KC.carryD, y: b.y + Math.sin(an) * KC.carryD }; if (!inside(c, 35)) continue;
                let pv = 0; for (const e of mates) { const L = where(e); if (hyp(L.x - c.x, L.y - c.y) >= 80) pv = Math.max(pv, kaWay(c.x, c.y, L.x, L.y, D2, e)); }
                const v = Math.min(1, (kaReach(D2, c.x, c.y) - KC.carryD / 2.4) / 60) + KC.carryP * pv; if (v > bv2) { bv2 = v; bp = c; } }
              br.cs = bp ? { x: bp.x, y: bp.y, until: d.t + 15 } : null;
            }
            br.action = br.cs ? { type: 'carry', T: br.cs, path: [{ x: b.x, y: b.y }, { x: br.cs.x, y: br.cs.y }], label: 'Conduit vers l’espace' } : { type: 'protect', noReflex: true, C: { x: 0, y: 0 }, R: Math.min(hx, hy) * 0.8, label: 'Protège le ballon' };
          }
          else br.action = { type: 'protect', noReflex: true, C: { x: 0, y: 0 }, R: Math.min(hx, hy) * 0.8, label: tp < 45 ? 'Protège le ballon' : 'Attend une solution' };
        } else {
          // --- SANS BALLON : la place qui vaut le plus (être trouvable, et avoir une bonne suite), sans marcher sur celle d'une partenaire ---
          const srcP = d.passTo != null && d.passTo !== q.id ? m.players[d.passTo] : near, old = d.spots[q.id];
          // d'où partira la passe suivante : le ballon s'il est au pied ; pendant qu'il vole, le point où la receveuse le REJOINDRA (KC.srcMeet), pas sa place actuelle
          let src = b; if (d.passTo != null && d.passTo !== q.id) { src = srcP; if (KC.srcMeet > 0 && bv > 0.3) { const ip = U.intercept(srcP, b, srcP.acc, 120); src = { x: ip.x, y: ip.y }; } }
          const others = mates.filter((x) => x !== srcP).map((x) => d.spots[x.id] || x);
          const sT = Math.max(2, Math.round(KC.spotT));
          if (!old || m.tick % sT === q.id % sT) {
            let bsc = -1e9, bp = old || { x: q.x, y: q.y };
            for (let gx = -hx + KC.margin; gx <= hx - KC.margin; gx += KC.step) for (let gy = -hy + KC.margin; gy <= hy - KC.margin; gy += KC.step) {
              if (hyp(gx - src.x, gy - src.y) < KC.minD || hyp(gx - q.x, gy - q.y) > KC.rad) continue;
              if (roleT && roleT[q.id] && hyp(gx - roleT[q.id].x, gy - roleT[q.id].y) > KC.shR) continue;      // sa place : près de son rôle
              // Réponse des défenseurs (KC.resp) : le défenseur de couverture ne restera pas où il est, il se replacera en fonction de MA place.
              // Je juge donc la place avec lui là où il ira (sa règle : entre les deux solutions ouvertes si elles sont à moins de 80° l'une de l'autre, sinon sur la plus proche).
              let Dv = D2;
              if (KC.resp > 0 && d.presser != null) {
                const prD = D2[d.presser], cvD = D2[1 - d.presser], me = { x: gx, y: gy, id: q.id }, opts2 = [me, ...mates.filter((x) => x !== srcP).map((x) => ({ x: (d.spots[x.id] || x).x, y: (d.spots[x.id] || x).y, id: x.id }))];
                const shutId = d.shade && d.shade.h === srcP.id ? d.shade.e : null, open2 = opts2.filter((e) => e.id !== shutId), H0 = src;
                if (open2.length) {
                  const e0 = open2[0], e1 = open2[1] || open2[0], d0 = norm(e0.x - H0.x, e0.y - H0.y), d1 = norm(e1.x - H0.x, e1.y - H0.y), gp = Math.acos(Math.max(-1, Math.min(1, d0.x * d1.x + d0.y * d1.y))) * 180 / Math.PI;
                  let tx2, ty2; if (open2.length > 1 && gp <= KC.gap) { tx2 = H0.x + ((e0.x + e1.x) / 2 - H0.x) * KC.cover; ty2 = H0.y + ((e0.y + e1.y) / 2 - H0.y) * KC.cover; }
                  else { const e = open2.length > 1 && hyp(e1.x - H0.x, e1.y - H0.y) < hyp(e0.x - H0.x, e0.y - H0.y) ? e1 : e0; tx2 = H0.x + (e.x - H0.x) * KC.cover; ty2 = H0.y + (e.y - H0.y) * KC.cover; }
                  const dd = hyp(tx2 - cvD.x, ty2 - cvD.y), k2 = dd > 1 ? Math.min(1, KC.cvT * 2.6 / dd) : 0;
                  Dv = [prD, { x: cvD.x + (tx2 - cvD.x) * k2, y: cvD.y + (ty2 - cvD.y) * k2, vx: 0, vy: 0, acc: cvD.acc }];
                }
              }
              let sc = kaValue({ x: gx, y: gy }, src, others, Dv) + (old && hyp(gx - old.x, gy - old.y) < 60 ? KC.stay : 0) - hyp(gx - q.x, gy - q.y) / KC.walk + (KC.dK > 0 ? KC.dK * Math.min(1, kaNear(D2, gx, gy) / 170) : 0) + (KC.dir > 0 ? KC.progS * (gx - src.x) / 400 : 0);
              for (const O of others) if (hyp(gx - O.x, gy - O.y) < KC.apart) sc -= 0.6;
              // angles de passe : (1) avec moi ici, les solutions de la porteuse sont-elles assez écartées pour que la couverture ne puisse pas en tenir deux ?
              // (2) si je reçois ici, mes propres solutions le seront-elles (un coin n'offre que 90°) ?
              if (KC.spK > 0) sc += KC.spK * Math.min(1, kaGap(src, [{ x: gx, y: gy }, ...others]) / KC.spA);
              if (KC.spH > 0) sc += KC.spH * Math.min(1, kaGap({ x: gx, y: gy }, [srcP, ...others]) / KC.spA);
              if (sc > bsc) { bsc = sc; bp = { x: gx, y: gy }; }
            }
            d.spots[q.id] = bp; (d.ctx || (d.ctx = {}))[q.id] = { src: { x: src.x, y: src.y }, others: others.map((O) => ({ x: O.x, y: O.y })) };
          }
          br.hold = 0; br.action = { type: 'support', spot: d.spots[q.id], label: 'Se place pour la suite' };
        }
        inp[q.id] = play(d, br);
      }
      // --- DÉFENSEURS ---
      // KC.brainDef : les défenseurs sont joués par le cerveau du match (un qui presse, un qui couvre devant son but) au lieu de la paire de l'exercice
      if (KC.brainDef > 0) { m.aiTeams = [1]; m.phase = 'play'; let k = 1; for (const q of m.players) { if (q.team === 1) q.slot = k++; else if (!q.slot) q.slot = 3; } const bi = PF.ai.think(m); for (const o of D2) inp[o.id] = bi[o.id]; return inp; }
      const rng = d.rrng || Math.random, ti = D2.map((o) => U.intercept(o, b, o.acc, 120).t);
      if (KC.smart > 0) {
        // Une PAIRE : le presseur va sur la porteuse en FERMANT UN CÔTÉ (il arrive par la ligne de passe vers une solution extrême) ; l'autre se tient
        // en retrait, de l'autre côté, entre les solutions restées ouvertes, et saute sur la passe. Quand le ballon change de joueuse, le plus proche
        // d'elle devient presseur et l'ancien presseur redescend couvrir.
        const tr = D2.map((o) => U.reachTime(o, holder.x, holder.y, o.acc));
        if (d.presser == null || tr[1 - d.presser] < tr[d.presser] - KC.swap) { d.presser = tr[0] <= tr[1] ? 0 : 1; d.shade = null; }
        const pr = D2[d.presser], cv = D2[1 - d.presser], opts = A4.filter((x) => x !== holder);
        if (!d.shade || d.shade.h !== holder.id) {
          // solutions rangées par angle autour de la porteuse ; il ferme une des deux extrêmes (celle du milieu reste à la couverture), la plus proche de sa course
          const cx = opts.reduce((t, e) => t + e.x, 0) / opts.length - holder.x, cy = opts.reduce((t, e) => t + e.y, 0) / opts.length - holder.y;
          const sa = (x, y) => Math.atan2(cx * y - cy * x, cx * x + cy * y), so = opts.map((e) => ({ e, a: sa(e.x - holder.x, e.y - holder.y) })).sort((x, y) => x.a - y.a);
          const ap = sa(pr.x - holder.x, pr.y - holder.y), lo = so[0], hi = so[so.length - 1];
          let pick = Math.abs(ap - lo.a) <= Math.abs(ap - hi.a) ? lo : hi; if (rng() < 0.3 * KC.feint) pick = pick === lo ? hi : lo;     // parfois il ferme l'autre côté
          d.shade = { h: holder.id, e: pick.e.id, done: false };
        }
        let dm = d.dm;
        if (KC.feint > 0 && d.defWait <= 0 && (!dm || d.t >= dm.until || dm.h !== holder.id)) {
          const r = rng(), f = KC.feint, e = opts[Math.floor(rng() * opts.length)];
          dm = d.dm = r < 1 - f ? { mode: 'presse', h: holder.id, until: d.t + 40 + Math.floor(rng() * 50) }
            : r < 1 - f * 0.35 ? { mode: 'coupe', e: e.id, h: holder.id, until: d.t + 35 + Math.floor(rng() * 45) }
            : { mode: 'feinte', e: e.id, h: holder.id, t1: d.t + 12 + Math.floor(rng() * 18), until: d.t + 50 + Math.floor(rng() * 40) };
          d.feints = (d.feints || 0) + (dm.mode === 'presse' ? 0 : 1);
        }
        const cut = dm && KC.feint > 0 && (dm.mode === 'coupe' || (dm.mode === 'feinte' && d.t >= dm.t1)) && hyp(b.x - pr.x, b.y - pr.y) > 55;
        const shut = m.players[cut ? dm.e : d.shade.e];                                // la solution que le presseur ferme en ce moment
        if (d.defWait > 0) { for (const o of D2) d.brs[o.id].action = { type: 'support', spot: { x: o.x, y: o.y }, label: 'Attend' }; d.defWait--; }
        else {
          const u = norm(shut.x - holder.x, shut.y - holder.y), L = hyp(shut.x - holder.x, shut.y - holder.y);
          if (cut) { const k = Math.min(KC.cutD, 0.45 * L); d.brs[pr.id].action = { type: 'support', spot: { x: holder.x + u.x * k, y: holder.y + u.y * k }, label: (dm.mode === 'feinte' ? 'Feinte : coupe la ligne vers ' : 'Coupe la ligne vers ') + shut.prof.name }; }
          else {
            const wp = { x: holder.x + u.x * KC.shadeD, y: holder.y + u.y * KC.shadeD };
            if (hyp(pr.x - wp.x, pr.y - wp.y) < 28 || hyp(b.x - pr.x, b.y - pr.y) < KC.shadeD + 15) d.shade.done = true;
            d.brs[pr.id].action = d.shade.done ? { type: 'chase', tackle: true, label: 'Presse en fermant ' + shut.prof.name } : { type: 'support', spot: wp, label: 'Vient fermer ' + shut.prof.name };
          }
          const rec = d.passTo != null ? m.players[d.passTo] : null, tc = ti[1 - d.presser], tq = rec ? U.intercept(rec, b, rec.acc, 120).t : 1e9;
          if ((rec && tc < tq - KC.jump) || hyp(b.x - cv.x, b.y - cv.y) < 60) d.brs[cv.id].action = { type: 'chase', tackle: true, label: 'Saute sur la passe' };
          else {
            const open = opts.filter((e) => e !== shut); let sp, lab;
            const d0 = norm(open[0].x - holder.x, open[0].y - holder.y), d1 = open[1] ? norm(open[1].x - holder.x, open[1].y - holder.y) : d0, gap = Math.acos(Math.max(-1, Math.min(1, d0.x * d1.x + d0.y * d1.y))) * 180 / Math.PI;
            if (open.length > 1 && gap <= KC.gap) { const mx = (open[0].x + open[1].x) / 2, my = (open[0].y + open[1].y) / 2; sp = { x: holder.x + (mx - holder.x) * KC.cover, y: holder.y + (my - holder.y) * KC.cover }; lab = 'Couvre ' + open[0].prof.name + ' et ' + open[1].prof.name; }
            else { const e = open.length > 1 && hyp(open[1].x - holder.x, open[1].y - holder.y) < hyp(open[0].x - holder.x, open[0].y - holder.y) ? open[1] : open[0]; sp = { x: holder.x + (e.x - holder.x) * KC.cover, y: holder.y + (e.y - holder.y) * KC.cover }; lab = 'Couvre ' + e.prof.name; }
            const ds = hyp(sp.x - pr.x, sp.y - pr.y); if (ds < KC.sep) { const w = ds > 1 ? { x: (sp.x - pr.x) / ds, y: (sp.y - pr.y) / ds } : { x: -u.y, y: u.x }; sp = { x: pr.x + w.x * KC.sep, y: pr.y + w.y * KC.sep }; }   // jamais collé au presseur
            sp.x = Math.max(-hx + 20, Math.min(hx - 20, sp.x)); sp.y = Math.max(-hy + 20, Math.min(hy - 20, sp.y));
            d.brs[cv.id].action = { type: 'support', spot: sp, label: lab };
          }
        }
      } else {
        if (d.presser == null || ti[1 - d.presser] < ti[d.presser] - 10) d.presser = ti[0] <= ti[1] ? 0 : 1;
        const pr = D2[d.presser], cv = D2[1 - d.presser], opts = A4.filter((x) => x !== holder);
        let dm = d.dm;
        if (KC.feint > 0 && d.defWait <= 0 && (!dm || d.t >= dm.until || dm.h !== holder.id)) {
          const r = rng(), f = KC.feint, e = opts[Math.floor(rng() * opts.length)];
          dm = d.dm = r < 1 - f ? { mode: 'presse', h: holder.id, until: d.t + 40 + Math.floor(rng() * 50) }
            : r < 1 - f * 0.35 ? { mode: 'coupe', e: e.id, h: holder.id, until: d.t + 35 + Math.floor(rng() * 45) }
            : { mode: 'feinte', e: e.id, h: holder.id, t1: d.t + 12 + Math.floor(rng() * 18), until: d.t + 50 + Math.floor(rng() * 40) };
          d.feints = (d.feints || 0) + (dm.mode === 'presse' ? 0 : 1);
        }
        const cut = dm && KC.feint > 0 && (dm.mode === 'coupe' || (dm.mode === 'feinte' && d.t >= dm.t1)) && hyp(b.x - pr.x, b.y - pr.y) > 55;
        if (d.defWait > 0) { for (const o of D2) d.brs[o.id].action = { type: 'support', spot: { x: o.x, y: o.y }, label: 'Attend' }; d.defWait--; }
        else {
          if (cut) { const e = m.players[dm.e], u = norm(e.x - holder.x, e.y - holder.y), L = hyp(e.x - holder.x, e.y - holder.y), k = Math.min(KC.cutD, 0.45 * L);
            d.brs[pr.id].action = { type: 'support', spot: { x: holder.x + u.x * k, y: holder.y + u.y * k }, label: (dm.mode === 'feinte' ? 'Feinte : coupe la ligne vers ' : 'Coupe la ligne vers ') + e.prof.name }; }
          else d.brs[pr.id].action = { type: 'chase', tackle: true, label: 'Presse et tacle' };
          // couverture : entre les deux solutions que le presseur ne gêne pas ; il saute si la passe est interceptable ou si le ballon traîne près de lui
          const rec = d.passTo != null ? m.players[d.passTo] : null, tc = ti[1 - d.presser], tr = rec ? U.intercept(rec, b, rec.acc, 120).t : 1e9;
          if ((rec && tc < tr - KC.jump) || hyp(b.x - cv.x, b.y - cv.y) < 60) d.brs[cv.id].action = { type: 'chase', tackle: true, label: 'Saute sur la passe' };
          else {
            const rk = opts.map((e) => ({ e, s: PF.aiUtil.laneClear(holder.x, holder.y, e.x, e.y, kaOpp([pr], 0), 4) - hyp(e.x - holder.x, e.y - holder.y) / 2000 })).sort((x, y) => y.s - x.s);
            const e1 = rk[0].e, e2 = (rk[1] || rk[0]).e, mx = (e1.x + e2.x) / 2, my = (e1.y + e2.y) / 2;
            d.brs[cv.id].action = { type: 'support', spot: { x: holder.x + (mx - holder.x) * KC.cover, y: holder.y + (my - holder.y) * KC.cover }, label: 'Couvre ' + e1.prof.name + ' et ' + e2.prof.name };
          }
        }
      }
      for (const o of D2) inp[o.id] = play(d, d.brs[o.id]);
      return inp;
    },
    rules(d) {
      KC = d.K || KA;
      const m = d.m, b = m.ball, { hx, hy } = d.L;
      if (d.reset > 0) { if (--d.reset === 0) { resetKA(d); d.streak0 = d.t; d.dm = null; d.presser = null; d.shade = null; } return; }
      for (const e of m.events) if (e.type === 'kick' && e.p.team === 0 && e.p.intent === 'pass') { const a = d.brs[e.p.id].action; if (d.passTo === e.p.id) { d.passes++; if (a && a.oneTouch) d.one++; } d.passFrom = e.p.id; d.passTo = a && a.mate; d.brs[e.p.id].action = null; d.brs[e.p.id].hold = 0; d.brs[e.p.id].planId = null; d.brs[e.p.id].randH = null; delete d.spots[e.p.id]; }
      if (m.events.some((e) => e.type === 'kick' && e.p.team === 1)) lose('défenseur');     // tacle : compté même si le ballon rebondit sur une joueuse dans la même image
      const L = m.lastTouch;
      if (L && L.lastTouchTick === m.tick && !(d.reset > 0)) {
        if (L.team === 1) lose('défenseur');
        else if (d.passFrom != null && L.id !== d.passFrom) { d.passes++; d.passFrom = null; if (d.passTo !== L.id) d.passTo = null; else if (!(d.brs[L.id].action && d.brs[L.id].action.oneTouch)) d.passTo = null; }
      }
      if (d.passTo != null && d.passFrom == null && !(d.brs[d.passTo].action && d.brs[d.passTo].action.oneTouch)) d.passTo = null;
      if (Math.abs(b.x) > hx || Math.abs(b.y) > hy) lose('sorti');
      d.best = Math.max(d.best, (d.t - d.streak0) / 60);
      function lose(w) { if (d.reset > 0) return; d.why = d.why || {}; d.why[w] = (d.why[w] || 0) + 1; d.losses++; if (d.first == null) d.first = d.t / 60; d.passFrom = null; d.passTo = null; d.reset = 40; place(b, b.x, b.y); }
      if (d.t >= KC.T * 60) { d.done = true; d.ok = d.losses === 0; }
    },
    score(d) { return { time: d.t / 60, whip: 0, lost: d.losses, touch: 0, miss: d.losses, stops: 0, ok: d.done && d.losses === 0, prog: Math.min(1, d.t / (KA.T * 60)), passes: d.passes, one: d.one, best: d.best,
      total: 6 * d.losses + Math.max(0, 20 - d.passes) * 0.5, res: `${d.losses} ballon(s) perdu(s) · ${d.passes} passes dont ${d.one} en une touche · plus longue série ${d.best.toFixed(1).replace('.', ',')} s` }; },
    draw(ctx, d) {
      KC = d.K || KA;
      const { hx, hy } = d.L; ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fillRect(-hx, -hy, 2 * hx, 2 * hy);
      if (d.ctx && !(d.reset > 0)) {
        const D2 = d.m.players.filter((q) => q.team === 1), cs = Object.keys(d.ctx).filter((id) => d.spots[id]).map((id) => d.ctx[id]), st = 50;
        if (cs.length) for (let gx = -hx + st / 2; gx < hx; gx += st) for (let gy = -hy + st / 2; gy < hy; gy += st) {
          let v = 0; for (const c of cs) v = Math.max(v, kaValue({ x: gx, y: gy }, c.src, c.others, D2));
          if (v > 0.05) { ctx.fillStyle = `rgba(120,255,140,${(0.32 * v).toFixed(3)})`; ctx.fillRect(gx - st / 2 + 1, gy - st / 2 + 1, st - 2, st - 2); }
        }
        ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.5;
        for (const id in d.spots) { const sp = d.spots[id]; ctx.beginPath(); ctx.arc(sp.x, sp.y, 9, 0, Math.PI * 2); ctx.stroke(); }
      }
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.strokeRect(-hx, -hy, 2 * hx, 2 * hy);
    },
    hud: (d) => ({ clock: `${(d.t / 60).toFixed(1)} / ${(d.K || KA).T} s · ${d.passes} passes`, pen: `Ballons perdus ${d.losses} · changements de décision ${d.changes || 0} · feintes du presseur ${d.feints || 0}` }),
    endText: (d) => DR.quatreDeux.score(d).res
  };
  function resetKA(d) {
    // remise en jeu variée : les quatre joueuses près des coins (un peu décalées), ballon au pied de l'une d'elles, les deux défenseurs au milieu
    const { hx, hy } = d.L, P = d.m.players, rng = d.rrng || (d.rrng = Dr.mulberry(d.seed + 17)), j = () => (rng() - 0.5) * 40;
    const spots = [[-hx + 50, -hy + 50], [hx - 50, -hy + 50], [hx - 50, hy - 50], [-hx + 50, hy - 50]], k0 = Math.floor(rng() * 4);
    for (let i = 0; i < 4; i++) { const s = spots[(i + k0) % 4]; place(P[i], s[0] + j(), s[1] + j()); }
    place(P[4], -40 + j(), j()); place(P[5], 40 + j(), j());
    const c = P[Math.floor(rng() * 4)], dir = norm(-c.x, -c.y);
    place(d.m.ball, c.x + dir.x * 26, c.y + dir.y * 26); d.defWait = 30; d.passFrom = null; d.passTo = null; d.spots = {}; d.ctx = {};
    for (const br of d.brs) { br.action = null; br.hold = 0; br.planId = null; }
  }

  /* ======================= 3 quater. Quatre contre deux ORIENTÉ ======================= */
  // Le pas vers le match : le jeu a une direction. Même organisation et mêmes défenseurs que le quatre contre deux, mais il faut AMENER le ballon
  // dans une zone, à l'autre bout d'un rectangle de 900 × 500 px. Huit ballons par passage ; chacun est gagné quand une joueuse touche le ballon
  // dans la zone, perdu si un défenseur le touche, s'il sort, ou après 12 secondes.
  // Réglages trouvés par la recherche GitHub « oriente-1 » (12 déc.) : 90 % des ballons amenés dans la zone sur 480 ballons neufs, contre 37 % avec les
  // réglages à la main (ceux du quatre contre deux, plus dirW 0.7, prog 0.5, progS 0.3, runM 25, runD 80).
  const KZ = Object.assign({}, KA, { hx: 450, hy: 250, T: 12, reps: 8, zone: 100, dir: 1,
    margin: 33.8, safe: 24.8, apart: 241, stay: 0.179, walk: 396, ctl: 10.3, go: 0.318, goP: 0.433, goH: 0.17, pressT: 22, holdT: 22.3, carryT: 107, carryD: 97.4, carryP: 0.382, ctlT: 22.5, minD: 121, val: 0.317,
    vEnd: 4.48, vOT: 3.65, rad: 230, spotT: 4.8, dK: 0.042, leadT: 9.72, planAway: 0.467, aS: 51.4, dS: 344, dF: 366, shR: 39.1, dirW: 0.627, prog: 0.166, progS: 0.493, runM: 6.45, runD: 141 });
  // dir : jeu orienté · dirW : part de la direction « vers la zone » dans l'organisation (le reste : vers l'axe) · prog : bonus d'une passe qui fait avancer
  // progS : bonus d'une place plus haute pour les joueuses sans ballon · runM : avance (images) qu'il faut pour avancer balle au pied · runD : longueur d'une avancée (px)
  Dr.KZ = KZ;
  DR.quatreDeuxOriente = {
    label: 'Quatre contre deux orienté', timeout: KZ.reps * (KZ.T + 1.5), usesDef: true, defLabel: 'Défenseurs', geste: 'jeu',
    desc: 'Le quatre contre deux avec une direction de jeu. Les quatre joueuses partent de la gauche d’un rectangle de 900 × 500 px et doivent amener le ballon dans la zone de droite (les 100 derniers px), face aux deux mêmes défenseurs : l’un presse en fermant un côté, l’autre couvre. Même organisation qu’au quatre contre deux, tournée vers la zone : un soutien de chaque côté de la porteuse et une joueuse plus haut ; la porteuse avance balle au pied quand elle a de l’espace. Huit ballons. Un ballon est gagné quand une joueuse le touche dans la zone ; il est perdu si un défenseur le touche, s’il sort, ou au bout de 12 secondes.',
    build() { const { hx, hy } = KZ; return { cones: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => ({ x: x * hx, y: y * hy })), steps: [], hx, hy, zoneX: hx - KZ.zone, start: { x: -hx + 70, y: 0 }, info: `rectangle de ${2 * hx} × ${2 * hy} px, zone à atteindre à droite` }; },
    teams: (prof, o) => DR.quatreDeux.teams(prof, o),
    setup(d) { Object.assign(d, { K: KZ, brs: d.m.players.map((q, i) => brain(q, 2.7 + i)), passes: 0, one: 0, losses: 0, passFrom: null, passTo: null, reset: 0, spots: {}, rep: 0, results: [], repT: 0, repP: 0 }); resetKZ(d); },
    think(d) { return DR.quatreDeux.think(d); },
    rules(d) {
      KC = KZ;
      const m = d.m, b = m.ball, { hx, hy, zoneX } = d.L;
      if (d.reset > 0) { if (--d.reset === 0) { d.rep++; if (d.rep >= KZ.reps) { d.done = true; d.ok = d.results.every((r) => r.ok); } else { resetKZ(d); d.dm = null; d.presser = null; d.shade = null; } } return; }
      d.repT++;
      const end = (ok, out) => { if (d.reset > 0) return; d.results.push({ ok, out, t: d.repT / 60, passes: d.passes - d.repP, x: b.x }); if (!ok) { d.losses++; d.why = d.why || {}; d.why[out] = (d.why[out] || 0) + 1; } d.passFrom = null; d.passTo = null; d.reset = 45; place(b, b.x, b.y); };
      for (const e of m.events) if (e.type === 'kick' && e.p.team === 0 && e.p.intent === 'pass') { const a = d.brs[e.p.id].action; if (d.passTo === e.p.id) { d.passes++; if (a && a.oneTouch) d.one++; } d.passFrom = e.p.id; d.passTo = a && a.mate; d.brs[e.p.id].action = null; d.brs[e.p.id].hold = 0; d.brs[e.p.id].planId = null; d.brs[e.p.id].randH = null; delete d.spots[e.p.id]; }
      if (m.events.some((e) => e.type === 'kick' && e.p.team === 1)) return end(false, 'défenseur');
      const L = m.lastTouch;
      if (L && L.lastTouchTick === m.tick) {
        if (L.team === 1) return end(false, 'défenseur');
        if (b.x > zoneX && Math.abs(b.y) <= hy && b.x <= hx) return end(true, 'zone atteinte');
        if (d.passFrom != null && L.id !== d.passFrom) { d.passes++; d.passFrom = null; if (d.passTo !== L.id) d.passTo = null; else if (!(d.brs[L.id].action && d.brs[L.id].action.oneTouch)) d.passTo = null; }
      }
      if (d.passTo != null && d.passFrom == null && !(d.brs[d.passTo].action && d.brs[d.passTo].action.oneTouch)) d.passTo = null;
      if (Math.abs(b.x) > hx || Math.abs(b.y) > hy) return end(false, 'sorti');
      if (d.repT >= KZ.T * 60) return end(false, 'temps dépassé');
    },
    score(d) {
      const rs = d.results, n = KZ.reps, ok = rs.filter((r) => r.ok), tAv = ok.length ? ok.reduce((s, r) => s + r.t, 0) / ok.length : null, why = {}; for (const r of rs) if (!r.ok) why[r.out] = (why[r.out] || 0) + 1;
      // pénalité : le temps mis pour atteindre la zone (s) ; 12 s + 4 pour un ballon perdu
      const pen = rs.reduce((s, r) => s + (r.ok ? r.t : KZ.T + 4), 0) + (n - rs.length) * (KZ.T + 4);
      return { time: d.t / 60, whip: 0, lost: rs.length - ok.length, touch: 0, miss: n - ok.length, stops: 0, ok: d.done && ok.length === n, prog: rs.length / n, okN: ok.length, n, tAv, total: pen,
        res: `${ok.length}/${n} ballons amenés dans la zone` + (tAv != null ? ` en ${tAv.toFixed(1).replace('.', ',')} s en moyenne` : '') + (Object.keys(why).length ? ' · ' + Object.entries(why).map(([k, v]) => `${v} ${k}`).join(', ') : '') };
    },
    draw(ctx, d) {
      const { hx, hy, zoneX } = d.L; ctx.fillStyle = 'rgba(255,224,102,.16)'; ctx.fillRect(zoneX, -hy, hx - zoneX, 2 * hy);
      DR.quatreDeux.draw(ctx, d);
      ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 2; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.moveTo(zoneX, -hy); ctx.lineTo(zoneX, hy); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '600 12px Rubik, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Zone à atteindre', (zoneX + hx) / 2, -hy + 18);
    },
    hud(d) { const s = DR.quatreDeuxOriente.score(d), last = d.results[d.results.length - 1]; return { clock: `Ballon ${Math.min(d.rep + 1, s.n)} / ${s.n} · ${s.okN} dans la zone`, pen: `${(d.repT / 60).toFixed(1)} / ${KZ.T} s` + (last ? ` · dernier : ${last.out}` + (last.ok ? ` en ${last.t.toFixed(1).replace('.', ',')} s` : '') : '') }; },
    endText: (d) => DR.quatreDeuxOriente.score(d).res
  };
  function resetKZ(d) {
    // les quatre joueuses à gauche (la porteuse au fond, un soutien de chaque côté, une plus haut), les deux défenseurs entre elles et la zone
    const { hx, hy } = d.L, P = d.m.players, rng = d.rrng || (d.rrng = Dr.mulberry(d.seed + 17)), j = (a = 40) => (rng() - 0.5) * a, y0 = (rng() - 0.5) * 200, cy = (v) => Math.max(-hy + 45, Math.min(hy - 45, v));
    place(P[0], -hx + 70 + j(), cy(y0 + j())); place(P[1], -hx + 120 + j(), cy(y0 - 190 + j())); place(P[2], -hx + 120 + j(), cy(y0 + 190 + j())); place(P[3], -hx + 330 + j(), cy(-y0 * 0.6 + j()));
    place(P[4], -hx + 290 + j(), cy(y0 + 50 + j())); place(P[5], -hx + 450 + j(), cy(-y0 * 0.3 - 60 + j()));
    place(d.m.ball, P[0].x + 26, P[0].y); d.defWait = 30; d.passFrom = null; d.passTo = null; d.spots = {}; d.ctx = {}; d.repT = 0; d.repP = d.passes;
    for (const br of d.brs) { br.action = null; br.hold = 0; br.planId = null; br.cs = null; }
  }

  function resetRondo(d) {
    // remise en jeu variée : triangle tourné au hasard, ballon au pied d'un joueur au hasard, défenseur au centre
    const h = d.L.half, P = d.m.players, rng = d.rrng || (d.rrng = Dr.mulberry(d.seed + 17)), rot = Math.floor(rng() * 4), j = () => (rng() - 0.5) * 30;
    const spots = [[-h + 40, -h + 40], [h - 40, -h + 40], [j(), h - 40]].map(([x, y]) => { for (let k = 0; k < rot; k++) [x, y] = [-y, x]; return [x, y]; });
    for (let i = 0; i < 3; i++) place(P[i], spots[i][0] + j() * 0.5, spots[i][1] + j() * 0.5);
    place(P[3], j(), j());
    const c = P[Math.floor(rng() * 3)], dir = norm(-c.x, -c.y);
    place(d.m.ball, c.x + dir.x * 26, c.y + dir.y * 26); d.defWait = 30; d.passFrom = null; d.passTo = null; d.spots = {};
    for (const br of d.brs) { br.action = null; br.hold = 0; }
  }

  /* ======================= 4. Une-deux contre le mur ======================= */
  DR.murUnDeux = {
    label: 'Une-deux contre le mur', timeout: 45,
    desc: 'Le mur (bord du terrain) et une barrière de plots. Le joueur avance à l’extérieur de la barrière : le ballon doit passer entre les plots, rebondir sur le mur et revenir devant lui, jusqu’au bout.',
    build(rng) {
      const yb = -F.H + 70 + rng() * 15, step = 115 + rng() * 15, cones = [];
      for (let x = -470; x <= 470; x += step) cones.push({ x, y: yb });
      return { cones, steps: [], yb, startX: -F.W + 80, finishX: F.W - 90, start: { x: -F.W + 80, y: yb + 70 }, info: `barrière à ${Math.round(yb + F.H)} px du mur, plots tous les ${Math.round(step)} px` };
    },
    teams: (prof) => [[prof]],
    setup(d) {
      const p = d.m.players[0], L = d.L; place(p, L.startX, L.yb + 75); place(d.m.ball, L.startX + 24, L.yb + 72);
      Object.assign(d, { brs: [brain(p, 5.5)], phase: 'carry', rebounds: 0, cross: 0, noWall: 0, lastWallX: L.startX, crossing: false, Q: null, phaseT: 0 });
    },
    think(d) {
      const m = d.m, b = m.ball, p = m.players[0], br = d.brs[0], L = d.L, inp = [];
      const lane = L.yb + 55, gap = hyp(p.x - b.x, p.y - b.y) - R;
      if (d.phase === 'carry' && gap < 12 && hyp(b.vx - p.vx, b.vy - p.vy) < 1.5 && b.y > L.yb + 15) {
        // choisir le prochain point de réception devant, et le point du mur qui y renvoie le ballon (rebond calculé)
        let pick = null;
        for (const ahead of [200, 170, 230, 140, 260]) {
          const Q = { x: Math.min(L.finishX + 60, b.x + ahead), y: lane }, bk = PF.gestes.bankPoint({ x: b.x, y: b.y }, Q, -1);
          if (!bk) continue;
          const clear = (A0, B0) => L.cones.every((c) => { const dx = B0.x - A0.x, dy = B0.y - A0.y, L2 = dx * dx + dy * dy, t = Math.max(0, Math.min(1, ((c.x - A0.x) * dx + (c.y - A0.y) * dy) / L2)); return hyp(A0.x + dx * t - c.x, A0.y + dy * t - c.y) > 7 + F.BR + 3; });
          if (clear(b, bk.W) && clear(bk.W, Q)) { pick = { Q, W: bk.W, path: bk.path }; break; }
        }
        if (pick) { d.Q = pick.Q; br.action = { type: 'pass', aim: pick.W, kd: pick.path, tw: 18, vEnd: 1.5, noInstinct: true, err: err(p), label: 'Une-deux avec le mur' }; d.phase = 'pass'; d.phaseT = 0; }
        else br.action = { type: 'carry', T: { x: b.x + 60, y: lane }, path: [{ x: b.x, y: b.y }, { x: b.x + 60, y: lane }], label: 'Cherche un angle' };
      }
      if (d.phase === 'carry' && (!br.action || br.action.type !== 'pass')) br.action = { type: 'carry', T: { x: b.x + 60, y: lane }, path: [{ x: b.x, y: b.y }, { x: b.x + 60, y: lane }], label: 'Reprend le ballon' };
      if (d.phase === 'flight') {
        const back = b.vy > 0 && b.y > L.yb;
        br.action = back ? { type: 'receive', planDir: { x: 1, y: 0 }, planLabel: 'l’avant', label: 'Contrôle orienté' } : { type: 'support', spot: d.Q, label: 'Suit derrière la barrière' };
      }
      if (b.x > L.finishX) br.action = { type: 'carry', T: { x: L.finishX + 60, y: lane }, path: [{ x: b.x, y: b.y }, { x: L.finishX + 60, y: lane }], label: 'Arrivée' };
      inp[p.id] = play(d, br); return inp;
    },
    rules(d, pb) {
      const m = d.m, b = m.ball, p = m.players[0], L = d.L; d.phaseT++;
      if (d.phase === 'pass' && kicked(m, p)) { d.phase = 'flight'; d.phaseT = 0; d.reb = false; }
      if (d.phase === 'pass' && d.phaseT > 180) { d.phase = 'carry'; d.brs[0].action = null; }
      if (d.phase === 'flight' && !d.reb && b.vy > 0 && b.y < -F.H + F.BR + 4) { d.reb = true; d.rebounds++; d.lastWallX = p.x; }   // un rebond compté par passe
      if (d.phase === 'flight' && d.phaseT > 4 && (touchedNow(m, p) || d.phaseT > 300)) { d.phase = 'carry'; d.phaseT = 0; d.brs[0].action = null; }
      // le joueur ne doit pas franchir la barrière
      const over = p.y < L.yb + 4;
      if (over && !d.crossing) { d.cross++; d.crossing = true; } else if (!over) d.crossing = false;
      // trop de conduite sans utiliser le mur
      if (p.x - d.lastWallX > 320) { d.noWall++; d.lastWallX = p.x; }
      if (b.x > L.finishX && p.x > L.finishX - 80) { d.done = true; d.ok = d.cross === 0 && d.noWall === 0; }
    },
    score(d) { const time = d.t / 60, prog = Math.max(0, Math.min(1, (d.m.players[0].x - d.L.startX) / (d.L.finishX - d.L.startX)));
      return { time, whip: 0, lost: 0, touch: d.st.touch, miss: d.cross + d.noWall, stops: 0, ok: d.done && d.ok, prog, rebounds: d.rebounds,
        total: time + 2 * d.st.touch + 3 * d.cross + 3 * d.noWall + (d.done ? 0 : 20 * (1 - prog)), res: `${d.rebounds} une-deux · barrière franchie ${d.cross} · trop sans mur ${d.noWall} · plots ${d.st.touch}` }; },
    draw(ctx, d) {
      ctx.fillStyle = 'rgba(180,190,200,.35)'; ctx.fillRect(-F.W, -F.H - 10, 2 * F.W, 10);
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.setLineDash([4, 6]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-F.W, d.L.yb); ctx.lineTo(F.W, d.L.yb); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = '#fff'; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.moveTo(d.L.finishX, -F.H); ctx.lineTo(d.L.finishX, d.L.yb + 140); ctx.stroke(); ctx.setLineDash([]);
      if (d.Q && !d.done) { ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(d.Q.x, d.Q.y, 10, 0, 7); ctx.stroke(); }
    },
    hud: (d) => ({ clock: `${(d.t / 60).toFixed(1)} s · ${d.rebounds} une-deux`, pen: `Barrière franchie ${d.cross} · conduite sans mur ${d.noWall} · plots touchés ${d.st.touch}` }),
    endText: (d) => (d.done ? `${(d.t / 60).toFixed(1)} s, ${d.rebounds} une-deux` : 'Temps dépassé')
  };


  /* ======================= 5. Quatre plots (et huit plots) : toucher un joueur-cible ======================= */
  // Des « joueurs » immobiles (disques de la taille d'un joueur) autour du joueur testé. Un passeur lui envoie le ballon,
  // un plot s'allume : contrôle orienté, puis passe qui doit TOUCHER ce plot. Le niveau 100 doit être parfait.
  function buildPlots(rng, n, dMin, dMax) {
    const targets = [], a0 = rng() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const ang = a0 + i * 2 * Math.PI / n + (n > 4 ? (rng() - 0.5) * 0.35 : 0), dist = dMin + rng() * (dMax - dMin);
      targets.push({ x: Math.cos(ang) * dist, y: Math.sin(ang) * dist * 0.9, name: String(i + 1) });
    }
    const reps = [];
    for (let i = 0; i < 8; i++) {
      const lit = Math.floor(rng() * n), ta = Math.atan2(targets[lit].y, targets[lit].x);
      let ang, ok = false;
      // le passeur n'est jamais dans l'axe du plot allumé ni juste derrière un autre plot
      for (let k = 0; k < 200 && !ok; k++) {
        ang = rng() * Math.PI * 2;
        const dA = Math.abs(Math.atan2(Math.sin(ang - ta), Math.cos(ang - ta)));
        ok = dA > 0.6 && targets.every((t) => Math.abs(Math.atan2(Math.sin(ang - Math.atan2(t.y, t.x)), Math.cos(ang - Math.atan2(t.y, t.x)))) > 0.25);
      }
      reps.push({ lit, ang, dist: dMax + 60, aimOff: (rng() - 0.5) * 30 });
    }
    return { cones: [], steps: [], targets, preps: reps, dMax, start: { x: 0, y: 0 }, info: `${n} plots entre ${dMin} et ${dMax} px, 8 ballons` };
  }
  const plotsDrill = (n, dMin, dMax, label) => ({
    label, timeout: 75, plots: true,
    desc: `${n} joueurs immobiles autour du joueur. Le passeur lui envoie le ballon, un plot s’allume : contrôle orienté, puis passe qui doit toucher ce joueur-là. 8 ballons. Un niveau 100 doit être parfait.`,
    build: (rng) => buildPlots(rng, n, dMin, dMax),
    teams: (prof) => [[prof]],
    setup(d) {
      const p = d.m.players[0], L = d.L; place(p, 0, 0); place(d.m.ball, 0, -L.dMax - 300);
      d.m.posts = d.m.posts.concat(L.targets.map((t) => ({ x: t.x, y: t.y, r: F.PR, inv: 0, vx: 0, vy: 0, damp: 1, target: true })));
      Object.assign(d, { brs: [brain(p, 6.6)], rep: 0, phase: 'wait', phaseT: 0, results: [], feeder: null });
    },
    think(d) {
      const m = d.m, p = m.players[0], br = d.brs[0], L = d.L, inp = [];
      const T = d.rep < L.preps.length ? L.targets[L.preps[d.rep].lit] : null;
      if (d.phase === 'incoming') {
        // contrôle orienté vers le plot allumé, dans la limite de ce qu'une touche permet
        const b = m.ball, inc = norm(-b.vx, -b.vy); let dir = norm(T.x - p.x, T.y - p.y);
        const maxDev = PF.aiParams.ctrlMaxDev, ai = Math.atan2(inc.y, inc.x);
        let dev = Math.atan2(dir.y, dir.x) - ai; dev = Math.atan2(Math.sin(dev), Math.cos(dev));
        if (Math.abs(dev) > maxDev) { dev = Math.sign(dev) * maxDev; dir = { x: Math.cos(ai + dev), y: Math.sin(ai + dev) }; }
        br.action = { type: 'receive', planDir: dir, planLabel: 'plot ' + T.name, label: 'Contrôle orienté → plot ' + T.name };
      } else if (d.phase === 'onball') {
        if (!br.action || br.action.type !== 'pass') br.action = { type: 'pass', aim: { x: T.x, y: T.y }, tw: F.PR + F.BR * 0.5, noInstinct: true, err: err(p), label: 'Passe → plot ' + T.name };
      } else br.action = { type: 'support', spot: d.phase === 'wait' ? { x: 0, y: 0 } : { x: p.x, y: p.y }, label: d.phase === 'wait' ? 'Se replace au centre' : 'Regarde sa passe' };
      inp[p.id] = play(d, br); return inp;
    },
    rules(d, pb) {
      const m = d.m, b = m.ball, p = m.players[0], L = d.L; d.phaseT++;
      if (d.rep >= L.preps.length) return;
      const R = L.preps[d.rep], T = L.targets[R.lit];
      const endRep = (ok, why, acc) => {
        d.results.push({ ok, why, play: d.playT != null ? (d.kickT ?? d.t) - d.playT : null, acc });
        d.rep++; d.phase = 'wait'; d.phaseT = 0; d.playT = null; d.kickT = null; d.brs[0].action = null;
        if (d.rep >= L.preps.length) { d.done = true; d.ok = d.results.every((r) => r.ok); }
      };
      if (d.phase === 'wait') {
        if (d.phaseT > 50 && ((hyp(p.x, p.y) < 25 && hyp(p.vx, p.vy) < 0.8) || d.phaseT > 420)) {   // joueur revenu au centre
          const F0 = { x: Math.cos(R.ang) * R.dist, y: Math.sin(R.ang) * R.dist }, to = norm(p.x - F0.x - Math.sin(R.ang) * R.aimOff, p.y - F0.y + Math.cos(R.ang) * R.aimOff);
          const v0 = 1.8 + 0.01 * hyp(p.x - F0.x, p.y - F0.y);
          b.x = F0.x; b.y = F0.y; b.vx = to.x * v0; b.vy = to.y * v0; d.feeder = F0; d.phase = 'incoming'; d.phaseT = 0; d.trail = [];
        } else place(b, 0, -L.dMax - 300);   // ballon hors champ entre deux répétitions
      } else if (d.phase === 'incoming') {
        if (touchedNow(m, p)) { d.phase = 'onball'; d.phaseT = 0; d.playT = d.t; }
        else if (d.phaseT > 240) endRep(false, 'Ballon jamais contrôlé');
      } else if (d.phase === 'onball') {
        if (kicked(m, p)) { d.phase = 'flight'; d.phaseT = 0; d.kickT = d.t; d.from = { x: b.x, y: b.y }; d.closest = 1e9; }
        else if (hyp(b.x, b.y) > L.dMax - 10 || L.targets.some((t) => hyp(b.x - t.x, b.y - t.y) < F.PR + F.BR + 1.5)) endRep(false, 'Contrôle raté (ballon parti)');
        else if (d.phaseT > 300) endRep(false, 'Passe jamais jouée');
      } else if (d.phase === 'flight') {
        d.closest = Math.min(d.closest, hyp(b.x - T.x, b.y - T.y));
        for (const t of L.targets) if (hyp(b.x - t.x, b.y - t.y) < F.PR + F.BR + 1.5) {
          // précision : écart entre la trajectoire et le centre du plot au moment du contact
          const dir = norm(b.x - d.from.x, b.y - d.from.y), off = Math.abs(-(t.x - d.from.x) * dir.y + (t.y - d.from.y) * dir.x);
          return endRep(t === T, t === T ? null : 'Mauvais plot', off);
        }
        if (hyp(b.x, b.y) > L.dMax + 60) endRep(false, 'Passe à côté');
        else if (hyp(b.vx, b.vy) < 0.15 && d.phaseT > 20) endRep(false, 'Passe trop courte');
      }
    },
    score(d) {
      const rs = d.results, n = d.L.preps.length, hits = rs.filter((r) => r.ok), plays = rs.filter((r) => r.play != null).map((r) => r.play / 60);
      const avgPlay = plays.length ? plays.reduce((a, b) => a + b, 0) / plays.length : 0, acc = hits.length ? hits.reduce((a, r) => a + r.acc, 0) / hits.length : 0;
      const why = {}; for (const r of rs) if (!r.ok) why[r.why] = (why[r.why] || 0) + 1;
      // Score : 3 points par passe ratée + temps contrôle→passe + imprécision (centre du plot) — un niveau parfait tend vers ~2
      return { time: d.t / 60, hits: hits.length, reps: n, avgPlay, acc, why, whip: 0, lost: 0, touch: 0, miss: n - hits.length, stops: 0,
        ok: d.done && hits.length === n, prog: rs.length / n, total: 3 * (n - hits.length) + 4 * avgPlay + acc / 8,
        res: `${hits.length}/${n} plots touchés · contrôle→passe ${avgPlay.toFixed(2)} s · écart ${acc.toFixed(0)} px` };
    },
    draw(ctx, d, h) {
      const lit = d.rep < d.L.preps.length && d.phase !== 'wait' ? d.L.preps[d.rep].lit : -1;
      d.L.targets.forEach((t, i) => {
        if (i === lit) { ctx.fillStyle = 'rgba(255,224,102,.3)'; h.circle(t.x, t.y, F.PR + 12); ctx.fill(); }
        ctx.fillStyle = i === lit ? '#ffe066' : '#cfd6dd'; h.circle(t.x, t.y, F.PR); ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = '#2a2f35'; ctx.stroke();
        ctx.fillStyle = '#2a2f35'; ctx.font = '700 12px Rubik, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t.name, t.x, t.y + 1); ctx.textBaseline = 'alphabetic';
      });
      if (d.feeder && d.phase !== 'wait') { ctx.fillStyle = '#9dbaf2'; h.circle(d.feeder.x, d.feeder.y, 9); ctx.fill(); ctx.fillStyle = '#d8e4ff'; ctx.font = '600 11px Rubik, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Passeur', d.feeder.x, d.feeder.y - 14); }
    },
    hud: (d) => { const s = d.L && DR[d.key].score(d), last = d.results[d.results.length - 1];
      return { clock: `Ballon ${Math.min(d.rep + 1, 8)} / 8 · ${s.hits} touché${s.hits > 1 ? 's' : ''}`, pen: `Contrôle → passe ${s.avgPlay.toFixed(2)} s · écart au centre ${s.acc.toFixed(0)} px` + (last ? ` · dernier ballon : ${last.ok ? 'touché' : last.why}` : '') }; },
    endText: (d) => `${DR[d.key].score(d).hits} / 8 plots touchés`
  });
  DR.quatrePlots = plotsDrill(4, 170, 210, 'Quatre plots');
  DR.huitPlots = plotsDrill(8, 140, 300, 'Huit plots');


  /* ======================= 6. Passer-suivre ======================= */
  // 4 zones aux coins d'un carré. Le porteur passe au joueur de la zone suivante, puis SUIT sa passe : il court
  // occuper cette zone (en attendant à l'entrée que l'occupant l'ait quittée). Le receveur contrôle dans sa zone,
  // passe au suivant et suit à son tour. 16 passes. Une passe doit arriver et être contrôlée dans la zone visée.
  const ZR = 30;
  // occupant d'une zone : celui qui y est installé (pas celui qui arrive), le plus proche du centre
  function occupant(P, Z, z, not) {
    const c = P.filter((q) => q !== not && q.zone === z), st = c.filter((q) => !q.following);
    return (st.length ? st : c).sort((a, b) => hyp(a.x - Z[z].x, a.y - Z[z].y) - hyp(b.x - Z[z].x, b.y - Z[z].y))[0];
  }
  DR.passeSuit = {
    label: 'Passer-suivre', timeout: 90,
    desc: '4 zones aux coins d’un carré, 5 joueurs (deux dans la zone de départ). Passe au joueur suivant, puis on suit sa passe pour prendre sa zone. Le receveur contrôle dans sa zone, passe au suivant et suit à son tour. 16 passes.',
    build(rng) {
      const h = 140 + rng() * 50, rot = (rng() - 0.5) * 0.5, dir = rng() < 0.5 ? 1 : -1;
      const base = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      const zones = base.map(([x, y]) => ({ x: (x * Math.cos(rot) - y * Math.sin(rot)) * h + (rng() - 0.5) * 30, y: (x * Math.sin(rot) + y * Math.cos(rot)) * h * 0.85 + (rng() - 0.5) * 30 }));
      if (dir < 0) zones.reverse();
      return { cones: [], steps: [], zones, nPass: 16, start: zones[0], info: `carré de ${Math.round(2 * h)} px, sens ${dir > 0 ? 'horaire' : 'anti-horaire'}, 16 passes` };
    },
    teams: (prof) => [[prof, copyProf('Partenaire 1', prof), copyProf('Partenaire 2', prof), copyProf('Partenaire 3', prof), copyProf('Partenaire 4', prof)]],
    setup(d) {
      const P = d.m.players, Z = d.L.zones;
      // 5 joueurs pour 4 zones : la zone de départ en a deux (le second attend son tour), sinon une zone se vide en suivant
      P.forEach((q, i) => { const z = i % 4, o = i === 4 ? norm(Z[0].x - Z[3].x, Z[0].y - Z[3].y) : { x: 0, y: 0 }; place(q, Z[z].x - o.x * 60, Z[z].y - o.y * 60); q.zone = z; q.following = false; });
      const t = norm(Z[1].x - Z[0].x, Z[1].y - Z[0].y); place(d.m.ball, Z[0].x + t.x * 24, Z[0].y + t.y * 24);
      Object.assign(d, { brs: P.map((q, i) => brain(q, 2.1 + i)), holder: 0, phase: 'onball', phaseT: 0, passes: 0, good: 0, fails: 0, outZone: 0, why: {}, flagOut: false });
    },
    think(d) {
      const m = d.m, b = m.ball, P = m.players, Z = d.L.zones, inp = [];
      const hd = P[d.holder], tz = (hd.zone + 1) % 4, recv = d.phase === 'flight' ? d.recv : null;
      for (const q of P) {
        const br = d.brs[q.id], Zq = Z[q.zone];
        if (q === hd && (d.phase === 'onball' || d.phase === 'recover')) {
          if (hyp(b.x - Zq.x, b.y - Zq.y) > ZR + 15) {           // ballon hors de sa zone : on le ramène d'abord
            if (!d.flagOut && d.phase === 'onball') { d.flagOut = true; d.outZone++; }
            br.action = { type: 'carry', T: { x: Zq.x, y: Zq.y }, path: [{ x: b.x, y: b.y }, { x: Zq.x, y: Zq.y }], label: d.phase === 'recover' ? 'Récupère et revient dans sa zone' : 'Revient dans sa zone' };
          } else {
            const T = Z[tz];
            if (!br.action || br.action.type !== 'pass') br.action = { type: 'pass', aim: { x: T.x, y: T.y }, tw: ZR * 0.7, noInstinct: true, err: err(q), label: 'Passe → zone ' + (tz + 1) };
          }
        } else if (q === recv && d.phase === 'flight' && hyp(b.x - Z[d.recvZone].x, b.y - Z[d.recvZone].y) > W().zoneWait) {
          // le receveur attend le ballon dans sa zone (légèrement tourné vers lui) au lieu d'aller le chercher
          const Zr = Z[d.recvZone], a = norm(b.x - Zr.x, b.y - Zr.y);
          br.action = { type: 'support', spot: { x: Zr.x + a.x * 8, y: Zr.y + a.y * 8 }, label: 'Attend le ballon' };
        } else if (q === recv && d.phase === 'flight') {
          const tz = d.recvZone, nz = Z[(tz + 1) % 4];
          br.action = { type: 'receive', planDir: norm(nz.x - Z[tz].x, nz.y - Z[tz].y), planLabel: 'zone ' + ((tz + 1) % 4 + 1), label: 'Contrôle orienté vers la zone ' + ((tz + 1) % 4 + 1) };
        } else {
          // suiveur : attend à l'entrée de sa nouvelle zone tant que l'occupant ne l'a pas quittée
          const occ = occupant(P, Z, q.zone, null), other = occ !== q ? occ : null;
          let spot = { x: Zq.x, y: Zq.y };
          if (other) { const a = norm(q.x - Zq.x, q.y - Zq.y); spot = { x: Zq.x + a.x * 60, y: Zq.y + a.y * 60 }; }
          br.action = { type: 'support', spot, label: other ? 'Attend son tour' : q.following ? 'Suit sa passe' : 'Dans sa zone' };
        }
        inp[q.id] = play(d, br);
      }
      return inp;
    },
    rules(d) {
      const m = d.m, b = m.ball, P = m.players, Z = d.L.zones; d.phaseT++;
      const hd = P[d.holder], tz = (hd.zone + 1) % 4;
      for (const q of P) if (q.following && hyp(q.x - Z[q.zone].x, q.y - Z[q.zone].y) < ZR) q.following = false;
      const fail = (why) => { d.fails++; d.why[why] = (d.why[why] || 0) + 1; };
      if (d.phase === 'onball' || d.phase === 'recover') {
        if (kicked(m, hd)) {
          d.passes++; d.phase = 'flight'; d.phaseT = 0; d.passer = hd; d.recvZone = tz; d.flagOut = false;
          d.recv = occupant(P, Z, tz, hd);
          hd.zone = tz; hd.following = true;                     // il suit sa passe
        } else if (d.phaseT > 400) { fail('Passe jamais jouée'); d.passes++; d.phaseT = 0; }
      } else if (d.phase === 'flight') {
        const ZT = Z[d.recvZone], recv = d.recv;
        const t = m.lastTouch;
        if (t && t.lastTouchTick === m.tick && t !== d.passer && d.phaseT > 2) {
          if (t === recv && hyp(b.x - ZT.x, b.y - ZT.y) <= ZR + 14) { d.good++; }
          else fail(t === recv ? 'Contrôle hors zone' : 'Passe interceptée par un partenaire');
          d.holder = recv.id; d.phase = hyp(b.x - ZT.x, b.y - ZT.y) <= ZR + 14 ? 'onball' : 'recover'; d.phaseT = 0; d.brs[recv.id].action = null;
        } else if ((hyp(b.vx, b.vy) < 0.1 && d.phaseT > 20) || d.phaseT > 300) {
          fail(hyp(b.x - ZT.x, b.y - ZT.y) < 90 ? 'Passe trop courte' : 'Passe ratée');
          d.holder = recv.id; d.phase = 'recover'; d.phaseT = 0; d.brs[recv.id].action = null;
        }
      }
      if (d.passes >= d.L.nPass && d.phase !== 'flight') { d.done = true; d.ok = d.fails === 0; }
    },
    score(d) {
      const time = d.t / 60, n = d.L.nPass, left = Math.max(0, n - d.passes);
      return { time, whip: 0, lost: 0, touch: 0, miss: d.fails + left, stops: 0, ok: d.done && d.fails === 0, prog: Math.min(1, d.passes / n), good: d.good, fails: d.fails, why: d.why, outZone: d.outZone,
        total: time + 8 * (d.fails + left) + 2 * d.outZone, res: `${d.good}/${n} passes réussies · ${(time / Math.max(1, d.passes)).toFixed(2)} s par passe · sorties de zone ${d.outZone}` };
    },
    draw(ctx, d, h) {
      const tz = d.phase === 'flight' ? d.recvZone : (d.m.players[d.holder].zone + 1) % 4;
      d.L.zones.forEach((z, i) => {
        ctx.fillStyle = i === tz && !d.done ? 'rgba(255,224,102,.22)' : 'rgba(255,255,255,.07)'; h.circle(z.x, z.y, ZR); ctx.fill();
        ctx.strokeStyle = i === tz && !d.done ? '#ffe066' : 'rgba(255,255,255,.55)'; ctx.lineWidth = 2; ctx.setLineDash([5, 5]); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.font = '700 12px Rubik, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Zone ' + (i + 1), z.x, z.y + ZR + 16);
      });
    },
    hud: (d) => ({ clock: `${(d.t / 60).toFixed(1)} s · passe ${Math.min(d.passes + 1, d.L.nPass)} / ${d.L.nPass}`, pen: `Réussies ${d.good} · ratées ${d.fails}` + (Object.keys(d.why).length ? ' (' + Object.entries(d.why).map(([k, v]) => `${k} ${v}`).join(', ') + ')' : '') + ` · sorties de zone ${d.outZone}` }),
    endText: (d) => `${d.good} / ${d.L.nPass} passes réussies en ${(d.t / 60).toFixed(1)} s`
  };


  /* ======================= 7. Passe en profondeur ======================= */
  // Un passeur, un coureur qui fait son appel vers une porte placée loin devant. Le passeur met le ballon DANS LA COURSE :
  // il vise le point où le coureur sera quand le ballon y arrivera (ralentissement du ballon compris), avec une petite avance.
  // Le coureur contrôle sans casser sa course et conduit jusqu'à franchir la porte. 6 ballons.
  function throughPoint(b, r, dir, vmax, W0) {
    // cherche le temps t où le ballon (arrivée à vitesse throughVEnd) et le coureur (à vmax sur sa ligne) se rejoignent.
    // Le coureur a un VOLUME : avance minimale = corps + ballon, point décalé du côté du passeur, et on vérifie que le
    // ballon ne le touche pas en route (sinon il le prend dans le dos) — on donne alors plus d'avance.
    const perp = { x: -dir.y, y: dir.x }, side = Math.sign((b.x - r.x) * perp.x + (b.y - r.y) * perp.y) || 1, body = F.PR + F.BR;
    const lnB = -Math.log(F.BDAMP);
    for (let extra = 0; extra <= 120; extra += 10) {
      for (let t = 10; t <= 220; t += 2) {
        const lead = body + W0.throughLead + extra, along = vmax * t + lead;
        const P = { x: r.x + dir.x * along + perp.x * side * W0.throughSide, y: r.y + dir.y * along + perp.y * side * W0.throughSide };
        const D = hyp(P.x - b.x, P.y - b.y), v0 = W0.throughVEnd + 0.01 * D, tb = Math.log(v0 / W0.throughVEnd) / lnB;
        if (tb > t) continue;
        // trajet du ballon (ligne droite, ralentissement) contre trajet du coureur : le ballon le touche-t-il avant ?
        const u = norm(P.x - b.x, P.y - b.y); let hit = false;
        for (let k = 4; k < tb - 4; k += 4) {
          const s0 = (v0 - v0 * Math.pow(F.BDAMP, k)) / (1 - F.BDAMP), bx = b.x + u.x * s0, by = b.y + u.y * s0;
          const rx = r.x + dir.x * vmax * k, ry = r.y + dir.y * vmax * k;
          if (hyp(bx - rx, by - ry) < body + 2) { hit = true; break; }
        }
        if (!hit) return P;
        break;                                     // touché en route : on reprend avec plus d'avance
      }
    }
    return null;
  }
  DR.profondeur = {
    label: 'Passe en profondeur', timeout: 90,
    desc: 'Un partenaire fait un appel vers une porte placée loin devant. Mettre le ballon dans sa course : il contrôle sans s’arrêter et conduit jusqu’à franchir la porte. 6 ballons, appels droits ou en diagonale, à gauche et à droite.',
    build(rng) {
      const reps = [];
      for (let i = 0; i < 6; i++) {
        const side = i % 2 ? 1 : -1, px = -F.W + 140, py = (rng() - 0.5) * 120;
        const rx = px + 50 + rng() * 70, ry = Math.max(-F.H + 50, Math.min(F.H - 50, py + side * (110 + rng() * 90)));
        const gx = px + 430 + rng() * 220, gy = Math.max(-F.H + 60, Math.min(F.H - 60, ry + (rng() - 0.5) * 2 * (60 + rng() * 120)));
        reps.push({ P: { x: px, y: py }, R: { x: rx, y: ry }, G: { x: gx, y: gy } });
      }
      return { cones: [], steps: [], preps: reps, start: reps[0].P, info: '6 appels, porte à 430–650 px du passeur' };
    },
    teams: (prof) => [[prof, copyProf('Coureur', prof)]],
    setup(d) { Object.assign(d, { brs: d.m.players.map((q, i) => brain(q, 3.3 + i)), rep: -1, results: [] }); nextThrough(d); },
    think(d) {
      const m = d.m, b = m.ball, [A, B] = m.players, R = d.L.preps[d.rep], inp = [], W0 = W();
      if (!R) { for (const br of d.brs) { br.action = { type: 'support', spot: { x: br.p.x, y: br.p.y } }; inp[br.p.id] = play(d, br); } return inp; }
      const G = R.G, run = norm(G.x - R.R.x, G.y - R.R.y), beyond = { x: G.x + run.x * 160, y: G.y + run.y * 160 };
      const ba = d.brs[0], bb = d.brs[1];
      if (d.phase === 'wait') { ba.action = { type: 'support', spot: { x: R.P.x - 26, y: R.P.y }, label: 'Prêt' }; bb.action = { type: 'support', spot: R.R, label: 'Prêt' }; }
      else if (d.phase === 'run') {
        bb.action = { type: 'support', spot: beyond, label: 'Appel en profondeur' };
        if (hyp(B.x - R.R.x, B.y - R.R.y) >= W0.throughRelease) {
          // force minimale qui fait arriver le ballon dans la course au moins throughMargin px avant la porte
          const vmax = B.acc / (1 - F.PDAMP), gd = (G.x - B.x) * run.x + (G.y - B.y) * run.y;
          let P = null, vE = W0.throughVEnd;
          for (; vE <= 4.5; vE += 0.25) {
            const Q = throughPoint(b, B, run, vmax, { ...W0, throughVEnd: vE });
            if (!Q) continue;
            P = Q; if ((Q.x - B.x) * run.x + (Q.y - B.y) * run.y <= gd - W0.throughMargin) break;
          }
          if (P) {
            if (!ba.action || ba.action.type !== 'pass') ba.action = { type: 'pass', aim: P, tw: 30, vEnd: vE, noInstinct: true, err: err(A), label: 'Passe dans la course' };
            else { ba.action.aim = P; ba.action.vEnd = vE; }
          } else ba.action = { type: 'support', spot: { x: A.x, y: A.y }, label: 'Attend le bon moment' };
        } else ba.action = { type: 'support', spot: { x: A.x, y: A.y }, label: 'Regarde l’appel' };
      } else if (d.phase === 'flight') {
        ba.action = { type: 'support', spot: { x: R.P.x, y: R.P.y }, label: 'Regarde' };
        bb.action = { type: 'receive', runDir: run, planDir: norm(G.x - b.x, G.y - b.y), planLabel: 'la porte', label: 'Contrôle dans la course' };
      } else if (d.phase === 'carry') {
        ba.action = { type: 'support', spot: { x: R.P.x, y: R.P.y }, label: 'Regarde' };
        const T = hyp(b.x - G.x, b.y - G.y) > 30 && b.x < G.x ? G : beyond;
        bb.action = { type: 'carry', T, path: [{ x: b.x, y: b.y }, { x: G.x, y: G.y }, beyond], label: 'Conduit vers la porte' };
      }
      for (const br of d.brs) inp[br.p.id] = play(d, br);
      return inp;
    },
    rules(d, pb) {
      const m = d.m, b = m.ball, [A, B] = m.players, R = d.L.preps[d.rep]; if (!R) return; d.phaseT++;
      const G = R.G, end = (ok, why) => {
        d.results.push({ ok, why, t: d.runT0 != null ? (d.t - d.runT0) / 60 : null, sp: d.recvSpeed ?? null, dev: d.maxDev });
        nextThrough(d);
      };
      // écart du coureur à sa ligne d'appel, tant qu'il n'a pas le ballon (il ne doit pas quitter sa ligne pour aller le chercher)
      if (d.phase === 'run' || d.phase === 'flight') { const rd = norm(G.x - R.R.x, G.y - R.R.y), dev = Math.abs(-(B.x - R.R.x) * rd.y + (B.y - R.R.y) * rd.x); if (dev > d.maxDev) d.maxDev = dev; }
      if (d.phase === 'wait' && d.phaseT > 30) { d.phase = 'run'; d.phaseT = 0; d.runT0 = d.t; d.maxDev = 0; }
      else if (d.phase === 'run') {
        if (kicked(m, A)) { d.phase = 'flight'; d.phaseT = 0; d.kickT = d.t; }
        else if (d.phaseT > 300) end(false, 'Passe jamais jouée');
      } else if (d.phase === 'flight') {
        if (touchedNow(m, B) && d.phaseT > 2) { d.phase = 'carry'; d.phaseT = 0; const vm = B.acc / (1 - F.PDAMP); const rd = norm(G.x - R.R.x, G.y - R.R.y); d.recvSpeed = Math.max(0, B.vx * rd.x + B.vy * rd.y) / vm; }   // vitesse DANS le sens de la course
        else if (Math.abs(b.x) > F.W - F.BR - 1 || Math.abs(b.y) > F.H - F.BR - 1) end(false, 'Ballon sorti');
        else if (b.x > G.x + 40) end(false, 'Passe trop longue');
        else if (hyp(b.vx, b.vy) < 0.08 && d.phaseT > 20 && hyp(B.x - b.x, B.y - b.y) > 60) end(false, 'Passe trop courte');
        else if (d.phaseT > 360) end(false, 'Ballon jamais contrôlé');
      } else if (d.phase === 'carry') {
        if (pb.x < G.x && b.x >= G.x) { end(Math.abs(b.y - G.y) <= 40 - F.BR * 0.5, Math.abs(b.y - G.y) <= 40 - F.BR * 0.5 ? null : 'À côté de la porte'); }
        else if (d.phaseT > 360) end(false, 'Porte jamais franchie');
        else if (Math.abs(b.x) > F.W - F.BR - 1 || Math.abs(b.y) > F.H - F.BR - 1) end(false, 'Ballon sorti');
      }
    },
    score(d) {
      const rs = d.results, n = d.L.preps.length, ok = rs.filter((r) => r.ok), ts = ok.map((r) => r.t), sp = rs.filter((r) => r.sp != null).map((r) => r.sp), dv = rs.filter((r) => r.dev != null).map((r) => r.dev);
      const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0), avgT = avg(ts), avgSp = avg(sp), avgDev = avg(dv);
      const why = {}; for (const r of rs) if (!r.ok) why[r.why] = (why[r.why] || 0) + 1;
      return { time: d.t / 60, whip: 0, lost: 0, touch: 0, miss: n - ok.length, stops: 0, ok: d.done && ok.length === n, prog: rs.length / n, hits: ok.length, avgT, avgSp, why,
        avgDev, total: 6 * (n - ok.length) + avgT + 4 * (1 - avgSp) + avgDev / 10,      // 10 px d'écart à la ligne = 1 s
        res: `${ok.length}/${n} portes franchies · appel → porte ${avgT.toFixed(2)} s · vitesse gardée ${(avgSp * 100).toFixed(0)} % · écart à la ligne ${avgDev.toFixed(0)} px` };
    },
    draw(ctx, d, h) {
      const R = d.L.preps[d.rep]; if (!R) return;
      const G = R.G, run = norm(G.x - R.R.x, G.y - R.R.y);
      ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.setLineDash([6, 8]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(R.R.x, R.R.y); ctx.lineTo(G.x + run.x * 160, G.y + run.y * 160); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(G.x, G.y - 40); ctx.lineTo(G.x, G.y + 40); ctx.stroke();
      ctx.fillStyle = '#ff9f43'; for (const y of [G.y - 40, G.y + 40]) { h.circle(G.x, y, 6); ctx.fill(); }
    },
    hud: (d) => { const s = DR.profondeur.score(d), last = d.results[d.results.length - 1];
      return { clock: `Ballon ${Math.min(d.rep + 1, 6)} / 6 · ${s.hits} porte${s.hits > 1 ? 's' : ''} franchie${s.hits > 1 ? 's' : ''}`, pen: `Appel → porte ${s.avgT.toFixed(2)} s · vitesse gardée ${(s.avgSp * 100).toFixed(0)} % · écart à la ligne ${s.avgDev.toFixed(0)} px` + (last ? ` · dernier ballon : ${last.ok ? 'réussi' : last.why}` : '') }; },
    endText: (d) => DR.profondeur.score(d).res
  };
  function nextThrough(d) {
    d.rep++; d.phase = 'wait'; d.phaseT = 0; d.kickT = null; d.recvSpeed = null; d.runT0 = null; d.maxDev = 0; d.trail = [];
    const R = d.L.preps[d.rep];
    if (!R) { d.done = true; d.ok = d.results.every((r) => r.ok); return; }
    const [A, B] = d.m.players, G = R.G;
    place(A, R.P.x - 26, R.P.y); place(B, R.R.x, R.R.y);
    const t = norm(G.x - R.P.x, G.y - R.P.y); place(d.m.ball, R.P.x + t.x * 2, R.P.y + t.y * 2);
    for (const br of d.brs) br.action = null;
  }


  /* ======================= 8. Contrôle orienté (Possession) ======================= */
  // Un passeur envoie le ballon depuis un angle ; une porte de sortie s'allume dans une AUTRE direction (60° à 180°).
  // Le joueur prépare sa réception (placement + orientation du corps) pour que sa première touche emmène le ballon
  // vers la porte, puis il la franchit en conduite. 8 ballons.
  DR.controleOriente = {
    label: 'Contrôle orienté', timeout: 90,
    desc: 'Le ballon arrive d’un côté, une porte de sortie s’allume d’un autre (de 60° à 180°). Préparer sa réception pour que la première touche parte déjà vers la porte, puis la franchir. 8 ballons.',
    build(rng) {
      const reps = [];
      for (let i = 0; i < 8; i++) {
        // af : direction d'où vient le ballon ; ag : direction de la porte, écartée de 60° à 180° de af
        const af = rng() * Math.PI * 2, dev = (Math.PI / 3 + rng() * (2 * Math.PI / 3)) * (rng() < 0.5 ? 1 : -1);
        reps.push({ af, ag: af + dev, aimOff: (rng() - 0.5) * 24 });
      }
      return { cones: [], steps: [], creps: reps, GR: 160, FD: 320, start: { x: 0, y: 0 }, info: '8 ballons, sortie à 60–180° de l’arrivée' };
    },
    teams: (prof) => [[prof]],
    setup(d) { Object.assign(d, { brs: [brain(d.m.players[0], 8.8)], rep: -1, results: [] }); nextCtrl(d); },
    gate(d) { const r = d.L.creps[d.rep], c = { x: Math.cos(r.ag) * d.L.GR, y: Math.sin(r.ag) * d.L.GR * 0.9 }, t = { x: -Math.sin(r.ag), y: Math.cos(r.ag) };
      return { c, t, a: { x: c.x + t.x * 32, y: c.y + t.y * 32 }, b: { x: c.x - t.x * 32, y: c.y - t.y * 32 }, out: norm(c.x, c.y) }; },
    think(d) {
      const m = d.m, b = m.ball, p = m.players[0], br = d.brs[0], inp = [];
      if (d.rep >= d.L.creps.length) { br.action = { type: 'support', spot: { x: p.x, y: p.y } }; inp[p.id] = play(d, br); return inp; }
      const g = DR.controleOriente.gate(d), beyond = { x: g.c.x + g.out.x * 70, y: g.c.y + g.out.y * 70 };
      if (d.phase === 'wait') br.action = { type: 'support', spot: { x: 0, y: 0 }, label: 'Se replace' };
      else if (d.phase === 'incoming') br.action = { type: 'receive', orient: true, planDir: norm(g.c.x - p.x, g.c.y - p.y), planLabel: 'la porte', label: 'Prépare son contrôle vers la porte' };
      else br.action = { type: 'carry', T: beyond, path: [{ x: b.x, y: b.y }, g.c, beyond], label: 'Sort par la porte' };
      inp[p.id] = play(d, br); return inp;
    },
    rules(d, pb) {
      const m = d.m, b = m.ball, p = m.players[0], R = d.L.creps[d.rep]; if (!R) return; d.phaseT++;
      const g = DR.controleOriente.gate(d);
      const end = (ok, why) => { d.results.push({ ok, why, t: d.ctrlT != null ? (d.t - d.ctrlT) / 60 : null, err: d.touchErr }); nextCtrl(d); };
      if (d.phase === 'wait') {
        if (d.phaseT > 40) {
          const F0 = { x: Math.cos(R.af) * d.L.FD, y: Math.sin(R.af) * d.L.FD * 0.9 }, to = norm(p.x - F0.x - Math.sin(R.af) * R.aimOff, p.y - F0.y + Math.cos(R.af) * R.aimOff), v0 = 1.8 + 0.01 * hyp(p.x - F0.x, p.y - F0.y);
          b.x = F0.x; b.y = F0.y; b.vx = to.x * v0; b.vy = to.y * v0; d.feeder = F0; d.phase = 'incoming'; d.phaseT = 0; d.trail = [];
        } else place(b, 0, -F.H - 200);
      } else if (d.phase === 'incoming') {
        if (touchedNow(m, p)) { d.phase = 'first'; d.phaseT = 0; d.ctrlT = d.t; }
        else if (d.phaseT > 240) end(false, 'Ballon jamais contrôlé');
      } else {
        // qualité de la première touche : direction du ballon 6 images après le contrôle vs direction de la porte
        if (d.phase === 'first' && d.phaseT === 6) {
          const want = Math.atan2(g.c.y - b.y, g.c.x - b.x), got = Math.atan2(b.vy, b.vx), sp = hyp(b.vx, b.vy);
          d.touchErr = sp < 0.3 ? 90 : Math.abs(Math.atan2(Math.sin(got - want), Math.cos(got - want))) * 180 / Math.PI;
          d.phase = 'carry';
        }
        // franchissement : le ballon passe le cercle de rayon de la porte, entre les deux plots
        const r0 = hyp(pb.x, pb.y / 0.9), r1 = hyp(b.x, b.y / 0.9);
        if (r0 < d.L.GR && r1 >= d.L.GR) {
          const lat = Math.abs((b.x - g.c.x) * g.t.x + (b.y - g.c.y) * g.t.y);
          if (lat <= 32 - F.BR * 0.5) return end(true, null);
          return end(false, 'Sortie à côté de la porte');
        }
        if (d.phaseT > 300) end(false, 'Porte jamais franchie');
      }
    },
    score(d) {
      const rs = d.results, n = d.L.creps.length, ok = rs.filter((r) => r.ok), ts = ok.map((r) => r.t), es = rs.filter((r) => r.err != null).map((r) => r.err);
      const avgT = ts.length ? ts.reduce((a, b) => a + b, 0) / ts.length : 0, avgE = es.length ? es.reduce((a, b) => a + b, 0) / es.length : 90;
      const why = {}; for (const r of rs) if (!r.ok) why[r.why] = (why[r.why] || 0) + 1;
      return { time: d.t / 60, whip: 0, lost: 0, touch: 0, miss: n - ok.length, stops: 0, ok: d.done && ok.length === n, prog: rs.length / n, hits: ok.length, avgT, avgE, why,
        total: 5 * (n - ok.length) + 2 * avgT + avgE / 15,
        res: `${ok.length}/${n} sorties réussies · contrôle → porte ${avgT.toFixed(2)} s · première touche à ${avgE.toFixed(0)}° de la porte` };
    },
    draw(ctx, d, h) {
      if (d.rep >= d.L.creps.length) return;
      const g = DR.controleOriente.gate(d);
      ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.setLineDash([4, 8]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(0, 0, d.L.GR, d.L.GR * 0.9, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(g.a.x, g.a.y); ctx.lineTo(g.b.x, g.b.y); ctx.stroke();
      ctx.fillStyle = '#ff9f43'; for (const q of [g.a, g.b]) { h.circle(q.x, q.y, 6); ctx.fill(); }
      if (d.feeder && d.phase !== 'wait') { ctx.fillStyle = '#9dbaf2'; h.circle(d.feeder.x, d.feeder.y, 9); ctx.fill(); ctx.fillStyle = '#d8e4ff'; ctx.font = '600 11px Rubik, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Passeur', d.feeder.x, d.feeder.y - 14); }
    },
    hud: (d) => { const s = DR.controleOriente.score(d), last = d.results[d.results.length - 1];
      return { clock: `Ballon ${Math.min(d.rep + 1, 8)} / 8 · ${s.hits} sortie${s.hits > 1 ? 's' : ''} réussie${s.hits > 1 ? 's' : ''}`, pen: `Contrôle → porte ${s.avgT.toFixed(2)} s · première touche à ${s.avgE.toFixed(0)}° de la porte` + (last ? ` · dernier : ${last.ok ? 'réussi' : last.why}` : '') }; },
    endText: (d) => DR.controleOriente.score(d).res
  };
  function nextCtrl(d) {
    d.rep++; d.phase = 'wait'; d.phaseT = 0; d.ctrlT = null; d.touchErr = null; d.feeder = null;
    if (d.rep >= d.L.creps.length) { d.done = true; d.ok = d.results.every((r) => r.ok); return; }
    place(d.m.players[0], 0, 0); place(d.m.ball, 0, -F.H - 200); d.brs[0].action = null;
  }

  Dr.CATEGORIES.possession.drills.push('controleOriente');
  Dr.CATEGORIES.passing.drills.push('quatrePlots', 'huitPlots', 'passeSuit', 'profondeur', 'relais', 'passeLongue', 'rondo', 'murUnDeux');
})();
