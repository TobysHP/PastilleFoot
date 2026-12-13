/* Le nouveau joueur : un réseau choisit le geste, les gestes écrits l'exécutent (plan : claude/architecture-ia.md, 12 décembre 2026).
   Il ne passe pas par js/possession.js. Interrupteur : netOn (js/ai.js), éteint par défaut.

   GESTES OFFERTS AU RÉSEAU (menu, une sortie par geste) :
     - 19 tirs : « tirer vers tel point du but », un point tous les 8 px entre les poteaux (le placement derrière le ballon fait partie du geste) ;
     - 8 conduites : « amener le ballon dans telle direction », tous les 45° (0 = droit vers le but attaqué) ; 16 si le réseau a été entraîné ainsi.
   Chaque sortie est la chance que la possession finisse en but si elle entreprend ce geste maintenant. Elle prend le geste le mieux noté ;
   la valeur de la situation est la note de ce geste.

   ENTRÉES BRUTES, vues depuis la joueuse qui décide, dans le repère « on attaque vers les x positifs » :
     - elle-même et le ballon (8 nombres) : sa distance à la ligne de but, son y, sa vitesse, le ballon par rapport à elle, la vitesse du ballon ;
     - chaque autre joueuse (9 nombres) : position par rapport à elle, position par rapport au but, vitesse, et ce qu'elle est (gardienne adverse,
       défenseuse, partenaire). La même partie du réseau lit chaque joueuse, puis on met en commun (somme et maximum).
   Aucun calcul fait à la main en entrée (ni chance de marquer, ni marge du gardien).

   ENGAGEMENT : une conduite est tenue HOLD images ; un tir entrepris est mené au bout.
   Les poids viennent de js/policy-poids.js (écrit par outils/reseau/train.py). */
(function () {
  const PF = window.PF, H = Math.hypot;
  const NS = 19, HOLD = 10, NSELF = 8, NENT = 9; let ND = 8;   // ND : nombre de directions de conduite (8 par défaut ; un réseau entraîné avec 16 l'annonce par la taille de sa sortie)
  const aimY = (i) => -72 + 8 * i;
  let NET = PF.policyNet || null; if (NET) ND = NET.carry.b.length;

  // --- ce que voit la joueuse q (équipe qui attaque dans le sens s) ; m.horsJeu : joueuses rangées hors du jeu par un banc d'essai ---
  function obs(m, q, s) {
    const F = PF.F, b = m.ball, hj = m.horsJeu;
    const self = [(F.W - s * q.x) / 300, q.y / 150, s * q.vx / 3, q.vy / 3, s * (b.x - q.x) / 30, (b.y - q.y) / 30, s * b.vx / 3, b.vy / 3], ents = [];
    for (const e of m.players) {
      if (e === q || (hj && hj[e.id])) continue; const opp = e.team !== q.team;
      ents.push([s * (e.x - q.x) / 150, (e.y - q.y) / 150, (F.W - s * e.x) / 100, e.y / 100, s * e.vx / 3, e.vy / 3, opp && e.slot === 0 ? 1 : 0, opp && e.slot !== 0 ? 1 : 0, opp ? 0 : 1]);
    }
    return { s: self, e: ents };
  }

  // --- calcul du réseau (sans dépendance) ---
  const lin = (L, x) => { const W = L.W, B = L.b, n = B.length, o = new Array(n); for (let j = 0; j < n; j++) { const w = W[j]; let a = B[j]; for (let i = 0; i < x.length; i++) a += w[i] * x[i]; o[j] = a; } return o; };
  const relu = (x) => { for (let i = 0; i < x.length; i++) if (x[i] < 0) x[i] = 0; return x; };
  const sig = (z) => 1 / (1 + Math.exp(-z));
  function forward(N, o) {
    const he = N.enc[N.enc.length - 1].b.length, sum = new Array(he).fill(0), mx = new Array(he).fill(0);
    o.e.forEach((e, k) => { let h = e; for (const L of N.enc) h = relu(lin(L, h)); for (let i = 0; i < he; i++) { sum[i] += h[i]; if (k === 0 || h[i] > mx[i]) mx[i] = h[i]; } });
    let x = o.s.concat(sum, mx); for (const L of N.trunk) x = relu(lin(L, x));
    return { shot: lin(N.shot, x).map(sig), carry: lin(N.carry, x).map(sig) };
  }
  // le meilleur geste : { a : numéro (0 à 18 tir, 19 à 26 conduite), v : sa note }
  function best(N, o) { const f = forward(N, o); let a = 0, v = -1; for (let i = 0; i < NS; i++) if (f.shot[i] > v) { v = f.shot[i]; a = i; } for (let k = 0; k < f.carry.length; k++) if (f.carry[k] > v) { v = f.carry[k]; a = NS + k; } return { a, v, f }; }

  // --- un numéro de geste devient une action que les gestes écrits savent exécuter ---
  function action(m, q, s, a, W) {
    const F = PF.F, b = m.ball;
    if (a < NS) return { type: 'shoot', aim: { x: s * (F.W + 15), y: aimY(a) }, err: 0, pn: a, label: 'Tir (réseau)' };
    if (W && W.netCarry > 0.5) { const an = (a - NS) * 2 * Math.PI / ND; return { type: 'carryNet', th: Math.atan2(Math.sin(an), s * Math.cos(an)), pn: a, label: 'Conduite (geste appris)' }; }   // netCarry : la conduite est exécutée par le geste appris
    const an = (a - NS) * 2 * Math.PI / ND, T = { x: Math.max(-F.W + 30, Math.min(F.W - 30, b.x + s * Math.cos(an) * 150)), y: Math.max(-F.H + 30, Math.min(F.H - 30, b.y + Math.sin(an) * 150)) };
    return { type: 'carry', T, path: [{ x: b.x, y: b.y }, T], pn: a, label: 'Conduite (réseau)' };
  }

  // --- en jeu : appelé par think (js/ai.js) pour la joueuse de champ la plus proche du ballon, quand netOn est allumé ---
  function act(m, br, W) {
    const q = br.p, b = m.ball, s = q.team === 0 ? 1 : -1; let near = null, nd = 1e9;
    for (const e of m.players) if (e.team === q.team && e.slot !== 0) { const d = H(e.x - b.x, e.y - b.y); if (d < nd) { nd = d; near = e; } }
    if (near !== q) { br.pn = null; return null; }
    let st = br.pn;
    // l'engagement tombe si le ballon a été replacé (nouvelle situation d'exercice, engagement après un but) : il ne vaut que pour l'action en cours
    if (st) { if (H(b.x - st.bx, b.y - st.by) > 40) st = br.pn = null; else { st.bx = b.x; st.by = b.y; } }
    if (st && st.a < NS && m.tick - st.t < 240 && !(m.lastTouch && m.lastTouch !== q && m.lastTouch.lastTouchTick > st.t)) return st.act;   // un tir entrepris est mené au bout
    if (st && st.a >= NS && m.tick < st.t + HOLD) { if (st.act.type === 'carry') st.act.path = [{ x: b.x, y: b.y }, st.act.T]; return st.act; }
    if (!NET) { try { NET = PF.policyNet || (typeof require === 'function' ? (require('./policy-poids.js'), PF.policyNet) : null); } catch (e) { NET = null; } }
    // tant qu'il n'y a pas un seul réseau pour toutes les étapes, un exercice peut demander le sien (W.netId, poids dans js/policy-poids-<n>.js)
    const N = (W.netId && PF.policyNets && PF.policyNets[W.netId]) || NET; if (!N) return null; ND = N.carry.b.length;
    const d = best(N, obs(m, q, s)); br.pn = { a: d.a, t: m.tick, v: d.v, f: d.f, bx: b.x, by: b.y, act: action(m, q, s, d.a, W) }; return br.pn.act;   // f : toutes les notes de cette décision, pour l'affichage du labo
  }

  PF.policy = { obs, forward, best, action, act, aimY, NS, get ND() { return ND; }, setND: (n) => { ND = n; }, HOLD, NSELF, NENT, load: (n) => { NET = n; if (n) ND = n.carry.b.length; } };
})();
