/* Le réseau de finition (21 décembre 2026) : marquer face à un gardien qui lit les tirs, où que le ballon entre. Mêmes cinq touches que les autres gestes.
   À part du réseau de tir (js/tir-reseau.js), qui envoie le ballon à un point donné : ici c'est le geste qui trouve son point, d'après ce que fait le gardien.
   Le but attaqué est à droite. Une seule symétrie : haut-bas (le ballon est toujours vu dans la moitié du bas) ; les touches haut et bas sont échangées de même.
   Il voit 27 nombres : sa vitesse, le ballon vu de lui, la vitesse du ballon, le but vu du ballon, le gardien vu du ballon, le gardien par rapport à son but, la vitesse du gardien,
   les lignes, l'axe joueur → ballon et l'endroit où cet axe coupe la ligne de but, frappe à relâcher, gardien présent, puis un défenseur : sa position vue du ballon, sa vitesse, sa présence (zéro s'il n'y en a pas). Poids : js/finition-poids.js, trouvés par outils/conduite/ppo.js. */
(function () {
  const PF = window.PF, NI = 27, NO = 5; let NET = PF.finitionNet || null; const c = (x, k) => (x > k ? k : x < -k ? -k : x);
  function vue(m, p, Q, g, q) {
    const F = PF.F, b = m.ball, sy = b.y < 0 ? -1 : 1, bx = b.x - p.x, by = sy * (b.y - p.y), l = Math.hypot(bx, by) || 1, ux = bx / l, uy = by / l, db = F.W - b.x, hit = ux > 0.05 ? c((sy * b.y + db * uy / ux) / F.GY, 3) : 3 * (uy < 0 ? -1 : 1);
    return { sx: 1, sy, sw: false, x: [p.vx / 3, sy * p.vy / 3, c(bx / 30, 14), c(by / 30, 14), b.vx / 3, sy * b.vy / 3, c(db / 200, 5), sy * b.y / F.GY,
      g ? c((g.x - b.x) / 100, 5) : 0, g ? c(sy * (g.y - b.y) / 100, 5) : 0, g ? c((F.W - g.x) / 70, 3) : 0, g ? c(sy * g.y / F.GY, 3) : 0, g ? g.vx / 3 : 0, g ? sy * g.vy / 3 : 0,
      c((F.W - p.x) / 200, 2), c((F.H - sy * p.y) / 200, 2), c((F.H + sy * p.y) / 200, 2), ux, uy, hit, p.lock ? 1 : 0, g ? 1 : 0,
      q ? c((q.x - b.x) / 100, 5) : 0, q ? c(sy * (q.y - b.y) / 100, 5) : 0, q ? q.vx / 3 : 0, q ? sy * q.vy / 3 : 0, q ? 1 : 0] };
  }
  function touchesAvec(th, T, m, p, Q, g, q) { const u = vue(m, p, Q, g, q), o = PF.conduite.calcul(th, T, u.x); return u.sy < 0 ? [o[1], o[0], o[2], o[3], o[4]] : [o[0], o[1], o[2], o[3], o[4]]; }
  const charge = () => NET || (NET = PF.finitionNet || null);
  PF.finition = { NI, NO, vue, nPoids: PF.passe.nPoids, touchesAvec, pret: () => !!charge(), load: (n) => { NET = n; }, meta: () => (charge() || {}).meta,
    touches: (m, p, Q, g, q) => { const N = charge(); return touchesAvec(N.theta, N.tailles, m, p, Q, g, q); } };
})();
