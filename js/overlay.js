/* Aides à la décision : UNE seule couche de dessin, la même en match et dans tous les exercices.
   Tout vient du cerveau de chaque joueur (rien n'est propre à un exercice) :
   - le porteur : ses options notées (passes au pied / dans l'espace, conduites, tir), couleur = chance de réussite
     qu'il estime (rouge → vert) ; l'action choisie en jaune épais ; sa cible de tir (croix) ;
     les directions de contournement qu'il évalue quand des adversaires sont proches ;
   - les autres joueurs de son équipe : ce qu'ils feront s'ils reçoivent (prescan, flèche blanche pointillée) ;
   - tout le monde : où il va (trait fin pointillé vers sa cible de déplacement) et son tracé planifié. */
(function () {
  const F = PF.F, COL_D = ['#f2a196', '#9dbaf2'];
  const hyp = Math.hypot, KICKS = { pass: 1, shoot: 1, clear: 1, bank: 1, dribble: 1, carry: 1, protect: 1, beat: 1 };
  const pc = (P, a = 1) => `hsla(${Math.round(Math.max(0, Math.min(1, P)) * 120)}, 85%, 55%, ${a})`;
  const FRESH = 30;

  function line(ctx, a, b, col, w, dash) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]); }
  function arrow(ctx, a, b, col, w, dash) {
    line(ctx, a, b, col, w, dash);
    const l = hyp(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / l, uy = (b.y - a.y) / l, h = 6 + w * 1.5;
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - ux * h - uy * h * 0.55, b.y - uy * h + ux * h * 0.55); ctx.lineTo(b.x - ux * h + uy * h * 0.55, b.y - uy * h - ux * h * 0.55); ctx.fill();
  }
  function dot(ctx, p, r, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill(); }
  function cross(ctx, p, col) { ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(p.x - 9, p.y - 9); ctx.lineTo(p.x + 9, p.y + 9); ctx.moveTo(p.x + 9, p.y - 9); ctx.lineTo(p.x - 9, p.y + 9); ctx.stroke(); }

  // Le porteur : celui qui a le ballon dans les pieds (ou vient de décider une action avec)
  function isCarrier(m, br) {
    const p = br.p, b = m.ball, a = br.action;
    return hyp(b.x - p.x, b.y - p.y) < p.r + F.BR + 22 && (!a || KICKS[a.type] || a.type === 'receive');
  }

  // Point visé par l'action choisie
  function actionTarget(m, br) {
    const a = br.action, b = m.ball; if (!a) return null;
    if (a.aim && (a.type === 'pass' || a.type === 'shoot' || a.type === 'clear' || a.type === 'bank')) return a.aim;
    if (a.type === 'dribble' || a.type === 'carry') { if (a.T) return a.T; if (a.dir) return { x: b.x + a.dir.x * 90, y: b.y + a.dir.y * 90 }; }
    return null;
  }

  function drawCarrier(ctx, m, br) {
    const b = m.ball, a = br.action, fresh = br.optsT != null && m.tick - br.optsT < FRESH;
    if (fresh) {
      for (const o of br.carryOpts || []) {
        const T = { x: b.x + o.dir.x * 45, y: b.y + o.dir.y * 45 };
        line(ctx, b, T, pc(o.P, 0.8), 3); dot(ctx, T, 2.5, pc(o.P));
      }
      for (const o of br.passOpts || []) {
        line(ctx, b, o.T, pc(o.P, 0.8), o.kind === 'pied' ? 2.2 : 1.5, o.kind === 'pied' ? null : [6, 5]); dot(ctx, o.T, 3, pc(o.P));
      }
      if (br.shotOpt && br.shotOpt.q > 0.05) { line(ctx, b, br.shotOpt.aim, pc(br.shotOpt.q, 0.6), 1.5, [2, 4]); }
    }
    // contournement : directions évaluées autour des adversaires proches
    if (br.avCands && m.tick - br.avT < FRESH) {
      let mx = -1e9, mn = 1e9; for (const c of br.avCands) { mx = Math.max(mx, c.sc); mn = Math.min(mn, c.sc); }
      for (const c of br.avCands) { const k = (c.sc - mn) / ((mx - mn) || 1), len = 20 + 40 * k; line(ctx, b, { x: b.x + c.dir.x * len, y: b.y + c.dir.y * len }, pc(c.P, 0.55), 1.5); }
      if (br.avDir) line(ctx, b, { x: b.x + br.avDir.x * 70, y: b.y + br.avDir.y * 70 }, 'rgba(255,224,102,.8)', 2.5);
    }
    // action choisie
    const T = actionTarget(m, br);
    if (T) { arrow(ctx, b, T, '#ffe066', 3.5); if (a.type === 'shoot') cross(ctx, T, '#ffe066'); }
    if (a && a.type === 'protect') { ctx.strokeStyle = 'rgba(255,224,102,.8)'; ctx.lineWidth = 2; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(br.p.x, br.p.y, br.p.r + 14, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  }

  function drawPrescan(ctx, m, br) {
    const ps = br.prescan; if (!ps || !ps.best || m.tick - ps.t > 45) return;
    const R = ps.R, T = ps.best.kind === 'conduite' ? { x: R.x + ps.dir.x * 70, y: R.y + ps.dir.y * 70 } : ps.best.T;
    if (!R || !T) return;
    dot(ctx, R, 3, 'rgba(255,255,255,.7)');
    arrow(ctx, R, T, 'rgba(255,255,255,.8)', 1.8, [3, 4]);
  }

  // opts : { sel: id du joueur mis en avant ou null, only: true = seulement lui, teams: [0,1] équipes montrées }
  function draw(ctx, m, brains, opts = {}) {
    if (!brains || !brains.length) return;
    const only = opts.only && opts.sel != null, teams = opts.teams || [0, 1];
    const carriers = new Set(brains.filter((br) => br.p && isCarrier(m, br)).map((br) => br.p.team));
    ctx.save();
    for (const br of brains) {
      if (!br || !br.p || !teams.includes(br.p.team)) continue;
      if (only && br.p.id !== opts.sel) continue;
      const p = br.p, hi = opts.sel == null || p.id === opts.sel;
      ctx.globalAlpha = hi ? 1 : 0.6;
      if (isCarrier(m, br)) { drawCarrier(ctx, m, br); continue; }
      // déplacement : cible et tracé
      const pa = br.action && br.action.path;
      if (pa && pa.length > 1) {
        ctx.strokeStyle = 'rgba(160,220,255,.75)'; ctx.lineWidth = 1.5; ctx.setLineDash([2, 5]); ctx.beginPath();
        pa.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke(); ctx.setLineDash([]);
      } else if (br.target && hyp(br.target.x - p.x, br.target.y - p.y) > 8) {
        line(ctx, p, br.target, COL_D[p.team], 1.3, [5, 5]);
        ctx.strokeStyle = COL_D[p.team]; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(br.target.x, br.target.y, 4, 0, 7); ctx.stroke();
      }
      // démarquage : points évalués (couleur = note relative) et point choisi
      if (br.dm && br.dmT != null && m.tick - br.dmT < FRESH && br.dm.cands) {
        let mx = -1e9, mn = 1e9; for (const c of br.dm.cands) { mx = Math.max(mx, c.sc); mn = Math.min(mn, c.sc); }
        for (const c of br.dm.cands) dot(ctx, c.S, 2.5, pc((c.sc - mn) / ((mx - mn) || 1), 0.7));
        ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(br.dm.spot.x, br.dm.spot.y, 7, 0, 7); ctx.stroke();
      }
      // ce qu'il fera s'il reçoit : seulement pour l'équipe qui a le ballon
      if (carriers.has(p.team) || (m.ai && m.ai.pass && m.ai.pass.team === p.team)) drawPrescan(ctx, m, br);
    }
    ctx.restore();
  }

  // Carte de valeur du terrain (valeur.js), vue de l'équipe qui attaque vers s, telle que les joueurs la lisent :
  // 0 (bleu) = le pire endroit où avoir le ballon, 100 (rouge) = le meilleur. Apprise sur nos propres matchs.
  function drawValue(ctx, s = 1) {
    const U = PF.aiUtil, M = U && U.valueMap(); if (!M) return;
    const cw = 2 * F.W / M.NX, ch = 2 * F.H / M.NY, W = PF.aiParams;
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '600 10px Rubik, sans-serif';
    for (let j = 0; j < M.NY; j++) for (let i = 0; i < M.NX; i++) {
      const x = s * (-F.W + (i + 0.5) * cw), y = s * (-F.H + (j + 0.5) * ch), k = U.fieldValue({ x, y }, s, W);
      ctx.fillStyle = `hsla(${Math.round(220 - 220 * k)}, 85%, 50%, 0.38)`; ctx.fillRect(x - cw / 2, y - ch / 2, cw, ch);
      ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fillText(Math.round(k * 100), x, y);
    }
    ctx.restore();
  }

  // Carte dynamique : valeur du terrain × maîtrise. Une zone ne « vaut » que si on y arrive avant l'adversaire ;
  // elle s'ouvre et se ferme avec les déplacements. kind = 'dyn' (valeur × maîtrise de l'équipe qui attaque vers s)
  // ou 'ctl' (maîtrise seule : rouge = les Rouges arrivent les premiers, bleu = les Bleus, pâle = disputé).
  function drawControl(ctx, m, kind, s = 1) {
    const J = PF.judge, U = PF.aiUtil; if (!J || !J.controlMap || !m.players.some((q) => q.team === 0) || !m.players.some((q) => q.team === 1)) return;
    if (!m._ctl || m._ctl.tick !== m.tick) m._ctl = { tick: m.tick, map: J.controlMap(m.players, 0) };   // toujours du point de vue des Rouges
    const C = m._ctl.map, cw = 2 * F.W / C.NX, ch = 2 * F.H / C.NY, W = PF.aiParams;
    ctx.save();
    for (let j = 0; j < C.NY; j++) for (let i = 0; i < C.NX; i++) {
      const x = -F.W + (i + 0.5) * cw, y = -F.H + (j + 0.5) * ch, c0 = C.c[j * C.NX + i];
      if (kind === 'ctl') { const k = Math.abs(c0 - 0.5) * 2; ctx.fillStyle = `hsla(${c0 > 0.5 ? 6 : 218}, 80%, 55%, ${0.06 + 0.42 * k})`; }
      else { const k = U.fieldValue({ x, y }, s, W) * (s > 0 ? c0 : 1 - c0); ctx.fillStyle = `hsla(${Math.round(60 - 60 * k)}, 95%, 55%, ${Math.min(0.75, 1.3 * k * k)})`; }
      ctx.fillRect(x - cw / 2, y - ch / 2, cw + 0.5, ch + 0.5);
    }
    ctx.restore();
  }
  // « Où se démarquer » : ce que voit un joueur sans ballon. Chaque case = la note qu'il donne à cet endroit
  // (valeur du terrain par rapport au ballon × chance que la passe arrive × espace qu'il y aurait, marqueur compris).
  // Vert = bon, rouge = mauvais, pas de couleur = hors de portée du porteur ou trop près de lui. Cercle jaune = son choix.
  function drawDemarque(ctx, m, brains, sel) {
    const ok = (br) => br && br.p && br.dm && br.dm.cells && br.dmT != null && m.tick - br.dmT < 40;
    let br = (brains || []).find((x) => ok(x) && x.p.id === sel) || (brains || []).find((x) => ok(x) && x.p.team === 0) || (brains || []).find(ok);
    if (!br) return;
    const cells = br.dm.cells.filter((c) => c.adv != null), cw = 2 * F.W / 16, ch = 2 * F.H / 8;
    let mx = -1e9, mn = 1e9; for (const c of cells) { mx = Math.max(mx, c.q); mn = Math.min(mn, c.q); }
    ctx.save();
    for (const c of cells) { const k = (c.q - mn) / ((mx - mn) || 1); if (Math.abs(c.S.x - br.p.x) < 50 && Math.abs(c.S.y - br.p.y) < 50 && hyp(c.S.x - br.p.x, c.S.y - br.p.y) < 50) continue; ctx.fillStyle = pc(k, 0.12 + 0.4 * k); ctx.fillRect(c.S.x - cw / 2, c.S.y - ch / 2, cw, ch); }
    ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(br.dm.spot.x, br.dm.spot.y, 11, 0, 7); ctx.stroke();
    ctx.setLineDash([5, 5]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(br.p.x, br.p.y); ctx.lineTo(br.dm.spot.x, br.dm.spot.y); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.font = '600 12px Rubik, sans-serif'; ctx.textAlign = 'left'; ctx.fillText('Où se démarquer : ' + br.p.prof.name, -F.W + 8, -F.H + 16);
    ctx.restore();
  }
  // « Chemins du porteur » : où chaque endroit MÈNE, à travers l'espace ouvert (carte des chemins de l'IA, vue de l'équipe
  // qui a le ballon). Cases sombres = fermées par un adversaire. Vert = mène vite à une zone qui vaut cher, rouge = cul-de-sac
  // ou long détour. Les cases qu'on ne peut pas rejoindre depuis le ballon ne sont pas colorées. Trait blanc = le meilleur chemin.
  function drawRoute(ctx, m) {
    const U = PF.aiUtil; if (!U || !U.routeMap) return;
    const lt = m.lastTouch, team = lt ? lt.team : 0, s = team === 0 ? 1 : -1, W = (m.wt && m.wt[team]) || PF.aiParams;
    if (!m._rt || m._rt.tick !== m.tick || m._rt.team !== team) m._rt = { tick: m.tick, team, map: U.routeMap(m.players.filter((q) => q.team !== team), s, W) };
    const M = m._rt.map, NX = M.NX, NY = M.NY, cw = 2 * F.W / NX, ch = 2 * F.H / NY, n = NX * NY;
    // cases qu'on peut rejoindre depuis le ballon
    const acc = new Uint8Array(n), st = [M.cell(m.ball)]; acc[st[0]] = 1;
    while (st.length) { const c = st.pop(), i = c % NX, j = (c - i) / NX; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= NX || b >= NY) continue; const q = b * NX + a; if (!acc[q] && !M.blk[q]) { acc[q] = 1; st.push(q); } } }
    let mn = 1e9, mx = -1e9; for (let c = 0; c < n; c++) if (acc[c] && !M.blk[c]) { mn = Math.min(mn, M.R[c]); mx = Math.max(mx, M.R[c]); }
    ctx.save();
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const c = j * NX + i, x = -F.W + i * cw, y = -F.H + j * ch;
      if (M.blk[c]) ctx.fillStyle = 'rgba(8,14,12,.55)';
      else if (acc[c]) { const k = (M.R[c] - mn) / ((mx - mn) || 1); ctx.fillStyle = pc(k, 0.16 + 0.34 * k); }
      else continue;
      ctx.fillRect(x, y, cw + 0.5, ch + 0.5);
    }
    // le meilleur chemin depuis le ballon : de case en case vers la voisine qui « mène » le mieux
    let c = M.cell(m.ball); const seen = new Set([c]); ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2.5; ctx.setLineDash([7, 5]); ctx.beginPath(); ctx.moveTo(m.ball.x, m.ball.y);
    for (let k = 0; k < 90; k++) {
      const i = c % NX, j = (c - i) / NX; let best = -1, br = M.R[c];
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = i + di, b = j + dj; if ((!di && !dj) || a < 0 || b < 0 || a >= NX || b >= NY) continue; const q = b * NX + a; if (M.blk[q] || seen.has(q) || (di && dj && (M.blk[j * NX + a] || M.blk[b * NX + i]))) continue; if (M.R[q] > br) { br = M.R[q]; best = q; } }
      if (best < 0) break; c = best; seen.add(c); ctx.lineTo(-F.W + (c % NX + 0.5) * cw, -F.H + (Math.floor(c / NX) + 0.5) * ch);
    }
    ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.font = '600 12px Rubik, sans-serif'; ctx.textAlign = 'left'; ctx.fillText('Chemins du porteur (' + (team === 0 ? 'Rouges' : 'Bleus') + ')', -F.W + 8, -F.H + 16);
    ctx.restore();
  }
  // « Prévision » : où l'équipe qui a le ballon pense que chacun sera dans T images (cercle pointillé relié au joueur).
  // Pour juger à l'œil : la petite croix est la prévision faite il y a T images pour MAINTENANT — plus elle est près du
  // joueur, plus la prévision était juste. L'erreur moyenne en direct est affichée en haut.
  function drawForecast(ctx, m, T) {
    const FC = PF.prevoir; if (!FC) return;
    const lt = m.lastTouch, view = lt ? lt.team : 0, fc = FC.forecast(m, view, T), col = (t, a) => (t === 0 ? `rgba(255,120,110,${a})` : `rgba(130,170,255,${a})`);
    const Q = (m._pv = m._pv && m._pv.T === T && m.tick >= m._pv.last ? m._pv : { T, q: [], e: 0, n: 0, last: 0 });
    if (m.tick !== Q.last) { Q.q.push({ t: m.tick + T, f: fc.map((g) => ({ i: g.i, x: g.x, y: g.y, k: g.cls !== 'gardien' })) }); Q.last = m.tick; }
    while (Q.q.length && Q.q[0].t < m.tick) Q.q.shift();
    ctx.save(); ctx.lineWidth = 1.5;
    if (Q.q.length && Q.q[0].t === m.tick) {   // la prévision d'il y a T images, comparée à maintenant
      for (const g of Q.q[0].f) { const q = m.players[g.i]; if (!g.k) continue; const e = hyp(q.x - g.x, q.y - g.y); Q.e = Q.n ? Q.e * 0.995 + e * 0.005 : e; Q.n++;
        ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.beginPath(); ctx.moveTo(g.x - 4, g.y - 4); ctx.lineTo(g.x + 4, g.y + 4); ctx.moveTo(g.x - 4, g.y + 4); ctx.lineTo(g.x + 4, g.y - 4); ctx.stroke(); }
    }
    for (const g of fc) {
      if (g.cls === 'gardien') continue;
      ctx.strokeStyle = col(g.team, 0.45); ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(g.x0, g.y0); ctx.lineTo(g.x, g.y); ctx.stroke();
      ctx.strokeStyle = col(g.team, 0.95); ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(g.x, g.y, F.PR, 0, 7); ctx.stroke();
    }
    ctx.setLineDash([]); ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.font = '600 12px Rubik, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(`Prévision à ${(T / 60).toFixed(T % 60 ? 1 : 0).replace('.', ',')} s, vue par les ${view === 0 ? 'Rouges' : 'Bleus'}` + (Q.n > 40 ? ` · erreur moyenne en direct : ${Math.round(Q.e)} px` : ''), -F.W + 8, -F.H + 16);
    ctx.restore();
  }
  // mode : '' (rien) · 'fixe:1' / 'fixe:-1' · 'dyn:1' / 'dyn:-1' · 'ctl' · 'dm' · 'rt' · 'pv:30' / 'pv:60'
  function drawMaps(ctx, m, mode, brains, sel) {
    if (!mode) return; const [k, sg] = String(mode).split(':'), s = +sg || 1;
    if (k === 'fixe') drawValue(ctx, s); else if (k === 'dm') drawDemarque(ctx, m, brains, sel); else if (k === 'rt') drawRoute(ctx, m); else if (k === 'pv') drawForecast(ctx, m, +sg || 30); else drawControl(ctx, m, k, s);
  }

  PF.overlay = { draw, drawValue, drawControl, drawMaps, isCarrier, passColor: pc };
})();
