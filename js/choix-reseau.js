/* Le réseau de décision (23 décembre 2026) : à deux contre un défenseur et un gardien, il choisit le geste du porteur et la course du partenaire. Aucune simulation : il ne voit que les positions et les vitesses du moment.
   55 options = 5 courses du partenaire (sur place, ou 4 directions) × [finir, passer (réseau du labo), passer (réseau sous pression), conduire dans 8 directions]. Il donne une note à chacune, on prend la meilleure.
   Appris par outils/decision/eleve.py sur les notes de la simulation (outils/decision/duo.js). Une symétrie : haut-bas (le ballon est toujours vu dans la moitié du bas) ; l'option choisie est retournée de même. */
(function () {
  const PF = window.PF, hyp = Math.hypot, c5 = (v) => (v > 5 ? 5 : v < -5 ? -5 : v);
  function vue(m, c) { const F = PF.F, b = m.ball, s = b.y < 0 ? -1 : 1, bx = b.x, by = s * b.y, X = [(F.W - bx) / 300, by / 200, b.vx / 3, s * b.vy / 3], J = [];
    for (const q of [m.players[c], m.players[1 - c], m.players[2], m.players[3]]) { const x = q.x, y = s * q.y, dx = x - bx, dy = y - by; J.push([x, y]); X.push(dx / 200, dy / 200, hyp(dx, dy) / 200, q.vx / 3, s * q.vy / 3, (F.W - x) / 300, y / 200); }
    X.push(m.players[c].lock ? 1 : 0);
    const seg = (ax, ay, cx, cy, q) => { let ux = cx - ax, uy = cy - ay; const l = hyp(ux, uy) + 1e-3; ux /= l; uy /= l; const ex = q[0] - ax, ey = q[1] - ay; X.push((ex * ux + ey * uy) / 200, (ux * ey - uy * ex) / 100); }, [, O, K, Q] = J;
    seg(bx, by, O[0], O[1], Q); seg(bx, by, F.W, 0, Q); seg(O[0], O[1], F.W, 0, Q); seg(bx, by, F.W, 0, K); seg(O[0], O[1], F.W, 0, K); X.push(hyp(O[0] - Q[0], O[1] - Q[1]) / 200);
    return { s, x: X.map(c5) }; }
  function calcul(N, x) { for (let l = 0; l < N.couches.length; l++) { const [w, b] = N.couches[l], k = x.length, y = new Array(b.length); for (let i = 0; i < b.length; i++) { let v = b[i]; for (let j = 0, o = i * k; j < k; j++) v += w[o + j] * x[j]; y[i] = l < N.couches.length - 1 ? Math.tanh(v) : v; } x = y; } return x; }
  const COURSE = [0, 1, 3, 2, 4], retourne = (k) => { const a = Math.floor(k / 11), g = k % 11; return COURSE[a] * 11 + (g < 3 ? g : 3 + (8 - (g - 3)) % 8); };
  // numéro de l'option choisie (0 à 54), dans le repère du terrain
  function choisit(N, m, c) { const u = vue(m, c), o = calcul(N, u.x); let k = 0; for (let i = 1; i < 55; i++) if (o[i] > o[k]) k = i; return { k: u.s < 0 ? retourne(k) : k, note: 1 / (1 + Math.exp(-o[k])) }; }
  PF.choix = { vue, calcul, choisit, retourne };
})();
