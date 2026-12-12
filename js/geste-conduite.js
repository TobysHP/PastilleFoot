/* Geste appris : « amener le ballon dans une direction ». Un petit réseau choisit, toutes les 3 images, les commandes du moteur :
   une course (8 directions ou rien) et une façon de toucher le ballon (contact simple, amorti, contact orienté vers la direction demandée
   avec une poussée de 2 ou 3 px par image, frappe dosée à 35 ou 60 %). Mêmes limites que les gestes écrits (amorti 1, qualité 0,9945).
   Il voit sa vitesse, le ballon par rapport à elle et la vitesse du ballon, dans le repère de la direction demandée.
   Appris sur l'exercice du geste (outils/reseau/geste-conduite.js) : départ quelconque, une direction puis une autre, note = chemin gagné par
   le ballon. Il n'a pas appris les bords du terrain. Utilisé par le nouveau joueur quand netCarry est allumé (éteint par défaut) ;
   l'action s'écrit { type: 'carryNet', th: angle de la direction demandée }. Poids : js/geste-conduite-poids.js. */
(function () {
  const PF = window.PF, NM = 9, REP = 3; let NET = PF.gesteConduiteNet || null;
  const fwd = (x) => { for (let l = 0; l < NET.L.length; l++) { const Wl = NET.L[l].W, B = NET.L[l].b, o = new Array(B.length); for (let j = 0; j < B.length; j++) { let s = B[j]; const w = Wl[j]; for (let i = 0; i < x.length; i++) s += w[i] * x[i]; o[j] = l < NET.L.length - 1 && s < 0 ? 0 : s; } x = o; } return x; };
  const obs = (p, b, th) => { const c = Math.cos(th), s = Math.sin(th), r = (x, y, k) => [(x * c + y * s) / k, (-x * s + y * c) / k]; return [...r(p.vx, p.vy, 3), ...r(b.x - p.x, b.y - p.y, 30), ...r(b.vx, b.vy, 3), p.lock ? 1 : 0]; };
  function touche(act, th) { const mv = act % NM, k = Math.floor(act / NM), an = th + mv * Math.PI / 4, o = { dx: mv === 8 ? 0 : Math.cos(an), dy: mv === 8 ? 0 : Math.sin(an), k: false, power: 1, ctrl: 0 };
    if (k === 1) o.ctrl = 1; else if (k === 2 || k === 3) { o.ctrl = 1; o.orient = { x: Math.cos(th), y: Math.sin(th) }; o.orientQ = 0.9945; o.orientS = k === 2 ? 2 : 3; } else if (k >= 4) { o.k = true; o.power = k === 4 ? 0.35 : 0.6; }
    return o; }
  // les commandes de cette image pour la joueuse du cerveau br, qui exécute l'action a
  function out(m, br, a) {
    if (!NET) NET = PF.gesteConduiteNet || (typeof require === 'function' ? (require('./geste-conduite-poids.js'), PF.gesteConduiteNet) : null);
    const g = br.gc; if (g && g.th === a.th && m.tick > g.t && m.tick < g.t + REP) return g.inp;       // une touche est tenue 3 images
    const q = fwd(obs(br.p, m.ball, a.th)); let best = 0; for (let i = 1; i < q.length; i++) if (q[i] > q[best]) best = i;
    br.gc = { t: m.tick, th: a.th, inp: touche(best, a.th) }; return br.gc.inp;
  }
  PF.gesteConduite = { out, obs, touche };
})();
