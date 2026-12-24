/* Le gardien écrit, joué avec les cinq touches (19 décembre 2026). Même placement que le gardien d'avant le 13 décembre (keeperSmart dans js/ai.js, niveau 100) :
   (1) il lit le tir : si le ballon file vers son but (plus de 2,2 px par image), il va couper la trajectoire au premier point où il peut être avant le ballon,
       sinon là où le ballon passera à sa hauteur, à pleine vitesse ;
   (2) sinon il se place sur la bissectrice de l'angle ballon → poteaux et sort d'autant plus que le ballon est près (22 à 70 px de sa ligne).
   Il ne frappe pas : un ballon qu'il touche est un tir arrêté. Seul changement : il se déplace avec les touches haut, bas, gauche, droite, dosées. */
(function () {
  const PF = window.PF, hyp = Math.hypot, R = { shotV: 2.2, lead: 2, wide: 30, out: 70, inn: 22, near: 160, far: 420 };
  const reach = (F, e, x, y) => { const dx = x - e.x, dy = y - e.y, d = hyp(dx, dy), vm = 2.75; if (d < 1) return 0; const va = (e.vx * dx + e.vy * dy) / d; return Math.max(0, d - F.PR - F.BR) / vm + 12 * (1 - Math.max(-1, Math.min(1, va / vm))); };
  // où il veut être ; s = +1 s'il garde le but de droite
  function place(m, g, s) { const E = PF.engine, F = E.format ? (PF.F || E.format()) : PF.F, gx = s * F.W, b = m.ball, bs = hyp(b.vx, b.vy), GY = F.GY, k = -s;
    if (bs > R.shotV && b.vx * s > 0.5) { let hit = null, first = null, level = null;
      for (let t = 1; t <= 150; t++) { const q = E.predictBall(b.x, b.y, b.vx, b.vy, t), ahead = (q.x - gx) * k;
        if (!level && ahead <= (g.x - gx) * k) level = { x: q.x, y: q.y };
        if (!first && ahead > 8 && reach(F, g, q.x, q.y) <= t - R.lead) first = { x: q.x, y: q.y };
        if (ahead <= 0) { hit = { y: q.y }; break; }
        if (hyp(q.x - b.x, q.y - b.y) < 0.5 * t * 0.2) break; }
      if (hit && Math.abs(hit.y) < GY + R.wide) { const T = first || level || { x: gx + k * 12, y: hit.y }; return { x: gx + k * Math.max(10, (T.x - gx) * k), y: Math.max(-GY - 10, Math.min(GY + 10, T.y)), full: true }; } }
    const bp = E.predictBall(b.x, b.y, b.vx, b.vy, 14), bx = Math.max(6, (bp.x - gx) * k), by = bp.y, d1 = hyp(bx, by - GY), d2 = hyp(bx, by + GY), fy = (GY * d2 - GY * d1) / (d1 + d2);
    const d = hyp(bx, by - fy), out = Math.min(R.out, Math.max(R.inn, R.out * (1 - (d - R.near) / R.far)), d * 0.5), ux = bx / d, uy = (by - fy) / d;
    return { x: gx + k * Math.max(12, ux * out), y: Math.max(-GY + 4, Math.min(GY - 4, fy + uy * out)) }; }
  function touches(m, g, s) { const T = place(m, g, s), dx = T.x - g.x, dy = T.y - g.y, d = hyp(dx, dy); if (d < 1) return [0, 0, 0, 0, 0]; const f = (T.full ? 1 : Math.min(1, d / 10)) * PF.gardien.force, ux = dx / d * f, uy = dy / d * f; return [Math.max(-uy, 0), Math.max(uy, 0), Math.max(-ux, 0), Math.max(ux, 0), 0]; }
  // le défenseur écrit : il court, à pleine vitesse, vers l'endroit où il peut prendre le ballon le plus tôt. Il ne frappe pas : un ballon qu'il touche est pris
  function defend(m, q) { const E = PF.engine, F = PF.F, b = m.ball; let T = { x: b.x, y: b.y }; for (let t = 1; t <= 90; t += 2) { const z = E.predictBall(b.x, b.y, b.vx, b.vy, t); T = z; if (reach(F, q, z.x, z.y) <= t) break; }
    const dx = T.x - q.x, dy = T.y - q.y, d = hyp(dx, dy) || 1, f = PF.gardien.forceDef, ux = dx / d * f, uy = dy / d * f; return [Math.max(-uy, 0), Math.max(uy, 0), Math.max(-ux, 0), Math.max(ux, 0), 0]; }
  // Deux autres défenseurs écrits (23 décembre 2026), pour que le réseau de décision n'apprenne pas à battre un seul comportement. À moins de 70 px du ballon, ils l'attaquent comme le premier.
  //   recule : il se tient entre le ballon et le but, à 90 px du ballon au plus ; ligne : il se tient au milieu de la ligne de passe entre le ballon et l'attaquant le plus proche du ballon après le porteur
  function vers(q, x, y) { const dx = x - q.x, dy = y - q.y, d = hyp(dx, dy) || 1, f = Math.min(1, d / 10) * PF.gardien.forceDef, ux = dx / d * f, uy = dy / d * f; return [Math.max(-uy, 0), Math.max(uy, 0), Math.max(-ux, 0), Math.max(ux, 0), 0]; }
  const NORMAL = { rayon: 70, recul: 90, part: 0.5 };   // réglages des deux défenseurs ci-dessous : distance à laquelle ils attaquent le ballon, recul devant le ballon, place sur la ligne de passe (0 : au ballon, 1 : au partenaire)
  const pres = (m, q) => hyp(m.ball.x - q.x, m.ball.y - q.y) < PF.gardien.reglage.rayon;
  function recule(m, q) { if (pres(m, q)) return defend(m, q); const b = m.ball, W = PF.F.W, l = hyp(W - b.x, b.y) || 1, e = Math.min(PF.gardien.reglage.recul, l / 2); return vers(q, b.x + (W - b.x) / l * e, b.y - b.y / l * e); }
  function ligne(m, q) { if (pres(m, q)) return defend(m, q); const b = m.ball, L = m.players.filter((z) => z.team !== q.team).sort((a, o) => hyp(a.x - b.x, a.y - b.y) - hyp(o.x - b.x, o.y - b.y)), p = L[1]; const u = PF.gardien.reglage.part; return vers(q, b.x + (p.x - b.x) * u, b.y + (p.y - b.y) * u); }
  PF.gardien = { NORMAL, reglage: NORMAL, styles: { fonce: defend, recule, ligne }, place, touches, defend, R, force: 1, forceDef: 1 };   // force : part de sa vitesse qu'il a le droit d'utiliser ; 1 partout, sauf au début de l'entraînement (outils/conduite/ppo.js, GK_DEPART)
})();
