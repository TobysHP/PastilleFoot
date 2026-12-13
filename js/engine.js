/* Moteur physique pur : aucune dépendance à l'affichage ni à l'IA.
   Tourne à pas fixe (60 pas = 1 seconde de jeu). */
(function () {
  const PF = (window.PF = window.PF || {});
  // Modules mis de côté pour l'instant (le code reste, on les réactivera plus tard)
  PF.config = { coach: false, gestes: false, mpc: true, mpcMatch: false, orient: false, rebond: { e: 0.05, lat: 0 }, touches: true };
  // touches : le jeu aux cinq touches dosées (décision de Pierre, 13 décembre 2026). Chaque joueuse donne { t: [haut, bas, gauche, droite, frappe] }, cinq nombres
  // de 0 à 1, et le moteur ne lit rien d'autre : les anciennes commandes (dx, dy, k, power, ctrl) sont ignorées, donc les gestes écrits ne jouent plus.
  // false rétablit l'ancien moteur, pour rejouer les mesures d'avant.
  // rebond : le rebond d'un contact joueuse-ballon, fixe et bas pour tout le monde (décision de Pierre, 13 décembre 2026), comme sur les terrains de foot
  // réaliste de Haxball qui baissent le coefficient de rebond des joueurs. Il remplace l'amorti commandé par les gestes (ctrl), que le moteur n'écoute plus ;
  // lat : part du glissement sur le côté absorbée (0 : rien, comme dans Haxball). null rétablit l'ancien amorti commandé.   // orient : le « contact orienté » (pousser le ballon vers une direction choisie). Décision de Pierre, 13 décembre 2026 : cette mécanique n'existe pas dans le jeu. Le ballon part dans l'axe du contact ou de la frappe ; seuls le corps, le déplacement et l'amorti l'orientent. Le code reste, éteint.

  const F = {
    W: 760, H: 340,          // demi-largeur / demi-hauteur du terrain standard : 1 520 × 680 px (décision du 13 décembre 2026 : un seul terrain, l'ancien « +17 % » ; l'ancien terrain 650 × 290 reste dans SIZES[1], il ne sert plus)
    GY: 90, GD: 44,          // demi-ouverture du but, profondeur du filet
    CR: 90,                  // rayon du rond central
    PR: 15, BR: 10,          // rayons joueur / ballon
    PDAMP: 0.96, BDAMP: 0.99,
    BOUNCE: 0.5, POST: 8, KDIST: 4, PMARGIN: 32,
    HIST: 24                 // images gardées pour la perception retardée
  };
  PF.F = F;

  function disc(x, y, r, inv, damp) { return { x, y, vx: 0, vy: 0, r, inv, damp }; }

  // Positions de coup d'envoi (équipe 0 à gauche, attaque vers la droite) : gardien, 2 défenseurs, 2 milieux, attaquant
  const KICKOFF = [[-615, 0], [-450, -140], [-450, 140], [-270, -150], [-270, 150], [-120, 0]];
  F.PER_TEAM = 6;

  // Formats de match : rôles des joueurs (slot = rôle pour l'IA : 0 gardien, 1-2 défense, 3-4 milieu, 5 attaque),
  // position de référence [x, y] en fraction du demi-terrain, et l'index du joueur dans l'effectif de 7 (src).
  const ROLE = {
    G:  { slot: 0, form: [-0.95, 0], poste: 'Gardien', src: 0 },
    DG: { slot: 1, form: [-0.64, -0.4], poste: 'Défenseur gauche', src: 1 },
    DD: { slot: 2, form: [-0.64, 0.4], poste: 'Défenseur droit', src: 2 },
    MG: { slot: 3, form: [-0.3, -0.45], poste: 'Milieu gauche', src: 3 },
    MD: { slot: 4, form: [-0.3, 0.45], poste: 'Milieu droit', src: 4 },
    A:  { slot: 5, form: [-0.02, 0], poste: 'Attaquant', src: 5 }
  };
  const r = (base, form, poste, src) => ({ ...ROLE[base], ...(form ? { form } : {}), ...(poste ? { poste } : {}), ...(src != null ? { src } : {}) });
  const FIELD = {
    1: [r('A', [-0.25, 0], 'Joueur')],
    2: [r('DG', [-0.6, 0], 'Défenseur'), r('A', [-0.12, 0])],
    3: [r('DG', [-0.62, 0], 'Défenseur'), r('MG', [-0.32, -0.42], 'Milieu'), r('A', [-0.08, 0.25])],
    4: [r('DG', [-0.64, 0], 'Défenseur'), r('MG', [-0.35, -0.45]), r('MD', [-0.35, 0.45]), r('A', [-0.05, 0])],
    5: [r('DG'), r('DD'), r('MG'), r('MD'), r('A')],
    6: [r('DG'), r('DD'), r('MG', null, null, 3), r('MD'), r('A'), r('MG', [-0.46, 0], 'Milieu défensif', 6)]
  };
  // n joueurs par équipe, avec ou sans gardien (pas de gardien en 1 contre 1)
  function format(n, gk) {
    n = Math.max(1, Math.min(6, n)); gk = gk && n >= 2;
    const roles = (gk ? [r('G')] : []).concat(FIELD[gk ? n - 1 : n].map((x) => ({ ...x })));
    let best = null; for (const x of roles) if (x.slot !== 0 && (!best || x.form[0] > best.form[0])) best = x;
    if (best) best.kicker = true;                                     // le plus avancé donne le coup d'envoi
    return roles;
  }

  function applyPhysicalAttrs(p) {
    const a = p.prof.attr;
    p.acc = 0.085 + (a.vitesse / 100) * 0.025;   // 0.085 → 0.110
    p.kick = 4 + (a.frappe / 100) * 2;           // 4 → 6
  }

  function createMatch(teams, opts = {}) {
    const m = {
      F, tick: 0, clock: 0, score: [0, 0], phase: 'play', kickoff: true, kickTeam: opts.kickTeam || 0,
      goalT: 0, ot: false, over: false, duration: (opts.minutes ?? 3) * 3600,
      players: [], ball: null, posts: [], lastTouch: null, events: [],
      poss: [0, 0], hist: [], histN: 0, lastGoal: null
    };
    m.posts = [[-F.W, -F.GY], [-F.W, F.GY], [F.W, -F.GY], [F.W, F.GY]]
      .map(([x, y]) => ({ x, y, r: F.POST, inv: 0, vx: 0, vy: 0, damp: 1 }));
    let id = 0;
    teams.forEach((list, t) => list.forEach((prof, i) => {
      const p = disc(0, 0, F.PR, 0.5, F.PDAMP);
      const ro = opts.roles && opts.roles[i];
      Object.assign(p, {
        id: id++, team: t, slot: ro ? ro.slot : i, form: ro ? ro.form : null, kicker: ro ? !!ro.kicker : false, prof, kicking: false, lock: false, intent: null, lastTouchTick: -99,
        st: { touches: 0, passes: 0, passOk: 0, shots: 0, goals: 0, steals: 0, gestes: 0 }
      });
      applyPhysicalAttrs(p);
      m.players.push(p);
    }));
    const n = m.players.length + 1;
    for (let i = 0; i < F.HIST; i++) m.hist.push(new Float64Array(n * 4));
    resetKickoff(m);
    return m;
  }

  function resetKickoff(m) {
    m.ball = disc(0, 0, F.BR, 1, F.BDAMP);
    for (const p of m.players) {
      const s = p.team === 0 ? -1 : 1;
      let x, y;
      if (p.form) {                                                    // format choisi : position de référence du rôle
        x = p.slot === 0 ? -615 : Math.min(-70, p.form[0] * F.W * 0.95); y = p.form[1] * F.H * 0.85;
        if (p.kicker) { x = p.team === m.kickTeam ? -45 : -(F.CR + F.PR + 6); y = 0; }
      } else {
        [x, y] = KICKOFF[p.slot % KICKOFF.length];
        if (p.slot === KICKOFF.length - 1) x = p.team === m.kickTeam ? -45 : -(F.CR + F.PR + 6);
      }
      p.x = s === -1 ? x : -x; p.y = y;
      p.vx = p.vy = 0; p.lock = false; p.kicking = false;
    }
    m.kickoff = true; m.lastTouch = null;
    m.histN = 0; pushHist(m); // la perception repart d'une image propre
    for (let i = 1; i < F.HIST; i++) m.hist[i].set(m.hist[0]);
  }

  function pushHist(m) {
    const h = m.hist[m.histN % F.HIST];
    const b = m.ball; h[0] = b.x; h[1] = b.y; h[2] = b.vx; h[3] = b.vy;
    for (const p of m.players) { const o = (p.id + 1) * 4; h[o] = p.x; h[o + 1] = p.y; h[o + 2] = p.vx; h[o + 3] = p.vy; }
    m.histN++;
  }
  // Image d'il y a `delay` pas (0 = la plus récente)
  function snapshot(m, delay) {
    const d = Math.min(delay, Math.min(m.histN, F.HIST) - 1);
    return m.hist[((m.histN - 1 - d) % F.HIST + F.HIST) % F.HIST];
  }

  function collide(a, b) {
    const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy), rs = a.r + b.r;
    if (d >= rs || d === 0) return false;
    const nx = dx / d, ny = dy / d, s = a.inv + b.inv; if (!s) return false;
    const ov = rs - d;
    a.x += nx * ov * a.inv / s; a.y += ny * ov * a.inv / s;
    b.x -= nx * ov * b.inv / s; b.y -= ny * ov * b.inv / s;
    const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (vn < 0) {
      // Contrôle : un joueur qui ne frappe pas absorbe le contact → le ballon reste à son pied
      // (petits contacts de conduite comme ballons rapides à amortir)
      let bounce = F.BOUNCE;
      const pl = a.ctrl != null ? a : b.ctrl != null ? b : null, ball = pl === a ? b : a;
      const RB = PF.config.rebond;                        // rebond fixe joueuse-ballon (voir PF.config.rebond) : il remplace l'amorti commandé
      if (RB && pl && ball.r === F.BR) {
        bounce = RB.e;
        if (RB.lat && vn < -1.2) { const tx = -ny, ty = nx, vt = (ball.vx - pl.vx) * tx + (ball.vy - pl.vy) * ty; ball.vx -= tx * vt * RB.lat; ball.vy -= ty * vt * RB.lat; }
      } else if (pl && ball.r === F.BR && pl.ctrl > 0) {
        bounce = F.BOUNCE * (1 - 0.9 * pl.ctrl);
        if (vn < -1.2) {                                  // amorti : absorbe aussi une partie du glissement latéral
          const tx = -ny, ty = nx, vt = (ball.vx - pl.vx) * tx + (ball.vy - pl.vy) * ty;
          ball.vx -= tx * vt * 0.35 * pl.ctrl; ball.vy -= ty * vt * 0.35 * pl.ctrl;
        }
      }
      const j = -(1 + bounce) * vn / s;
      a.vx += nx * j * a.inv; a.vy += ny * j * a.inv; b.vx -= nx * j * b.inv; b.vy -= ny * j * b.inv;
      // Contrôle orienté : le joueur dirige sa prise de balle vers pl.orient (qualité pl.orientQ). Impossible de
      // diriger le ballon « à travers » son propre corps : il faut être placé du bon côté du ballon.
      if (PF.config.orient && pl && ball.r === F.BR && pl.orient && pl.ctrl > 0) {   // éteint : voir PF.config.orient
        const sgn = pl === a ? -1 : 1, pbx = nx * sgn, pby = ny * sgn;             // joueur → ballon
        const dot = pl.orient.x * pbx + pl.orient.y * pby, q = pl.orientQ * Math.max(0, Math.min(1, (dot + 0.3) / 0.8));
        if (q > 0) {
          const tvx = pl.vx * 0.5 + pl.orient.x * pl.orientS, tvy = pl.vy * 0.5 + pl.orient.y * pl.orientS;
          ball.vx += (tvx - ball.vx) * q; ball.vy += (tvy - ball.vy) * q;
        }
      }
    }
    return true;
  }

  function ballWalls(b) {
    const r = b.r, ax = Math.abs(b.x), sx = Math.sign(b.x) || 1;
    if (ax > F.W) {
      if (b.y - r < -F.GY) { b.y = -F.GY + r; b.vy = -b.vy * 0.2; }
      if (b.y + r > F.GY) { b.y = F.GY - r; b.vy = -b.vy * 0.2; }
      if (ax + r > F.W + F.GD) { b.x = sx * (F.W + F.GD - r); b.vx = -b.vx * 0.1; }
    } else {
      if (b.y - r < -F.H) { b.y = -F.H + r; b.vy = -b.vy * F.BOUNCE; }
      if (b.y + r > F.H) { b.y = F.H - r; b.vy = -b.vy * F.BOUNCE; }
      if (ax + r > F.W && Math.abs(b.y) > F.GY) { b.x = sx * (F.W - r); b.vx = -b.vx * F.BOUNCE; }
    }
  }

  function playerBounds(m, p) {
    const mx = F.W + F.PMARGIN, my = F.H + F.PMARGIN;
    if (p.x - p.r < -mx) { p.x = -mx + p.r; p.vx = 0; } if (p.x + p.r > mx) { p.x = mx - p.r; p.vx = 0; }
    if (p.y - p.r < -my) { p.y = -my + p.r; p.vy = 0; } if (p.y + p.r > my) { p.y = my - p.r; p.vy = 0; }
    if (m.kickoff && m.phase === 'play') {
      const side = p.team === 0 ? -1 : 1;
      if (p.team === m.kickTeam) {
        if (p.x * side < 0 && Math.hypot(p.x, p.y) > F.CR - p.r) { p.x = 0; p.vx = 0; }
      } else {
        if (p.x * side < p.r) { p.x = side * p.r; p.vx = 0; }
        const d = Math.hypot(p.x, p.y);
        if (d < F.CR + p.r) { const k = (F.CR + p.r) / (d || 1); p.x *= k; p.y *= k; p.vx = p.vy = 0; }
      }
    }
  }

  // Un joueur touche le ballon : stats de passes / récupérations
  function touch(m, p, kicked) {
    m.kickoff = false;
    const L = m.lastTouch;
    if (L !== p || m.tick - p.lastTouchTick > 20) {
      p.st.touches++;
      if (L && L !== p) {
        if (L.team === p.team && L.lastWasPass) L.st.passOk++;
        if (L.team !== p.team) { p.st.steals++; if (m.onSteal) m.onSteal(p); }
      }
    }
    if (kicked) {
      p.lastWasPass = p.intent === 'pass' || p.intent === 'bank';
      if (p.lastWasPass) p.st.passes++;
      if (p.intent === 'shoot') p.st.shots++;
      if (p.intent === 'pushrun' || p.intent === 'bank' || p.intent === 'nutmeg') p.st.gestes++;
      m.events.push({ type: 'kick', p });
    } else if (L !== p) p.lastWasPass = false;
    p.lastTouchTick = m.tick;
    m.lastTouch = p;
  }

  const ZERO = { dx: 0, dy: 0, k: false }, ZT = [0, 0, 0, 0, 0];
  function step(m, inputs) {
    if (m.over) return;
    m.events.length = 0; m.tick++;
    const b = m.ball, active = m.phase === 'play';
    for (const p of m.players) {
      const inp = active ? (inputs[p.id] || ZERO) : ZERO;
      if (PF.config.touches) {
        // Les cinq touches dosées. Direction à X % : même accélération qu'à fond, mais seulement jusqu'à X % de la vitesse maximale (deux directions ensemble :
        // diagonale, sans aller plus vite qu'avec une seule). Baisser l'intensité ne freine pas : le frottement ramène à la nouvelle vitesse.
        // Frappe à X % : X % de l'impulsion la plus forte, dans l'axe joueuse → ballon ; appuyée à partir de 0,10 ; il faut la relâcher avant de refrapper.
        const T = inp.t || ZT, c = (x) => (x > 0 ? (x < 1 ? x : 1) : 0), f = c(T[4]), k = f >= 0.1, a = k ? p.acc * 0.7 : p.acc, dx = c(T[3]) - c(T[2]), dy = c(T[1]) - c(T[0]), l = Math.hypot(dx, dy);
        p.ctrl = 0; p.orient = null; p.orientQ = 0; p.orientS = 0; p.touches = T;
        if (l > 1e-9) { const X = l < 1 ? l : 1, ux = dx / l, uy = dy / l, add = Math.max(0, Math.min(a, X * a / (1 - p.damp) - (p.vx * ux + p.vy * uy))); p.vx += ux * add; p.vy += uy * add; }
        if (!k) p.lock = false;
        p.kicking = k && !p.lock;
        if (p.kicking) { const d = Math.hypot(b.x - p.x, b.y - p.y); if (d - p.r - b.r < F.KDIST && d > 0) { const pw = f * p.kick; b.vx += (b.x - p.x) / d * pw; b.vy += (b.y - p.y) / d * pw; p.lock = true; p.kicking = false; touch(m, p, true); } }
        continue;
      }
      const l = Math.hypot(inp.dx, inp.dy), a = inp.k ? p.acc * 0.7 : p.acc;
      p.ctrl = inp.ctrl || 0; p.orient = inp.orient || null; p.orientQ = inp.orientQ || 0; p.orientS = inp.orientS || 0;
      if (l) { p.vx += inp.dx / l * a; p.vy += inp.dy / l * a; }
      if (!inp.k) p.lock = false;
      p.kicking = !!inp.k && !p.lock;
      if (p.kicking) {
        const d = Math.hypot(b.x - p.x, b.y - p.y);
        if (d - p.r - b.r < F.KDIST && d > 0) {
          const pw = Math.max(0.35, Math.min(1, inp.power ?? 1)) * p.kick;   // frappe dosée
          b.vx += (b.x - p.x) / d * pw; b.vy += (b.y - p.y) / d * pw;
          p.lock = true; p.kicking = false; touch(m, p, true);
        }
      }
    }
    const all = m.players.concat([b]);
    for (const d of all) { d.x += d.vx; d.y += d.vy; d.vx *= d.damp; d.vy *= d.damp; }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      if (collide(all[i], all[j]) && all[j] === b && active) touch(m, all[i], false);
    }
    for (const d of all) for (const q of m.posts) collide(d, q);
    ballWalls(b);
    for (const p of m.players) playerBounds(m, p);

    if (m.phase === 'play') {
      if (!m.kickoff) { m.clock++; if (m.lastTouch) m.poss[m.lastTouch.team]++; }
      if (Math.abs(b.x) > F.W && Math.abs(b.y) < F.GY) {
        const t = b.x < 0 ? 1 : 0, L = m.lastTouch;
        m.score[t]++;
        const own = L && L.team !== t;
        if (L && !own) L.st.goals++;
        m.lastGoal = { team: t, by: L, own, clock: m.clock };
        m.events.push({ type: 'goal', team: t, by: L, own });
        m.kickTeam = 1 - t; m.phase = 'goal'; m.goalT = 110;
      } else if (m.duration && !m.ot && m.clock >= m.duration) {
        if (m.score[0] !== m.score[1]) { m.over = true; m.events.push({ type: 'end' }); }
        else { m.ot = true; m.events.push({ type: 'ot' }); }
      }
    } else if (m.phase === 'goal' && --m.goalT <= 0) {
      if (m.ot || (m.duration && m.clock >= m.duration && m.score[0] !== m.score[1])) { m.over = true; m.events.push({ type: 'end' }); }
      else { resetKickoff(m); m.phase = 'play'; }
    }
    pushHist(m);
  }

  // Trajectoire exacte du ballon sans rebond : p + v·(1−0,99^t)/0,01
  function predictBall(x, y, vx, vy, t) {
    const k = (1 - Math.pow(F.BDAMP, t)) / (1 - F.BDAMP);
    return { x: x + vx * k, y: y + vy * k };
  }

  // Taille du terrain : 1 = celle des exercices (1300 × 580), 2 = +17 % (1520 × 680, celle des MATCHS depuis le 11 déc.), 3 = +31 %.
  // Format de référence des matchs : 6 contre 6 avec gardiens sur le terrain 2 (PF.REF).
  const SIZES = { 1: [650, 290], 2: [760, 340], 3: [850, 380] };
  function setField(k) { const [w, h] = SIZES[k] || SIZES[1]; if (F.W === w && F.H === h) return; F.W = w; F.H = h; if (PF.aiUtil && PF.aiUtil.resetField) PF.aiUtil.resetField(); }
  PF.REF = { n: 6, gk: true, terrain: 2, minutes: 3 };
  PF.engine = { format, createMatch, step, resetKickoff, snapshot, predictBall, applyPhysicalAttrs, setField, SIZES };
})();
