/* Geste appris : « amener le ballon vers un point B » (13 décembre 2026). Un petit réseau choisit, toutes les 3 images, les commandes du moteur :
   une course (8 directions ou rien) et une façon de toucher le ballon (contact simple, amorti, contact orienté vers B avec une poussée de 2 ou
   3 px par image, frappe dosée à 35 ou 60 %). Ce sont les mêmes commandes et les mêmes limites que celles des gestes écrits (amorti 1, qualité 0,9945).
   Il voit, dans le repère dont l'axe va du ballon vers B : sa vitesse, le ballon par rapport à elle, la vitesse du ballon, si sa frappe est
   bloquée (touche à relâcher), et la distance du ballon à B. Il ne voit ni les bords du terrain ni les autres joueuses.
   Chaque sortie note une touche ; elle prend la mieux notée.
   Appris sur l'exercice du labo « De A à B » (condAB dans js/drills4.js) avec outils/reseau/geste-ab.js et train-geste-ab.py.
   Poids : js/geste-vers-poids.js. Il ne joue que dans cet exercice, quand on le demande ; le réseau de décision ne s'en sert pas.

   ÉTAT AU 13 DÉCEMBRE 2026 : PREMIER ESSAI, PAS AU NIVEAU. Les poids chargés notent une touche par ce que vaudrait la situation d'arrivée si le
   geste écrit finissait le trajet (1 = arrivée, 0 = ballon perdu, 1,5 % de moins par décision avant l'arrivée). Sur 1 167 trajets jamais vus,
   il arrive 739 fois (le geste écrit 1 156) et met 47 % d'images en plus ; il est plus rapide sur les points proches à 30–90° quand elle est
   lancée (20 images contre 132). Détail des essais : claude/journal-2026-12-13.md. */
(function () {
  const PF = window.PF, NM = 9, NK = 6, NA = NM * NK, NO = 8, REP = 3; let NET = PF.gesteVersNet || null;
  const fwdN = (N, x) => { for (let l = 0; l < N.L.length; l++) { const Wl = N.L[l].W, B = N.L[l].b, o = new Array(B.length); for (let j = 0; j < B.length; j++) { let s = B[j]; const w = Wl[j]; for (let i = 0; i < x.length; i++) s += w[i] * x[i]; o[j] = l < N.L.length - 1 && s < 0 ? 0 : s; } x = o; } return x; };
  const axe = (b, B) => Math.atan2(B.y - b.y, B.x - b.x);
  // ce qu'elle voit : 8 nombres, dans le repère dont l'axe va du ballon vers B
  const obs = (p, b, B) => { const th = axe(b, B), c = Math.cos(th), s = Math.sin(th), r = (x, y, k) => [(x * c + y * s) / k, (-x * s + y * c) / k];
    return [...r(p.vx, p.vy, 3), ...r(b.x - p.x, b.y - p.y, 30), ...r(b.vx, b.vy, 3), p.lock ? 1 : 0, Math.min(450, Math.hypot(B.x - b.x, B.y - b.y)) / 150]; };
  // la touche n° act (course act % 9, façon de toucher act / 9), pour un axe ballon → B d'angle th
  function touche(act, th) { const mv = act % NM, k = Math.floor(act / NM), an = th + mv * Math.PI / 4, o = { dx: mv === 8 ? 0 : Math.cos(an), dy: mv === 8 ? 0 : Math.sin(an), k: false, power: 1, ctrl: 0 };
    if (k === 1) o.ctrl = 1; else if (k === 2 || k === 3) { o.ctrl = 1; o.orient = { x: Math.cos(th), y: Math.sin(th) }; o.orientQ = 0.9945; o.orientS = k === 2 ? 2 : 3; } else if (k >= 4) { o.k = true; o.power = k === 4 ? 0.35 : 0.6; }
    return o; }
  const NOMS = ['contact simple', 'contact amorti', 'contact orienté, poussée 2', 'contact orienté, poussée 3', 'frappe à 35 %', 'frappe à 60 %'];
  const charge = () => NET || (NET = PF.gesteVersNet || null);
  const meilleure = (q) => { let b = 0; for (let i = 1; i < q.length; i++) if (q[i] > q[b]) b = i; return b; };
  // les commandes de cette image pour la joueuse du cerveau br, qui doit amener le ballon en a.T ; null = « le geste écrit joue cette décision »
  // Réseau à 55 sorties : la 55e note « laisser faire le geste écrit ». Une touche n'est prise que si sa note dépasse celle-là de plus de MARGE.
  let MARGE = 0.02; const sig = (z) => 1 / (1 + Math.exp(-z));
  function out(m, br, a) {
    const g = br.gv; if (g && g.x === a.T.x && g.y === a.T.y && m.tick > g.t && m.tick < g.t + REP) return g.inp;       // une décision est tenue 3 images
    const N = charge(), th = axe(m.ball, a.T), q = fwdN(N, obs(br.p, m.ball, a.T)); let act = 0; for (let i = 1; i < NA; i++) if (q[i] > q[act]) act = i;
    const ecrit = q.length > NA && sig(q[act]) <= sig(q[NA]) + MARGE;
    if (ecrit && (!g || !g.ecrit)) br.mpcPlan = null;          // le geste écrit reprend la main : il repart de la situation présente
    br.gv = { t: m.tick, x: a.T.x, y: a.T.y, act: ecrit ? NA : act, ecrit, q, inp: ecrit ? null : touche(act, th) }; return br.gv.inp;
  }
  PF.gesteVers = { get MARGE() { return MARGE; }, setMarge: (x) => { MARGE = x; }, out, obs, touche, axe, fwd: (x) => fwdN(charge(), x), fwdN, meilleure, NOMS, NM, NK, NA, NO, REP, pret: () => !!charge(), load: (n) => { NET = n; } };
})();
