/* Juge des décisions — indépendant de l'IA qui décide.
   Il voit tout (positions réelles, pas la perception du joueur) et dit si une option était ouverte.
   Première brique : les passes. Une passe est OUVERTE si :
     1. aucun joueur (adversaire OU coéquipier autre que le receveur) n'est posé sur la trajectoire ;
     2. aucun adversaire ne peut atteindre un point de la trajectoire avant le ballon (course ballon / défenseur) ;
     3. au point de réception, le receveur arrive avant tout adversaire.
   Plus la passe est longue, plus le receveur a de temps : la tolérance vient du calcul, pas d'un seuil. */
(function () {
  const PF = window.PF, F = PF.F, hyp = Math.hypot;
  const R = F.PR + F.BR;
  const J = { REACT: 6, SPACE: 55, MARGIN: 12, CARRY_ACC: 0.7 };     // réaction prêtée aux défenseurs (images), avance d'une passe dans l'espace

  // Distance couverte depuis l'arrêt en t images (même intégration que le moteur : v += acc ; x += v ; v *= amorti)
  // D^t précalculé (mêmes valeurs que Math.pow, sans le coût à chaque appel)
  const POW = Array.from({ length: 701 }, (_, t) => Math.pow(F.PDAMP, t));
  function runDist(acc, t) { const D = F.PDAMP; return t <= 0 ? 0 : acc / (1 - D) * (t - D * (1 - (t <= 700 ? POW[t] : Math.pow(D, t))) / (1 - D)); }
  // Images pour qu'un joueur touche le ballon posé en (x, y) : il doit ramener la distance à R
  function reachT(q, x, y, react) {
    const need = hyp(x - q.x, y - q.y) - R; if (need <= 0) return 0;
    const acc = q.acc || 0.1, va = q.vx || q.vy ? ((x - q.x) * q.vx + (y - q.y) * q.vy) / (hyp(x - q.x, y - q.y) || 1) : 0;
    // recherche par dichotomie du premier instant où la distance couverte atteint `need` (au lieu d'avancer image par image)
    const f = (t) => runDist(acc, t) + va * Math.min(t, 25);
    if (f(600) < need) return 600 + react;
    let lo = 0, hi = 600; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (f(mid) < need) lo = mid; else hi = mid; }
    return (f(lo) >= need ? lo : hi) + react;
  }
  // Borne basse du temps de course : premier instant où un joueur d'accélération `acc`, lancé à `sp` px/image droit vers
  // sa cible, aurait couvert `need` px. Aucun point plus lointain ne peut être atteint plus tôt (sert à écarter sans calcul
  // les adversaires qui ne peuvent pas arriver à temps : le résultat du juge reste exactement le même).
  function reachLB(acc, sp, need) {
    if (need <= 0) return 0;
    const f = (t) => runDist(acc, t) + sp * Math.min(t, 25);
    if (f(600) < need) return 600;
    let lo = 0, hi = 600; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (f(mid) < need) lo = mid; else hi = mid; }
    return f(lo) >= need ? lo : hi;
  }
  // Temps de réaction d'un adversaire réel : retard de perception + délai de réflexion moyen (mêmes règles que l'IA)
  const react = (q) => (q.prof ? 1 + (1 - q.prof.attr.reaction / 100) * 12 + 4 + (1 - q.prof.attr.reaction / 100) * 5 : J.REACT);
  function passSpeed(D, kick, vEnd = 1.6) { return Math.max(0.35 * kick, Math.min(kick, vEnd + (1 - F.BDAMP) * D)); }
  function travelTime(d, v0) { const q = 1 - d * (1 - F.BDAMP) / v0; return q <= 0.02 ? Infinity : Math.log(q) / Math.log(F.BDAMP); }
  const segDist = (px, py, ax, ay, bx, by) => {
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L2));
    return hyp(px - ax - dx * t, py - ay - dy * t);
  };

  /* Une passe du ballon `b` vers `T`, pour le receveur `rcv`.
     players : tous les joueurs (objets avec x, y, vx, vy, acc, team, id) ; passer : le passeur.
     Retour : { open, margin (images d'avance du ballon sur le premier adversaire), why, by } */
  function pass(b, T, rcv, passer, players, kick, vEnd = 1.6) {
    const D = hyp(T.x - b.x, T.y - b.y), v0 = passSpeed(D, kick, vEnd), tArr = travelTime(D, v0);
    if (!isFinite(tArr)) return { open: false, margin: -99, why: 'Trop loin pour sa frappe', tArr };
    if (Math.abs(T.x) > F.W - 10 || Math.abs(T.y) > F.H - 10) return { open: false, margin: -99, why: 'Hors du terrain', tArr };
    const ux = (T.x - b.x) / (D || 1), uy = (T.y - b.y) / (D || 1);
    // points de la trajectoire toutes les 2 images, calculés une seule fois
    const tEnd = Math.ceil(tArr), PX = [], PY = [];
    for (let t = 2; t <= tEnd; t += 2) { const s = v0 * (1 - Math.pow(F.BDAMP, t)) / (1 - F.BDAMP); PX.push(b.x + ux * s); PY.push(b.y + uy * s); }
    // Le receveur vient au-devant du ballon : la réception a lieu au premier point de la trajectoire qu'il peut atteindre à temps
    const rr = react(rcv); let tRec = null; for (let t = 2, i = 0; t <= tEnd; t += 2, i++) { if (reachT(rcv, PX[i], PY[i], rr) <= t) { tRec = t; break; } }
    const recP = tRec != null ? { x: PX[tRec / 2 - 1], y: PY[tRec / 2 - 1] } : T;
    if (tRec == null) tRec = Math.max(tArr, reachT(rcv, T.x, T.y, rr));
    let margin = 99, why = null, by = null;
    // 1. obstacle posé sur la trajectoire (on ne compte que la partie devant le ballon)
    const cand = [];
    for (const q of players) {
      if (q === passer || q === rcv) continue;
      const along = (q.x - b.x) * ux + (q.y - b.y) * uy, sd = segDist(q.x, q.y, b.x, b.y, T.x, T.y);
      if (along > 0 && along < D + R && sd < R + 1) {
        return { open: false, margin: -99, why: q.team === passer.team ? 'Coéquipier sur la trajectoire' : 'Adversaire sur la trajectoire', by: q.id, tArr };
      }
      if (q.team === passer.team) continue;
      // au plus tôt où il peut toucher la trajectoire, même lancé au mieux (borne basse)
      const rq = react(q); cand.push({ q, rq, lb: reachLB(q.acc || 0.1, hyp(q.vx || 0, q.vy || 0), sd - R) + rq - tRec });
    }
    // On commence par les adversaires les plus menaçants ; dès que les suivants ne peuvent plus faire baisser la marge
    // trouvée (leur borne basse la dépasse), on s'arrête : la marge finale est exactement la même, sans simuler leur course.
    cand.sort((x, y) => x.lb - y.lb);
    const iMax = Math.min(tRec, tEnd), recProt = hyp(recP.x - rcv.x, recP.y - rcv.y);
    for (const c of cand) {
      if (c.lb >= margin) break;
      const q = c.q, rq = c.rq;
      // 2. course : l'adversaire atteint-il un point de la trajectoire avant le ballon ?
      for (let t = 2, i = 0; t <= iMax; t += 2, i++) {
        const px = PX[i], py = PY[i];
        // près du receveur, s'il est plus proche du ballon que l'adversaire, son corps protège le ballon
        const dR = hyp(px - rcv.x, py - rcv.y); if (dR < 2.5 * R && dR < hyp(px - q.x, py - q.y)) continue;
        const mg = reachT(q, px, py, rq) - t;
        if (mg < margin) { margin = mg; by = q.id; why = 'Coupée par un adversaire'; }
      }
      // 3. au point de réception : le receveur avant l'adversaire
      if (recProt < 2.5 * R && recProt < hyp(recP.x - q.x, recP.y - q.y)) continue;   // réception protégée par le corps
      const tq = reachT(q, recP.x, recP.y, rq);
      if (tq - tRec < margin) { margin = tq - tRec; by = q.id; why = 'Adversaire premier au point de réception'; }
    }
    // le receveur doit pouvoir être là quand le ballon arrive (passe dans l'espace)
    const trc = reachT(rcv, T.x, T.y, rr);
    if (trc > tArr + 30) return { open: false, margin: Math.min(margin, tArr + 30 - trc), why: 'Receveur trop loin du point visé', by: rcv.id, tArr };
    const open = margin > J.MARGIN;
    return { open, margin: Math.round(margin), why: open ? null : why, by, tArr };
  }

  // Point « dans l'espace » pour un receveur : devant lui, du côté opposé à l'adversaire le plus proche
  function spaceSpot(rcv, passer, players) {
    let o = null, od = 1e9; for (const q of players) if (q.team !== passer.team) { const d = hyp(q.x - rcv.x, q.y - rcv.y); if (d < od) { od = d; o = q; } }
    let dx = rcv.x - passer.x, dy = rcv.y - passer.y;                  // par défaut : dans le prolongement de la passe
    if (o) { const ax = rcv.x - o.x, ay = rcv.y - o.y, l = hyp(ax, ay) || 1, l2 = hyp(dx, dy) || 1; dx = dx / l2 + ax / l * 1.2; dy = dy / l2 + ay / l * 1.2; }
    const l = hyp(dx, dy) || 1;
    return { x: Math.max(-F.W + 20, Math.min(F.W - 20, rcv.x + dx / l * J.SPACE)), y: Math.max(-F.H + 20, Math.min(F.H - 20, rcv.y + dy / l * J.SPACE)) };
  }

  // Toutes les passes possibles du passeur : au pied et dans l'espace, pour chaque coéquipier
  function passOptions(b, passer, players, kick) {
    const out = [];
    for (const q of players) {
      if (q === passer || q.team !== passer.team) continue;
      const foot = pass(b, { x: q.x, y: q.y }, q, passer, players, kick);
      const sp = spaceSpot(q, passer, players), space = pass(b, sp, q, passer, players, kick);
      out.push({ mate: q.id, foot: { T: { x: q.x, y: q.y }, ...foot }, space: { T: sp, ...space }, open: foot.open || space.open, margin: Math.max(foot.margin, space.margin) });
    }
    return out;
  }

  /* Conduite : le porteur pousse le ballon dans la direction dir à la vitesse vc pendant H images.
     Elle est OUVERTE si aucun adversaire ne peut atteindre le ballon avant lui le long du trajet (même course que la passe). */
  function carry(b, dir, carrier, players, H = 50, vc = 1.8) {
    const end = { x: b.x + dir.x * vc * H, y: b.y + dir.y * vc * H };
    if (Math.abs(end.x) > F.W - 15 || Math.abs(end.y) > F.H - 15) return { open: false, margin: -99, why: 'Sort du terrain', end };
    let margin = 99, by = null;
    // le porteur part de l'arrêt (ou presque) : avec le ballon il accélère moins vite qu'à vide
    const v0 = Math.max(0, (carrier.vx || 0) * dir.x + (carrier.vy || 0) * dir.y), ca = (carrier.acc || 0.1) * J.CARRY_ACC;
    const sAt = (t) => Math.min(vc * t, v0 * t + runDist(ca, t));
    const CX = [], CY = []; for (let t = 0; t <= H; t += 3) { const st = sAt(t); CX.push(b.x + dir.x * st); CY.push(b.y + dir.y * st); }   // points de la course, calculés une fois
    const endS = { x: CX[CX.length - 1], y: CY[CY.length - 1] };   // fin réelle de la course (segment parcouru)
    const cand = [];
    for (const q of players) {
      if (q === carrier || q.team === carrier.team) continue;
      const rq = react(q) + (q.lag || 0);   // lag : retard supplémentaire prêté par le porteur à un adversaire qui ne vient pas sur lui (lecture d'intention, côté IA)
      cand.push({ q, rq, lb: reachLB(q.acc || 0.1, hyp(q.vx || 0, q.vy || 0), segDist(q.x, q.y, b.x, b.y, endS.x, endS.y) - R) + rq - H });
    }
    cand.sort((x, y) => x.lb - y.lb);   // les plus menaçants d'abord ; on s'arrête quand les suivants ne peuvent plus compter (voir pass)
    for (const c of cand) {
      if (c.lb >= margin) break;
      const q = c.q, rq = c.rq;
      for (let t = 0, i = 0; t <= H; t += 3, i++) {
        const mg = reachT(q, CX[i], CY[i], rq) - t;
        if (mg < margin) { margin = mg; by = q.id; }
      }
    }
    const open = margin > J.MARGIN;
    return { open, margin: Math.round(margin), why: open ? null : 'Adversaire sur le chemin', by, end };
  }

  /* Maîtrise du terrain : pour chaque case, quelle équipe y arrive la première (même calcul de course que le juge,
     élan et temps de réaction compris). Retour : { NX, NY, adv, c } où adv[i] = avance en images du joueur le plus
     rapide de `team` sur le plus rapide adverse, et c[i] = maîtrise 0..1 (0,5 = disputé). */
  function controlMap(players, team, NX = 26, NY = 12, scale = 8) {
    const n = NX * NY, adv = new Float32Array(n), c = new Float32Array(n), cw = 2 * F.W / NX, ch = 2 * F.H / NY;
    const rs = players.map((q) => react(q));
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const x = -F.W + (i + 0.5) * cw, y = -F.H + (j + 0.5) * ch; let tA = 1e9, tB = 1e9;
      for (let k = 0; k < players.length; k++) { const q = players[k], t = reachT(q, x, y, rs[k]); if (q.team === team) { if (t < tA) tA = t; } else if (t < tB) tB = t; }
      const a = Math.max(-99, Math.min(99, tB - tA)); adv[j * NX + i] = a; c[j * NX + i] = 1 / (1 + Math.exp(-a / scale));
    }
    return { NX, NY, adv, c };
  }
  PF.judge = { J, pass, passOptions, spaceSpot, reachT, carry, controlMap };
})();
