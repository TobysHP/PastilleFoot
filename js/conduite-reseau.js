/* Le réseau de conduite (palier 1 de la conduite apprise, 13 décembre 2026). Il amène le ballon vers un point B avec les cinq touches du jeu.
   Sortie : cinq nombres de 0 à 1, l'intensité de haut, bas, gauche, droite, frappe. Une décision par image. Aucune règle de comportement.
   Ce qu'il voit, 18 nombres : sa vitesse (2), le ballon par rapport à elle (2, jusqu'à 420 px depuis le palier 3), la vitesse du ballon (2), le point B par rapport au ballon (2),
   la distance aux quatre bords (4, plafonnée à 300 px), la défenseuse par rapport à elle, sa vitesse et sa présence (5, à zéro s'il n'y en a pas),
   frappe à relâcher ou non (1).
   Symétrie du terrain : on retourne la situation (gauche/droite, haut/bas, puis échange des deux axes) pour que B soit toujours « à droite, un peu
   en bas ». Le réseau n'apprend donc qu'un huitième des directions ; ses touches sont retournées dans l'autre sens avant d'être jouées.
   Réseau : 18 entrées, deux couches (tanh), 5 sorties (sigmoïde). Poids : js/conduite-poids.js, trouvés par outils/conduite/es.js. */
(function () {
  const PF = window.PF, NI = 18, NO = 5; let NET = PF.conduiteNet || null;
  const nPoids = (T) => { let n = 0; for (let l = 1; l < T.length; l++) n += T[l] * (T[l - 1] + 1); return n; };
  // les 18 nombres vus, dans la situation retournée ; renvoie aussi comment elle a été retournée (sx, sy, sw)
  function vue(m, p, B, def) {
    const F = PF.F, b = m.ball, dx = B.x - b.x, dy = B.y - b.y, sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1;
    const v = [sx * p.vx, sy * p.vy, sx * (b.x - p.x), sy * (b.y - p.y), sx * b.vx, sy * b.vy, sx * dx, sy * dy];
    const w = [sx > 0 ? F.W - p.x : p.x + F.W, sx > 0 ? p.x + F.W : F.W - p.x, sy > 0 ? F.H - p.y : p.y + F.H, sy > 0 ? p.y + F.H : F.H - p.y];
    const e = def ? [sx * (def.x - p.x), sy * (def.y - p.y), sx * def.vx, sy * def.vy, 1] : [0, 0, 0, 0, 0], sw = v[7] > v[6];
    if (sw) { for (const i of [0, 2, 4, 6]) { const t = v[i]; v[i] = v[i + 1]; v[i + 1] = t; } let t = w[0]; w[0] = w[2]; w[2] = t; t = w[1]; w[1] = w[3]; w[3] = t; t = e[0]; e[0] = e[1]; e[1] = t; t = e[2]; e[2] = e[3]; e[3] = t; }
    const c3 = (x) => (x > 3 ? 3 : x < -3 ? -3 : x), c14 = (x) => (x > 14 ? 14 : x < -14 ? -14 : x), m3 = (x) => (x < 0 ? 0 : x > 300 ? 1 : x / 300);
    return { sx, sy, sw, x: [v[0] / 3, v[1] / 3, c14(v[2] / 30), c14(v[3] / 30), v[4] / 3, v[5] / 3, c3(v[6] / 150), c3(v[7] / 150), m3(w[0]), m3(w[1]), m3(w[2]), m3(w[3]), c3(e[0] / 150), c3(e[1] / 150), e[2] / 3, e[3] / 3, e[4], p.lock ? 1 : 0] };
  }
  // le calcul du réseau : th = tous les poids à la suite, T = tailles des couches
  function calcul(th, T, x) {
    let o = 0;
    for (let l = 1; l < T.length; l++) { const n = T[l], k = T[l - 1], y = new Array(n), der = l === T.length - 1;
      for (let j = 0; j < n; j++) { let s = th[o + k]; for (let i = 0; i < k; i++) s += th[o + i] * x[i]; o += k + 1; y[j] = der ? 1 / (1 + Math.exp(-s)) : Math.tanh(s); }
      x = y; }
    return x;
  }
  // les cinq touches à jouer : [haut, bas, gauche, droite, frappe]
  function touchesAvec(th, T, m, p, B, def) {
    const u = vue(m, p, B, def), o = calcul(th, T, u.x); let H = o[0], Bs = o[1], G = o[2], D = o[3];
    if (u.sw) { const h = H, b = Bs; H = G; Bs = D; G = h; D = b; }
    if (u.sx < 0) { const t = G; G = D; D = t; } if (u.sy < 0) { const t = H; H = Bs; Bs = t; }
    return [H, Bs, G, D, o[4]];
  }
  const charge = () => NET || (NET = PF.conduiteNet || null);
  PF.conduite = { NI, NO, vue, calcul, nPoids, touchesAvec, pret: () => !!charge(), load: (n) => { NET = n; }, meta: () => (charge() || {}).meta,
    touches: (m, p, B, def) => { const N = charge(); return touchesAvec(N.theta, N.tailles, m, p, B, def); } };
})();
