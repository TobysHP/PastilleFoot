/* Dessin du terrain, des joueurs et des couches de debug. */
(function () {
  const PF = window.PF, F = PF.F;
  const COL = ['#e5584a', '#4c7fe6'], COL_D = ['#f2a196', '#9dbaf2'];
  let VW = F.W + F.GD + 34, VH = F.H + 44;                       // suit la taille du terrain (elle peut changer : voir PF.terrain)
  const sync = () => { VW = F.W + F.GD + 34; VH = F.H + 44; };

  function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }

  function field(ctx) {
    sync();
    ctx.fillStyle = '#5c8749'; ctx.fillRect(-VW, -VH, 2 * VW, 2 * VH);
    const sw = (2 * F.W) / 14;
    for (let i = 0; i < 14; i++) if (i % 2) { ctx.fillStyle = '#64904f'; ctx.fillRect(-F.W + i * sw, -F.H, sw, 2 * F.H); }
    ctx.strokeStyle = '#e8f0e2'; ctx.lineWidth = 3;
    ctx.strokeRect(-F.W, -F.H, 2 * F.W, 2 * F.H);
    ctx.beginPath(); ctx.moveTo(0, -F.H); ctx.lineTo(0, F.H); ctx.stroke();
    circle(ctx, 0, 0, F.CR); ctx.stroke();
    for (const s of [-1, 1]) {           // surfaces décoratives
      ctx.strokeRect(s < 0 ? -F.W : F.W - 140, -200, 140, 400);
      ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(s < 0 ? -F.W - F.GD : F.W, -F.GY, F.GD, 2 * F.GY);
      ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.lineWidth = 1;
      for (let y = -F.GY + 8; y < F.GY; y += 10) { ctx.beginPath(); ctx.moveTo(s * F.W, y); ctx.lineTo(s * (F.W + F.GD), y); ctx.stroke(); }
      ctx.strokeStyle = '#1d241a'; ctx.lineWidth = 3; ctx.beginPath();
      ctx.moveTo(s * F.W, -F.GY); ctx.lineTo(s * (F.W + F.GD), -F.GY); ctx.lineTo(s * (F.W + F.GD), F.GY); ctx.lineTo(s * F.W, F.GY); ctx.stroke();
      ctx.strokeStyle = '#e8f0e2'; ctx.lineWidth = 3;
    }
    ctx.fillStyle = '#e8f0e2'; circle(ctx, 0, 0, 3); ctx.fill();
  }

  function draw(ctx, m, ui) {
    sync();
    const { scale, dpr } = ui;
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, VW * scale * dpr, VH * scale * dpr);
    field(ctx);
    if (m.kickoff && m.phase === 'play') { ctx.fillStyle = m.kickTeam === 0 ? 'rgba(229,88,74,.15)' : 'rgba(76,127,230,.15)'; circle(ctx, 0, 0, F.CR); ctx.fill(); }
    for (const q of m.posts) { ctx.fillStyle = q.x < 0 ? COL[0] : COL[1]; circle(ctx, q.x, q.y, q.r); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#111'; ctx.stroke(); }

    const brains = m.ai ? m.ai.brains : [];
    if (ui.valueMap && PF.overlay) PF.overlay.drawMaps(ctx, m, ui.valueMap, brains, ui.selected);
    const sel = brains.find((b) => b.p.id === ui.selected);

    // Couche « perception » du joueur sélectionné : angle mort + ce qu'il croit voir
    if (ui.perception && sel && sel.view) {
      const v = sel.view, p = sel.p, A = p.prof.attr.vision / 100;
      if (A < 0.6) {
        let fx = p.vx, fy = p.vy; if (Math.hypot(fx, fy) < 0.3) { fx = v.ball.x - p.x; fy = v.ball.y - p.y; }
        const fa = Math.atan2(fy, fx), half = (100 + A * 130) * Math.PI / 180;
        ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.moveTo(p.x, p.y);
        ctx.arc(p.x, p.y, 1400, fa + half, fa - half + Math.PI * 2); ctx.closePath(); ctx.fill();
      }
      ctx.setLineDash([4, 4]); ctx.lineWidth = 2;
      for (const e of v.mates.concat(v.opps)) {
        if (!e.seen) continue;
        ctx.strokeStyle = COL_D[e.q.team]; circle(ctx, e.x, e.y, F.PR); ctx.stroke();
      }
      ctx.strokeStyle = '#ffffff'; circle(ctx, v.ball.x, v.ball.y, F.BR); ctx.stroke();
      ctx.setLineDash([]);
    }

    // Positions de référence demandées par le coach (équipe du joueur sélectionné)
    if (ui.intents && sel && m.coach && PF.coach && m.ai) for (const br of brains) {
      if (br.p.team !== sel.p.team || br.p.slot === 0 || !br.view) continue;
      const a = PF.coach.anchor(m, br.p, br.view, m.ai.teams[br.p.team].phase);
      ctx.strokeStyle = COL_D[br.p.team]; ctx.lineWidth = 2; ctx.globalAlpha = 0.8;
      ctx.beginPath(); ctx.moveTo(a.x - 6, a.y - 6); ctx.lineTo(a.x + 6, a.y + 6); ctx.moveTo(a.x + 6, a.y - 6); ctx.lineTo(a.x - 6, a.y + 6); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // Aides à la décision : couche commune (même dessin que dans les exercices)
    if (ui.intents && m.phase === 'play' && PF.overlay) PF.overlay.draw(ctx, m, brains, { sel: ui.selected, only: ui.only });

    const shadow = (d) => { ctx.fillStyle = 'rgba(0,0,0,.22)'; circle(ctx, d.x + 3, d.y + 4, d.r); ctx.fill(); };
    for (const p of m.players) shadow(p); shadow(m.ball);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const p of m.players) {
      if (p.id === ui.selected) { ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 3; circle(ctx, p.x, p.y, p.r + 6); ctx.stroke(); }
      ctx.fillStyle = COL[p.team]; circle(ctx, p.x, p.y, p.r); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.18)'; circle(ctx, p.x - 4, p.y - 5, p.r * 0.55); ctx.fill();
      ctx.lineWidth = p.kicking ? 3 : 2; ctx.strokeStyle = p.kicking ? '#fff' : '#111'; circle(ctx, p.x, p.y, p.r); ctx.stroke();
      if (p.slot === 0) { ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,.85)'; circle(ctx, p.x, p.y, p.r - 4); ctx.stroke(); }
      ctx.fillStyle = '#fff'; ctx.font = '700 12px Rubik, sans-serif'; ctx.fillText(p.prof.name[0], p.x, p.y + 1);
      ctx.font = '600 11px Rubik, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,.92)';
      ctx.fillText(p.prof.name, p.x, p.y + p.r + 11);
      if (ui.intents && m.ai && m.phase === 'play') {
        const br = brains[p.id];
        if (br && br.action) {
          ctx.font = '600 10.5px Rubik, sans-serif'; ctx.fillStyle = '#ffe9a8';
          ctx.fillText(br.action.label, p.x, p.y - p.r - 9);
        }
      }
    }
    ctx.fillStyle = '#fff'; circle(ctx, m.ball.x, m.ball.y, m.ball.r); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#111'; ctx.stroke();

    if (ui.banner && ui.banner.t > 0) {
      ctx.globalAlpha = Math.min(1, ui.banner.t / 20);
      ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(-VW, -42, 2 * VW, 84);
      ctx.font = '900 44px Rubik, sans-serif'; ctx.lineWidth = 5; ctx.strokeStyle = '#111'; ctx.fillStyle = ui.banner.color;
      ctx.strokeText(ui.banner.text, 0, -6); ctx.fillText(ui.banner.text, 0, -6);
      ctx.font = '600 15px Rubik, sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(ui.banner.sub, 0, 26);
      ctx.globalAlpha = 1;
    }
  }

  PF.render = { draw, field, get VW() { return F.W + F.GD + 34; }, get VH() { return F.H + 44; }, COL };
})();
