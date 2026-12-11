/* PRÉVOIR : où sera chaque joueur dans T images ?
   Une équipe regarde le terrain et prolonge ce qu'elle VOIT : la vitesse de chacun, où va le ballon, ce que ses propres
   joueurs ont annoncé (leur cible), qui est près de qui. Les poids de ce mélange ne sont pas réglés à la main : ils sont
   appris sur nos propres matchs (outils/prevision.js), séparément pour chaque « rôle visible » et chaque horizon, et notés
   contre ce qui s'est réellement passé.
   Rôles visibles : le porteur · un partenaire qui a annoncé où il va · un autre partenaire · l'adversaire le plus proche
   du ballon (celui qui presse, en général) · un autre adversaire. On ne lit jamais les intentions de l'adversaire. */
(function () {
  const PF = (typeof window !== 'undefined' ? window : global).PF, E = PF.engine;
  const F = { W: 650, H: 290, PR: 15, BR: 10 }, VMAX = 2.75, hyp = Math.hypot;
  const HORIZONS = [15, 30, 60];
  const CLASSES = ['porteur', 'partenaire annoncé', 'partenaire', 'adversaire au ballon', 'adversaire'];
  const FEATURES = ['sa vitesse', 'vers le ballon', 'vers sa cible annoncée', 'vers l’adversaire le plus proche', 'vers son but', 'vers le but adverse'], NF = FEATURES.length;
  const DATA = /*POIDS*/ {"W":{"porteur":[[0.72,0.154,0.0981,-0.0394,0.023,0.018],[0.2705,0.4698,0.1381,-0.0811,0.0504,0.0413],[-0.4902,1.133,0.1619,-0.1592,0.1073,0.0933]],"partenaire annoncé":[[0.7635,0.0171,0.1753,-0.0081,0.0132,0.0143],[0.576,0.0421,0.2779,-0.0073,0.0131,0.0102],[0.4024,0.0822,0.3299,0.0074,0.0226,0.0115]],"partenaire":[[0.9528,0.048,0,0.0005,0.0477,0.0265],[0.8441,0.0934,0,-0.0048,0.0821,0.0476],[0.674,0.1401,0,-0.0194,0.1322,0.0926]],"adversaire au ballon":[[0.8765,0.1102,0,-0.029,0.0299,0.024],[0.6745,0.2524,0,-0.0504,0.0525,0.0456],[0.4912,0.3781,0,-0.0419,0.1111,0.1042]],"adversaire":[[0.9898,0.015,0,0.0021,0.0349,0.0325],[0.9029,0.0358,0,0.0011,0.0637,0.0568],[0.727,0.0726,0,-0.0023,0.1093,0.0944]]},"matchs":12,"exemples":589680,"erreur":{"30":14.8,"60":41.6}} /*FIN*/;

  // Photo du terrain : positions, vitesses, ballon, porteur, et pour chaque joueur ce qu'il a annoncé (lu seulement pour ses partenaires)
  function snapshot(m) {
    const b = m.ball, brains = (m.ai && m.ai.brains) || [];
    const players = m.players.map((q, i) => {
      const br = brains[i] && brains[i].p === q ? brains[i] : brains.find((x) => x && x.p === q), a = br && br.action;
      let tg = null;
      if (a) { if (a.spot) tg = { x: a.spot.x, y: a.spot.y }; else if (a.type === 'dribble' && a.dir) tg = { x: q.x + a.dir.x * 200, y: q.y + a.dir.y * 200 }; else if (a.T && a.T.x != null) tg = { x: a.T.x, y: a.T.y }; }
      return { i, x: q.x, y: q.y, vx: q.vx, vy: q.vy, team: q.team, keeper: q.slot === 0, tg };
    });
    let carrier = null, bd = 45;
    for (const q of players) { const d = hyp(q.x - b.x, q.y - b.y); if (d < bd && (!m.lastTouch || m.lastTouch.team === q.team)) { bd = d; carrier = q.i; } }
    return { players, ball: { x: b.x, y: b.y, vx: b.vx, vy: b.vy }, carrier };
  }
  const toward = (q, X, cap) => { const dx = X.x - q.x, dy = X.y - q.y, d = hyp(dx, dy); if (d < 1e-6) return [0, 0]; const k = Math.min(d, cap) / d; return [dx * k, dy * k]; };
  // Ce que voit l'équipe `view` du joueur q, pour l'horizon T : son rôle visible et les traits (vecteurs) à mélanger
  // ballAt (facultatif) : « et si le ballon était LÀ dans T images ? » — pour prévoir la réaction à une conduite envisagée
  function features(S, q, view, T, ballAt) {
    const same = q.team === view, cap = VMAX * T, c = S.carrier != null ? S.players[S.carrier] : null;
    const ballT = ballAt ? ballAt : c ? { x: S.ball.x + c.vx * T * 0.8, y: S.ball.y + c.vy * T * 0.8 } : E.predictBall(S.ball.x, S.ball.y, S.ball.vx, S.ball.vy, T);
    let cls;
    if (c && q.i === c.i) cls = 'porteur';
    else if (same) cls = q.tg ? 'partenaire annoncé' : 'partenaire';
    else { let best = q, bd = 1e9; for (const o of S.players) if (o.team === q.team && !o.keeper) { const d = hyp(o.x - ballT.x, o.y - ballT.y); if (d < bd) { bd = d; best = o; } } cls = best === q ? 'adversaire au ballon' : 'adversaire'; }
    let near = null, nd = 1e9; for (const o of S.players) if (o.team !== q.team && !o.keeper) { const d = hyp(o.x - q.x, o.y - q.y); if (d < nd) { nd = d; near = o; } }
    const s = q.team === 0 ? 1 : -1;
    return { cls, f: [[q.vx * T, q.vy * T], toward(q, ballT, cap), same && q.tg ? toward(q, q.tg, cap) : [0, 0], near ? toward(q, near, cap) : [0, 0], toward(q, { x: -s * F.W, y: 0 }, cap), toward(q, { x: s * F.W, y: 0 }, cap)] };
  }
  // Positions prévues dans T images (T parmi HORIZONS, sinon l'horizon le plus proche), vues par l'équipe `view`
  function forecast(m, view, T, S, ballAt) {
    S = S || snapshot(m);
    let hi = 0; HORIZONS.forEach((h, k) => { if (Math.abs(h - T) < Math.abs(HORIZONS[hi] - T)) hi = k; });
    const Th = HORIZONS[hi];
    return S.players.map((q) => {
      let dx = q.vx * Math.min(T, 12), dy = q.vy * Math.min(T, 12), cls = 'gardien';
      if (!q.keeper) {
        const ft = features(S, q, view, Th, ballAt), w = DATA && DATA.W[ft.cls] && DATA.W[ft.cls][hi]; cls = ft.cls;
        if (w) { dx = 0; dy = 0; for (let k = 0; k < NF; k++) { dx += w[k] * ft.f[k][0]; dy += w[k] * ft.f[k][1]; } dx *= T / Th; dy *= T / Th; }
        else { dx = q.vx * T; dy = q.vy * T; }
      }
      return { i: q.i, team: q.team, cls, x0: q.x, y0: q.y, x: Math.max(-F.W, Math.min(F.W, q.x + dx)), y: Math.max(-F.H, Math.min(F.H, q.y + dy)) };
    });
  }
  PF.prevoir = { HORIZONS, CLASSES, FEATURES, NF, snapshot, features, forecast, data: DATA };
})();
