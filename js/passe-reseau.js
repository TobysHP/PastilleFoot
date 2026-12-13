/* Le réseau de passe (palier 1 de la passe apprise, 13 décembre 2026). Il envoie le ballon à une partenaire avec les cinq touches du jeu.
   Sortie : cinq nombres de 0 à 1, l'intensité de haut, bas, gauche, droite, frappe. Une décision par image. Aucune règle de comportement.
   Ce qu'il voit, 20 nombres : sa vitesse (2), le ballon par rapport à elle (2), la vitesse du ballon (2), la partenaire par rapport au ballon (2, jusqu'à 600 px),
   la vitesse de la partenaire (2, à zéro tant qu'elle est immobile), la distance aux quatre bords (4, plafonnée à 300 px), une adversaire par rapport à elle,
   sa vitesse et sa présence (5, à zéro s'il n'y en a pas), frappe à relâcher ou non (1).
   Symétrie du terrain, comme pour la conduite : on retourne la situation pour que la partenaire soit toujours « à droite, un peu en bas » du ballon ;
   les touches sont retournées dans l'autre sens avant d'être jouées. Le calcul du réseau est celui de la conduite (PF.conduite.calcul).
   Réseau : 20 entrées, deux couches (tanh), 5 sorties (sigmoïde). Poids : js/passe-poids.js, trouvés par outils/conduite/es.js. */
(function () {
  const PF = window.PF, NI = 20, NO = 5; let NET = PF.passeNet || null;
  const nPoids = (T) => { let n = 0; for (let l = 1; l < T.length; l++) n += T[l] * (T[l - 1] + 1); return n; };
  // les 20 nombres vus, dans la situation retournée ; Q : la partenaire (position et vitesse)
  function vue(m, p, Q, def) {
    const F = PF.F, b = m.ball, dx = Q.x - b.x, dy = Q.y - b.y, sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1;
    const v = [sx * p.vx, sy * p.vy, sx * (b.x - p.x), sy * (b.y - p.y), sx * b.vx, sy * b.vy, sx * dx, sy * dy, sx * (Q.vx || 0), sy * (Q.vy || 0)];
    const w = [sx > 0 ? F.W - p.x : p.x + F.W, sx > 0 ? p.x + F.W : F.W - p.x, sy > 0 ? F.H - p.y : p.y + F.H, sy > 0 ? p.y + F.H : F.H - p.y];
    const e = def ? [sx * (def.x - p.x), sy * (def.y - p.y), sx * def.vx, sy * def.vy, 1] : [0, 0, 0, 0, 0], sw = v[7] > v[6];
    if (sw) { for (const i of [0, 2, 4, 6, 8]) { const t = v[i]; v[i] = v[i + 1]; v[i + 1] = t; } let t = w[0]; w[0] = w[2]; w[2] = t; t = w[1]; w[1] = w[3]; w[3] = t; t = e[0]; e[0] = e[1]; e[1] = t; t = e[2]; e[2] = e[3]; e[3] = t; }
    const c3 = (x) => (x > 3 ? 3 : x < -3 ? -3 : x), c4 = (x) => (x > 4 ? 4 : x < -4 ? -4 : x), c14 = (x) => (x > 14 ? 14 : x < -14 ? -14 : x), m3 = (x) => (x < 0 ? 0 : x > 300 ? 1 : x / 300);
    return { sx, sy, sw, x: [v[0] / 3, v[1] / 3, c14(v[2] / 30), c14(v[3] / 30), v[4] / 3, v[5] / 3, c4(v[6] / 150), c4(v[7] / 150), v[8] / 3, v[9] / 3, m3(w[0]), m3(w[1]), m3(w[2]), m3(w[3]), c3(e[0] / 150), c3(e[1] / 150), e[2] / 3, e[3] / 3, e[4], p.lock ? 1 : 0] };
  }
  // les cinq touches à jouer : [haut, bas, gauche, droite, frappe]
  function touchesAvec(th, T, m, p, Q, def) {
    const u = vue(m, p, Q, def), o = PF.conduite.calcul(th, T, u.x); let H = o[0], Bs = o[1], G = o[2], D = o[3];
    if (u.sw) { const h = H, b = Bs; H = G; Bs = D; G = h; D = b; }
    if (u.sx < 0) { const t = G; G = D; D = t; } if (u.sy < 0) { const t = H; H = Bs; Bs = t; }
    return [H, Bs, G, D, o[4]];
  }
  const charge = () => NET || (NET = PF.passeNet || null);
  PF.passe = { NI, NO, vue, nPoids, touchesAvec, pret: () => !!charge(), load: (n) => { NET = n; }, meta: () => (charge() || {}).meta,
    touches: (m, p, Q, def) => { const N = charge(); return touchesAvec(N.theta, N.tailles, m, p, Q, def); } };
})();
