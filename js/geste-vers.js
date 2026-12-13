/* Geste appris : « amener le ballon vers un point B » (13 décembre 2026). Un petit réseau choisit, toutes les 3 images, les commandes du moteur :
   une course (8 directions ou rien) et une façon de toucher le ballon (contact simple, contact amorti, frappe dosée à 35 ou 60 %) : 36 touches.
   Depuis le rebond fixe (PF.config.rebond, 13 décembre), « contact simple » et « contact amorti » font la même chose : ce menu est à refaire
   avec les cinq touches dosées (haut, bas, gauche, droite, frappe).
   Le ballon part toujours dans l'axe du contact ou de la frappe. Le « contact orienté » (pousser le ballon vers une direction choisie) n'existe
   pas dans le jeu (décision de Pierre, 13 décembre 2026, PF.config.orient) : il a été retiré du menu, qui comptait 54 touches au premier essai.
   Il voit, dans le repère dont l'axe va du ballon vers B : sa vitesse, le ballon par rapport à elle, la vitesse du ballon, si sa frappe est
   bloquée (touche à relâcher), et la distance du ballon à B. Il ne voit ni les bords du terrain ni les autres joueuses.
   Chaque sortie note une touche ; elle prend la mieux notée.
   Appris sur l'exercice du labo « De A à B » (condAB dans js/drills4.js) avec outils/reseau/geste-ab.js et train-geste-ab.py.
   Poids : js/geste-vers-poids.js. Il ne joue que dans cet exercice, quand on le demande ; le réseau de décision ne s'en sert pas.

   ÉTAT AU 13 DÉCEMBRE 2026 : AUCUN GESTE APPRIS VALABLE. Le premier essai (outils/reseau/poids/geste-vers-essai1.json, 54 sorties) utilisait le
   contact orienté dans 62 % de ses touches : il ne vaut plus rien et la page ne le charge plus. Il n'était de toute façon pas au niveau du
   geste écrit (739 arrivées sur 1 167 contre 1 156). Détail : claude/journal-2026-12-13.md. */
(function () {
  const PF = window.PF, NM = 9, NK = 4, NA = NM * NK, NO = 8, REP = 3; let NET = PF.gesteVersNet || null;
  const fwdN = (N, x) => { for (let l = 0; l < N.L.length; l++) { const Wl = N.L[l].W, B = N.L[l].b, o = new Array(B.length); for (let j = 0; j < B.length; j++) { let s = B[j]; const w = Wl[j]; for (let i = 0; i < x.length; i++) s += w[i] * x[i]; o[j] = l < N.L.length - 1 && s < 0 ? 0 : s; } x = o; } return x; };
  const axe = (b, B) => Math.atan2(B.y - b.y, B.x - b.x);
  // ce qu'elle voit : 8 nombres, dans le repère dont l'axe va du ballon vers B
  const obs = (p, b, B) => { const th = axe(b, B), c = Math.cos(th), s = Math.sin(th), r = (x, y, k) => [(x * c + y * s) / k, (-x * s + y * c) / k];
    return [...r(p.vx, p.vy, 3), ...r(b.x - p.x, b.y - p.y, 30), ...r(b.vx, b.vy, 3), p.lock ? 1 : 0, Math.min(450, Math.hypot(B.x - b.x, B.y - b.y)) / 150]; };
  // la touche n° act (course act % 9, façon de toucher act / 9), pour un axe ballon → B d'angle th
  function touche(act, th) { const mv = act % NM, k = Math.floor(act / NM), an = th + mv * Math.PI / 4, o = { dx: mv === 8 ? 0 : Math.cos(an), dy: mv === 8 ? 0 : Math.sin(an), k: false, power: 1, ctrl: 0 };
    if (k === 1) o.ctrl = 1; else if (k >= 2) { o.k = true; o.power = k === 2 ? 0.35 : 0.6; }
    return o; }
  const NOMS = ['contact simple', 'contact amorti', 'frappe à 35 %', 'frappe à 60 %'];
  const charge = () => { if (!NET) NET = PF.gesteVersNet || null; if (NET && NET.L[NET.L.length - 1].b.length < NA) NET = null; return NET && NET.L[NET.L.length - 1].b.length <= NA + 1 ? NET : null; };   // un réseau qui n'a pas ce menu (36 touches, plus éventuellement « geste écrit ») n'est pas chargé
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
