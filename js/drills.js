/* Exercices : un joueur seul avec le ballon, des plots solides, un chrono.
   Le joueur est piloté par l'IA ACTUELLE (mêmes gestes de conduite qu'en match) :
   l'exercice ne fait que lui donner sa prochaine cible. Aucune optimisation ici. */
(function () {
  const PF = window.PF, F = PF.F, E = PF.engine;
  const hyp = Math.hypot, norm = (x, y) => { const l = hyp(x, y) || 1; return { x: x / l, y: y / l }; };
  function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const CONE_R = 7, LOST_D = 40;
  const PEN = { lost: 1.5, touch: 2, miss: 3, whip: 0.6 };  // secondes de pénalité (whip : par radian de zigzag en trop)

  /* ---------- Parcours (tirés au hasard à partir d'une graine) ---------- */
  const DRILLS = {
    slalom: {
      label: 'Slalom', timeout: 45,
      desc: 'Une ligne de plots : faire passer le ballon alternativement à gauche et à droite de chaque plot, jusqu’à la ligne d’arrivée.',
      build(rng) {
        const n = 4 + Math.floor(rng() * 5), gap = Math.min(90 + rng() * 70, (2 * F.W - 360) / (n - 1)),   // le parcours tient toujours dans le terrain
        x0 = -((n - 1) * gap) / 2, y0 = (rng() - 0.5) * 120;
        const first = rng() < 0.5 ? 1 : -1, cones = [], steps = [];
        for (let i = 0; i < n; i++) {
          const c = { x: x0 + i * gap, y: y0 + (rng() - 0.5) * 24, side: i % 2 ? -first : first };
          cones.push(c);
          steps.push({ x: c.x, y: c.y + c.side * (CONE_R + F.BR + 14), cone: i, r: 26 });
        }
        const start = { x: x0 - 130, y: y0 }, finish = x0 + (n - 1) * gap + 90;
        steps.push({ x: finish + 10, y: y0, finishX: finish, r: 30 });
        return { cones, steps, start, finishLine: { x: finish, y0: y0 - 110, y1: y0 + 110 }, info: `${n} plots, écart ${Math.round(gap)} px` };
      }
    },
    etoile: {
      label: 'Étoile', timeout: 90,
      desc: '8 plots en cercle autour du joueur. Un plot s’allume : aller en faire le tour, revenir au centre et y arrêter le ballon. Puis le suivant.',
      build(rng) {
        const R = 120 + rng() * 100, cones = [];
        for (let k = 0; k < 8; k++) cones.push({ x: Math.cos(k * Math.PI / 4) * R, y: Math.sin(k * Math.PI / 4) * R });
        const reps = 4 + Math.floor(rng() * 3), order = [];
        let last = -1; for (let i = 0; i < reps; i++) { let k; do k = Math.floor(rng() * 8); while (k === last); order.push(k); last = k; }
        const steps = [];
        for (const k of order) {
          const c = cones[k], out = norm(c.x, c.y), perp = { x: -out.y, y: out.x }, s = rng() < 0.5 ? 1 : -1, rr = CONE_R + F.BR + 18;
          steps.push({ x: c.x + perp.x * s * rr - out.x * 8, y: c.y + perp.y * s * rr - out.y * 8, cone: k, lit: k, r: 36 });
          steps.push({ x: c.x + out.x * rr, y: c.y + out.y * rr, lit: k, r: 36 });
          steps.push({ x: c.x - perp.x * s * rr - out.x * 8, y: c.y - perp.y * s * rr - out.y * 8, lit: k, r: 36 });
          steps.push({ x: 0, y: 0, stop: true, lit: k, r: 40 });          // retour et arrêt au centre
        }
        return { cones, steps, start: { x: 0, y: 0 }, center: true, info: `rayon ${Math.round(R)} px, ${reps} plots allumés` };
      }
    },
    navette: {
      label: 'Navette (vitesse)', timeout: 60,
      desc: 'Deux plots en ligne droite : aller, demi-tour autour du plot, retour, demi-tour… 3 allers-retours le plus vite possible, puis franchir la ligne de départ.',
      build(rng) {
        const L = 300 + rng() * 200, y0 = (rng() - 0.5) * 160, A = { x: -L / 2, y: y0 }, B = { x: L / 2, y: y0 }, cones = [A, B], steps = [];
        const rr = CONE_R + F.BR + 18, turn = (c, o, sd) => {
          steps.push({ x: c.x - o * 4, y: c.y + sd * rr, r: 30, lit: cones.indexOf(c) });
          steps.push({ x: c.x + o * rr, y: c.y, r: 30, lit: cones.indexOf(c) });
          steps.push({ x: c.x - o * 4, y: c.y - sd * rr, r: 30, lit: cones.indexOf(c) });
        };
        const sd = rng() < 0.5 ? 1 : -1;
        for (let lap = 0; lap < 3; lap++) { turn(B, 1, sd); if (lap < 2) turn(A, -1, -sd); }
        const fin = A.x - 30;
        steps.push({ x: fin - 15, y: y0, finishX: fin, finishDir: -1, r: 30 });
        return { cones, steps, start: { x: A.x + 30, y: y0 + sd * 40 }, finishLine: { x: fin, y0: y0 - 90, y1: y0 + 90 }, info: `${Math.round(L)} px entre les plots, 3 allers-retours` };
      }
    },
    protection: {
      label: 'Protection sous pression', timeout: 10, protect: true,
      desc: 'Un cercle, un défenseur qui vient chercher le ballon. Le garder 10 secondes sans le laisser sortir du cercle ni se le faire prendre.',
      build(rng) {
        const R = 130 + rng() * 60, a = rng() * Math.PI * 2;
        return { cones: [], steps: [], circle: { x: 0, y: 0, R }, start: { x: 0, y: 0 }, defStart: { x: Math.cos(a) * R * 0.85, y: Math.sin(a) * R * 0.85 },
          info: `cercle de ${Math.round(R)} px de rayon` };
      }
    },
    quatrePortes: {
      label: 'Quatre portes', timeout: 70, pass: true,
      desc: 'Le joueur au centre, une porte au nord, à l’est, au sud et à l’ouest. Un passeur envoie le ballon ; une porte s’allume : contrôle orienté vers elle, puis passe dedans. 8 ballons.',
      build(rng) {
        const D = 200 + rng() * 50, half = 45, gates = [], cones = [];
        const dirs = [[0, -1, 'nord'], [1, 0, 'est'], [0, 1, 'sud'], [-1, 0, 'ouest']];
        for (const [dx, dy, name] of dirs) {
          const c = { x: dx * D, y: dy * D }, pp = { x: -dy, y: dx };
          const a = { x: c.x + pp.x * half, y: c.y + pp.y * half }, b = { x: c.x - pp.x * half, y: c.y - pp.y * half };
          cones.push(a, b); gates.push({ a, b, c, out: { x: dx, y: dy }, name });
        }
        const reps = [];
        for (let i = 0; i < 8; i++) {
          const lit = Math.floor(rng() * 4);
          // le passeur est entre deux portes ou face à une porte, jamais dans l'axe de la porte allumée
          // … et sa ligne de passe vers le joueur ne frôle aucun plot (sinon le ballon est dévié dès le départ : raté injuste)
          let ang, aimOff, k = 0;
          const clear = (A0, ao) => {
            const t = { x: -Math.sin(A0) * ao, y: Math.cos(A0) * ao }, F0 = { x: Math.cos(A0) * (D + 20), y: Math.sin(A0) * (D + 20) }, T0 = { x: t.x - F0.x, y: t.y - F0.y }, L2 = T0.x * T0.x + T0.y * T0.y;
            return cones.every((c) => { const u = Math.max(0, Math.min(1, ((c.x - F0.x) * T0.x + (c.y - F0.y) * T0.y) / L2)); return Math.hypot(F0.x + T0.x * u - c.x, F0.y + T0.y * u - c.y) > CONE_R + 10 + 12; });
          };
          do {
            ang = Math.floor(rng() * 8) * Math.PI / 4 + (rng() - 0.5) * 0.3; aimOff = (rng() - 0.5) * 30; k++;
          } while (k < 200 && (Math.abs(Math.atan2(Math.sin(ang - Math.atan2(gates[lit].out.y, gates[lit].out.x)), Math.cos(ang - Math.atan2(gates[lit].out.y, gates[lit].out.x)))) < 0.5 || !clear(ang, aimOff)));
          reps.push({ lit, ang, dist: D + 20, aimOff });
        }
        return { cones, gates, steps: [], reps, D, start: { x: 0, y: 0 }, info: `portes à ${Math.round(D)} px, 8 ballons` };
      }
    },
    portes: {
      label: 'Parcours de portes', timeout: 60,
      desc: 'Des portes (deux plots) placées au hasard : les franchir dans l’ordre avec le ballon, le plus vite possible.',
      build(rng) {
        const n = 4 + Math.floor(rng() * 3), cones = [], steps = [], gates = [];
        let prev = { x: -F.W + 120, y: (rng() - 0.5) * 200 };
        for (let i = 0; i < n; i++) {
          let p, tries = 0;
          do { p = { x: (rng() * 2 - 1) * (F.W - 140), y: (rng() * 2 - 1) * (F.H - 90) }; tries++; }
          while ((hyp(p.x - prev.x, p.y - prev.y) < 170 || hyp(p.x - prev.x, p.y - prev.y) > 420
            || cones.some((c) => hyp(c.x - p.x, c.y - p.y) < 130)) && tries < 400);    // pas de porte collée à une autre
          const dir = norm(p.x - prev.x, p.y - prev.y), perp = { x: -dir.y, y: dir.x }, half = 50;
          const a = { x: p.x + perp.x * half, y: p.y + perp.y * half }, b = { x: p.x - perp.x * half, y: p.y - perp.y * half };
          cones.push(a, b); gates.push({ a, b });
          steps.push({ x: p.x + dir.x * 22, y: p.y + dir.y * 22, gate: i, r: 26 });
          prev = p;
        }
        return { cones, steps, gates, start: { x: -F.W + 120, y: steps[0].y * 0.3 }, info: `${n} portes` };
      }
    }
  };
  const CATEGORIES = {
    possession: { label: 'Possession', drills: ['slalom', 'etoile', 'portes', 'navette', 'protection'] },
    passing: { label: 'Passing', drills: ['quatrePortes'] }
  };

  // Virage minimal exigé par le tracé : somme des angles aux sommets (départ → points de passage)
  function pathTurning(L) {
    const pts = [L.start].concat(L.steps.map((q) => ({ x: q.x, y: q.y }))); let t = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const a = Math.atan2(pts[i].y - pts[i - 1].y, pts[i].x - pts[i - 1].x), b = Math.atan2(pts[i + 1].y - pts[i].y, pts[i + 1].x - pts[i].x);
      let d = Math.abs(b - a); if (d > Math.PI) d = 2 * Math.PI - d; t += d;
    }
    return t;
  }

  /* ---------- Création d'un essai ---------- */
  function defenderProfile(level) {
    const pr = { name: 'Défenseur', poste: 'Défenseur', attr: {} }; for (const a of PF.profiles.ATTRS) pr.attr[a.k] = 50;
    PF.profiles.setOverall(pr, level); return pr;
  }
  function create(key, prof, seed, opts = {}) {
    const D = DRILLS[key], rng = mulberry(seed), L = D.build(rng);
    const m = E.createMatch(D.teams ? D.teams(prof, opts) : [[prof], D.protect ? [defenderProfile(opts.defLevel ?? 60)] : []], { minutes: 0 });
    m.kickoff = false;
    m.posts = m.posts.concat(L.cones.map((c) => ({ x: c.x, y: c.y, r: CONE_R, inv: 0, vx: 0, vy: 0, damp: 1, cone: true })));
    const p = m.players[0];
    p.x = L.start.x - 22; p.y = L.start.y; p.vx = p.vy = 0;
    m.ball.x = L.start.x; m.ball.y = L.start.y; m.ball.vx = m.ball.vy = 0;
    if (D.pass) { p.x = 0; p.y = 0; m.ball.x = 0; m.ball.y = -L.D * 0.6; }
    const def = m.players.find((q) => q.team === 1) || null;
    if (def && L.defStart) { def.x = L.defStart.x; def.y = L.defStart.y; def.vx = def.vy = 0; }
    for (let i = 0; i < F.HIST; i++) { const h = m.hist[i], b = m.ball; h[0] = b.x; h[1] = b.y; h[2] = 0; h[3] = 0; for (const q of m.players) { const o = (q.id + 1) * 4; h[o] = q.x; h[o + 1] = q.y; h[o + 2] = 0; h[o + 3] = 0; } }
    m.histN = F.HIST;
    const dd = {
      key, seed, L, m, p, step: 0, t: 0, done: false, ok: false,
      br: { p, action: null, next: 0, seed: 7.7, view: null, cands: [], role: '' },
      def, brD: def ? { p: def, action: { type: 'chase', tackle: true, label: 'Presse et tacle' }, next: 0, seed: 3.3, view: null, cands: [], role: 'presseur' } : null,
      held: 0, defCtrl: 0,
      rep: 0, phase: 'wait', phaseT: 0, feeder: null, results: [],
      st: { lost: 0, touch: 0, miss: 0, stops: 0 }, turnSum: 0, turnNeed: pathTurning(L), lastHead: null, lostNow: false, touching: new Set(), trail: [], lastBall: { x: m.ball.x, y: m.ball.y }
    };
    if (D.setup) {
      for (const q of m.players) if (q.team === 0) q.slot = 3;          // pas de « gardien » dans les exercices
      D.setup(dd);
      { let k = 1; for (const q of m.players) if (q.team === 1 && q !== dd.keeper && q.slot === 0) q.slot = k++; }   // adversaires de champ : pas des gardiens pour l'IA
      for (let i = 0; i < F.HIST; i++) { const h = m.hist[i], b = m.ball; h[0] = b.x; h[1] = b.y; h[2] = 0; h[3] = 0; for (const q of m.players) { const o = (q.id + 1) * 4; h[o] = q.x; h[o + 1] = q.y; h[o + 2] = 0; h[o + 3] = 0; } }
    }
    return dd;
  }

  /* ---------- Contrôleur : donne la cible, l'IA joue ---------- */
  function think(d) {
    const { m, p, br, L } = d, core = PF.aiCore, A = core.attrs(p), v = core.perceive(m, br, A);
    br.view = v;
    if (DRILLS[d.key].pass) {
      const g = d.phase === 'wait' ? null : L.gates[L.reps[d.rep].lit];
      if (d.phase === 'wait') br.action = { type: 'support', spot: { x: 0, y: 0 }, label: 'Se replace au centre' };
      else if (d.phase === 'incoming') {
        // Contrôle orienté : je reçois déjà tourné vers la porte allumée (si l'angle d'arrivée le permet)
        const P = core.execute ? v.ball : v.ball, aim = { x: g.c.x + g.out.x * 70, y: g.c.y + g.out.y * 70 };
        let dir = norm(aim.x - p.x, aim.y - p.y); const inc = norm(-v.ball.vx, -v.ball.vy);
        // En une touche, on ne peut dévier le ballon que d'un angle limité par rapport à sa direction de retour (−vitesse)
        const maxDev = PF.aiParams.ctrlMaxDev, ang = Math.atan2(dir.y, dir.x), ai = Math.atan2(inc.y, inc.x);
        let dev = Math.atan2(Math.sin(ang - ai), Math.cos(ang - ai));
        if (Math.abs(dev) > maxDev) { dev = Math.sign(dev) * maxDev; dir = { x: Math.cos(ai + dev), y: Math.sin(ai + dev) }; }
        br.action = { type: 'receive', planDir: dir, planLabel: 'porte ' + g.name, label: 'Contrôle orienté → ' + g.name };
      } else if (d.phase === 'onball') {
        if (!br.action || br.action.type !== 'pass') br.action = { type: 'pass', aim: { x: g.c.x + g.out.x * 70, y: g.c.y + g.out.y * 70 }, tw: 45 * 220 / (220 + 70), label: 'Passe → porte ' + g.name, err: core.gauss() * (1 - A.technique) * 0.35 };
      } else br.action = { type: 'support', spot: { x: p.x, y: p.y }, label: 'Regarde sa passe' };
      return core.execute(m, br, A, v);
    }
    if (DRILLS[d.key].protect) {
      // Le porteur protège ; le défenseur presse avec l'IA de match
      if (m.tick >= br.next || !br.action) {
        br.next = m.tick + 8 + Math.round((1 - A.reaction) * 10);
        br.action = { type: 'protect', C: { x: L.circle.x, y: L.circle.y }, R: L.circle.R, label: 'Protège le ballon' };
      }
      const AD = core.attrs(d.def), vD = core.perceive(m, d.brD, AD); d.brD.view = vD;
      d.inpD = core.execute(m, d.brD, AD, vD);
      return core.execute(m, br, A, v);
    }
    const s = L.steps[d.step];
    if (m.tick >= br.next || !br.action) {
      // Rythme de réflexion humain (même règle qu'en match) : l'exercice donne la cible, le geste fait le reste
      br.next = m.tick + 8 + Math.round((1 - A.reaction) * 10);
      const nx = L.steps[d.step + 1];
      if (s.stop && hyp(v.ball.x - s.x, v.ball.y - s.y) < 45) br.action = { type: 'stop', T: { x: s.x, y: s.y }, label: 'Arrête le ballon' };
      else {
        // Le joueur lit le parcours : prochains points, et pour une porte un point d'approche en face
        // (on la franchit bien droit, dans un sens ou dans l'autre selon où l'on se trouve)
        const pts = [];
        for (const q of L.steps.slice(d.step, d.step + 4)) {
          if (q.stop && pts.some((z) => z.stop)) break;
          if (q.gate != null) {
            const g = L.gates[q.gate], c = { x: (g.a.x + g.b.x) / 2, y: (g.a.y + g.b.y) / 2 };
            let n = norm(-(g.b.y - g.a.y), g.b.x - g.a.x); const from = pts.length ? pts[pts.length - 1] : v.ball;
            if ((from.x - c.x) * n.x + (from.y - c.y) * n.y < 0) n = { x: -n.x, y: -n.y };
            pts.push({ x: c.x + n.x * 45, y: c.y + n.y * 45 }, { x: c.x - n.x * 28, y: c.y - n.y * 28 });
          } else pts.push({ x: q.x, y: q.y, stop: q.stop });
        }
        const W = PF.aiParams, path = PF.aiCore.planAround([{ x: v.ball.x, y: v.ball.y }].concat(pts), L.cones.map((c) => ({ x: c.x, y: c.y, r: CONE_R })), W);
        br.action = { type: 'carry', T: { x: path[1].x, y: path[1].y }, r: s.r, path,
          N: s.stop ? null : nx && !nx.stop ? { x: nx.x, y: nx.y } : nx ? { x: nx.x, y: nx.y } : null,
        label: s.stop ? 'Revient au centre' : s.finishX ? 'Vers l’arrivée' : 'Conduite' };
      }
    }
    return core.execute(m, br, A, v);
  }

  /* ---------- Un pas de simulation + arbitrage ---------- */
  /* FLUIDITÉ DE LA CONDUITE : ce que fait le JOUEUR pendant qu'il a le ballon au pied (pas le ballon : sa trajectoire peut être
     propre alors que le joueur gigote autour). Trois mesures, cumulées sur tout l'exercice :
       vitesse  : sa vitesse moyenne, en part de sa vitesse maximale ;
       ralenti  : part du temps passée sous 55 % de sa vitesse maximale (il freine, il hésite) ;
       à-coups  : nombre de fois où il change de côté de virage, pour 100 px parcourus par le ballon (il tourne autour). */
  function fluidStep(d, p, b) {
    const f = d.fl || (d.fl = { tk: 0, sp: 0, slow: 0, dB: 0, rev: 0, h: [], sg: 0, bx: b.x, by: b.y, vmax: p.acc / (1 - F.PDAMP) });
    if (hyp(b.x - p.x, b.y - p.y) > p.r + b.r + 30) { f.h.length = 0; f.sg = 0; f.bx = b.x; f.by = b.y; return; }   // ballon pas au pied : on ne compte pas
    const sp = hyp(p.vx, p.vy); f.tk++; f.sp += sp; if (sp < 0.55 * f.vmax) f.slow++;
    f.dB += hyp(b.x - f.bx, b.y - f.by); f.bx = b.x; f.by = b.y;
    f.h.push(p.x, p.y); if (f.h.length > 20) f.h.splice(0, 2);                                   // 10 dernières positions
    if (f.tk % 3 === 0 && f.h.length === 20) {                                                   // cap sur 6 images, comparé au cap 3 images plus tôt
      const n = f.h.length, ax = f.h[n - 2] - f.h[n - 14], ay = f.h[n - 1] - f.h[n - 13], bx = f.h[n - 8] - f.h[0], by = f.h[n - 7] - f.h[1];
      if (hyp(ax, ay) > 3 && hyp(bx, by) > 3) { let a = Math.atan2(ay, ax) - Math.atan2(by, bx); while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI;
        const sg = Math.abs(a) > 0.06 ? Math.sign(a) : 0; if (sg && f.sg && sg !== f.sg) f.rev++; if (sg) f.sg = sg; }
    }
  }
  function fluidStats(d) {
    const f = d.fl; if (!f || f.tk < 30) return null;
    const vit = f.sp / f.tk / f.vmax, ral = f.slow / f.tk, ac = f.rev / Math.max(1, f.dB / 100);
    return { vit, ral, ac, txt: `vitesse ${Math.round(vit * 100)} % de son maximum · ralentie ${Math.round(ral * 100)} % du temps · ${ac.toFixed(2).replace('.', ',')} à-coup pour 100 px` };
  }
  function tick(d) {
    if (d.done) return;
    const D0 = DRILLS[d.key];
    if (D0.think) {                                                    // exercices à plusieurs joueurs (drills2.js)
      const pb0 = { x: d.m.ball.x, y: d.m.ball.y }, inp0 = D0.think(d);
      E.step(d.m, inp0); d.m.kickoff = false; d.m.phase = 'play'; d.t++;
      if (d.t % 3 === 0) { d.trail.push({ x: d.m.ball.x, y: d.m.ball.y }); if (d.trail.length > 400) d.trail.shift(); }
      d.m.posts.forEach((c, i) => {
        if (!c.cone) return;
        const t = d.m.players.some((q) => q.team === 0 && hyp(q.x - c.x, q.y - c.y) < c.r + q.r + 0.6) || hyp(d.m.ball.x - c.x, d.m.ball.y - c.y) < c.r + d.m.ball.r + 0.6;
        if (t && !d.touching.has(i)) { d.touching.add(i); d.st.touch++; } else if (!t) d.touching.delete(i);
      });
      if (D0.toGoal && d.phase === 'play' && d.carrier != null && d.m.players[d.carrier]) fluidStep(d, d.m.players[d.carrier], d.m.ball);   // situations de jeu : le porteur
      D0.rules(d, pb0);
      if (d.t >= D0.timeout * 60 && !d.done) { d.done = true; d.ok = false; }
      return;
    }
    const { m, p, L } = d, inp = [];
    inp[p.id] = think(d);
    if (d.def) inp[d.def.id] = d.inpD;
    const pb = { x: m.ball.x, y: m.ball.y };
    E.step(m, inp);
    m.kickoff = false; m.phase = 'play';
    const b = m.ball; d.t++;
    fluidStep(d, p, b);
    if (d.t % 3 === 0) { d.trail.push({ x: b.x, y: b.y }); if (d.trail.length > 400) d.trail.shift(); }
    // Zigzag du ballon : virage cumulé de la trajectoire du ballon (mesuré toutes les 6 images, quand il roule)
    if (d.t % 6 === 0) {
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > 0.4) { const h = Math.atan2(b.vy, b.vx); if (d.lastHead != null) { let dh = Math.abs(h - d.lastHead); if (dh > Math.PI) dh = 2 * Math.PI - dh; d.turnSum += dh; } d.lastHead = h; }
      else d.lastHead = null;
    }
    // Perte de contrôle : ballon à plus de 40 px du pied
    const dist = hyp(b.x - p.x, b.y - p.y) - p.r - b.r;
    if (dist > LOST_D && !d.lostNow) { d.lostNow = true; d.st.lost++; } else if (dist < 15) d.lostNow = false;
    // Plots touchés (ballon ou joueur)
    m.posts.forEach((c, i) => {
      if (!c.cone) return;
      const t = hyp(b.x - c.x, b.y - c.y) < c.r + b.r + 0.6 || hyp(p.x - c.x, p.y - c.y) < c.r + p.r + 0.6;
      if (t && !d.touching.has(i)) { d.touching.add(i); d.st.touch++; } else if (!t) d.touching.delete(i);
    });
    if (DRILLS[d.key].pass) {
      if (d.t >= DRILLS[d.key].timeout * 60) { d.done = true; d.ok = false; return; }
      const R = L.reps[d.rep], g = L.gates[R.lit], ph = d.phase; d.phaseT++;
      const endRep = (ok, why, acc) => {
        d.results.push({ ok, why, play: d.playT != null ? (d.kickT ?? d.t) - d.playT : null, acc, gate: g.name });
        d.rep++; d.phase = 'wait'; d.phaseT = 0; d.playT = null; d.kickT = null;
        if (d.rep >= L.reps.length) { d.done = true; d.ok = d.results.every((r) => r.ok); }
      };
      // le passeur attend que le joueur soit revenu au centre (et presque arrêté) avant de relancer — max 7 s
      if (ph === 'wait' && d.phaseT > 50 && ((hyp(p.x, p.y) < 25 && hyp(p.vx, p.vy) < 0.8) || d.phaseT > 420)) {
        // Le passeur envoie le ballon vers le joueur, depuis la direction tirée
        const F0 = { x: Math.cos(R.ang) * R.dist, y: Math.sin(R.ang) * R.dist }, to = norm(p.x - F0.x + -Math.sin(R.ang) * R.aimOff, p.y - F0.y + Math.cos(R.ang) * R.aimOff);
        const dist = hyp(p.x - F0.x, p.y - F0.y), v0 = 1.8 + 0.01 * dist;
        b.x = F0.x; b.y = F0.y; b.vx = to.x * v0; b.vy = to.y * v0; d.feeder = F0; d.phase = 'incoming'; d.phaseT = 0;
      } else if (ph === 'incoming') {
        if (m.lastTouch === p && p.lastTouchTick === m.tick) { d.phase = 'onball'; d.phaseT = 0; d.playT = d.t; }
        else if (d.phaseT > 240) endRep(false, 'Ballon jamais contrôlé');
      } else if (ph === 'onball') {
        if (m.events.some((e) => e.type === 'kick' && e.p === p)) { d.phase = 'flight'; d.phaseT = 0; d.kickT = d.t; d.flightFrom = { x: b.x, y: b.y }; }
        else if (hyp(b.x, b.y) > L.D - 10) endRep(false, 'Contrôle raté (ballon parti)');
        else if (d.phaseT > 300) endRep(false, 'Passe jamais jouée');
      } else if (ph === 'flight') {
        // Le ballon franchit-il la ligne de la porte allumée, entre les deux plots ?
        for (const G of L.gates) {
          const side = (q) => Math.sign((G.b.x - G.a.x) * (q.y - G.a.y) - (G.b.y - G.a.y) * (q.x - G.a.x));
          if (side(pb) !== side(b)) {
            const ab = norm(G.b.x - G.a.x, G.b.y - G.a.y), L2 = hyp(G.b.x - G.a.x, G.b.y - G.a.y), proj = (b.x - G.a.x) * ab.x + (b.y - G.a.y) * ab.y;
            if (proj > 0 && proj < L2) { endRep(G === g, G === g ? null : 'Mauvaise porte', Math.abs(proj - L2 / 2)); return; }
          }
        }
        if (hyp(b.x, b.y) > L.D + 25) endRep(false, 'Passe à côté');
        else if (hyp(b.vx, b.vy) < 0.15 && d.phaseT > 20) endRep(false, 'Passe trop courte');
      }
      return;
    }
    if (DRILLS[d.key].protect) {
      // Perdu si le ballon sort du cercle, ou si le défenseur le garde au contact 0,75 s (cumulées)
      if (hyp(b.x - L.circle.x, b.y - L.circle.y) > L.circle.R) { d.done = true; d.ok = false; d.why = 'Ballon sorti du cercle'; }
      if (hyp(b.x - d.def.x, b.y - d.def.y) < d.def.r + b.r + 2) d.defCtrl++;
      if (d.defCtrl > 45) { d.done = true; d.ok = false; d.why = 'Ballon pris par le défenseur'; }
      d.held = d.t;
      if (d.t >= DRILLS[d.key].timeout * 60) { d.done = true; d.ok = true; }
      return;
    }
    const s = L.steps[d.step];
    // Slalom : le ballon doit passer du bon côté de chaque plot
    if (d.key === 'slalom') for (const [i, c] of L.cones.entries()) {
      if (c.checked) continue;
      if (pb.x < c.x && b.x >= c.x) { c.checked = true; if (Math.sign(b.y - c.y) !== c.side) { d.st.miss++; c.missed = true; } }
    }
    // Portes : franchissement du segment entre les deux plots
    if (d.key === 'portes' && s.gate != null) {
      const g = L.gates[s.gate], side = (q) => Math.sign((g.b.x - g.a.x) * (q.y - g.a.y) - (g.b.y - g.a.y) * (q.x - g.a.x));
      const ab = norm(g.b.x - g.a.x, g.b.y - g.a.y), proj = (b.x - g.a.x) * ab.x + (b.y - g.a.y) * ab.y;
      if (side(pb) !== side(b) && proj > 0 && proj < hyp(g.b.x - g.a.x, g.b.y - g.a.y)) { g.passed = true; d.step++; }
    } else if (d.key === 'slalom' && s.cone != null) {
      if (b.x >= L.cones[s.cone].x) d.step++;                   // plot dépassé (bon ou mauvais côté, compté plus haut)
    } else if (s.finishX != null) {
      if ((s.finishDir || 1) > 0 ? b.x >= s.finishX : b.x <= s.finishX) d.step++;
    } else if (s.stop) {
      if (hyp(b.x - s.x, b.y - s.y) < s.r + 5 && hyp(b.vx, b.vy) < 0.9) { d.st.stops++; d.step++; }
    } else {
      // Point de passage franchi : dépassé dans le sens du parcours, à moins de 50 px sur le côté (ou atteint)
      const pr = d.step > 0 ? L.steps[d.step - 1] : L.start, dir = norm(s.x - pr.x, s.y - pr.y);
      const along = (b.x - s.x) * dir.x + (b.y - s.y) * dir.y, side = Math.abs((b.x - s.x) * dir.y - (b.y - s.y) * dir.x);
      if (hyp(b.x - s.x, b.y - s.y) < s.r || (along >= 0 && side < 50)) d.step++;
    }
    if (d.step >= L.steps.length) { d.done = true; d.ok = true; }
    if (d.t >= DRILLS[d.key].timeout * 60) { d.done = true; d.ok = false; d.st.miss += L.steps.length - d.step; }
  }

  function score(d) { const r = score0(d); r.fl = fluidStats(d); return r; }   // + la fluidité de la conduite, pour tous les exercices
  function score0(d) {
    if (DRILLS[d.key].score) return DRILLS[d.key].score(d);
    if (DRILLS[d.key].pass) {
      const rs = d.results, hits = rs.filter((r) => r.ok), plays = rs.filter((r) => r.play != null).map((r) => r.play / 60);
      const avgPlay = plays.length ? plays.reduce((a, b) => a + b, 0) / plays.length : 0;
      const acc = hits.length ? hits.reduce((a, r) => a + r.acc, 0) / hits.length : 0;
      // Score : 3 points par passe ratée + temps moyen contrôle→passe + imprécision (plus c'est bas, mieux c'est)
      return { time: d.t / 60, hits: hits.length, reps: d.L.reps.length, avgPlay, acc, whip: 0, lost: 0, touch: 0, miss: rs.length - hits.length, stops: 0,
        ok: d.done && hits.length === d.L.reps.length, prog: rs.length / d.L.reps.length,
        total: 3 * (d.L.reps.length - hits.length) + 4 * avgPlay + acc / 15 };
    }
    if (DRILLS[d.key].protect) {
      const held = Math.min(d.held, DRILLS[d.key].timeout * 60) / 60, dur = DRILLS[d.key].timeout;
      // Score : 4 points par seconde manquante + contact du défenseur (plus c'est bas, mieux c'est)
      return { time: held, held, whip: 0, lost: 0, touch: 0, miss: 0, stops: 0, defCtrl: d.defCtrl / 60, ok: d.ok, prog: held / dur, why: d.why,
        total: 4 * (dur - held) + 2 * (d.defCtrl / 60) };
    }
    const time = d.t / 60, prog = Math.min(1, d.step / d.L.steps.length);
    // Zigzag = virage du ballon au-delà de ce qu'exige la partie du tracé déjà parcourue (en radians)
    const whip = Math.max(0, d.turnSum - d.turnNeed * prog);
    return { time, whip, total: time + PEN.lost * d.st.lost + PEN.touch * d.st.touch + PEN.miss * d.st.miss + PEN.whip * whip, ...d.st, ok: d.ok, prog };
  }
  // stall : arrêter l'essai s'il ne franchit aucun point pendant `stall` secondes (accélère l'optimisation)
  function runHeadless(key, prof, seed, stall, opts) {
    const d = create(key, prof, seed, opts);
    let lastStep = 0, lastT = 0;
    while (!d.done) {
      tick(d);
      if (d.step !== lastStep) { lastStep = d.step; lastT = d.t; }
      if (stall && d.L.steps.length && d.t - lastT > stall * 60) { d.t = DRILLS[key].timeout * 60; d.done = true; d.ok = false; d.st.miss += d.L.steps.length - d.step; }
    }
    return score(d);
  }

  PF.drills = { mulberry, defenderProfile, DRILLS, CATEGORIES, PEN, CONE_R, create, tick, score, runHeadless };
})();
