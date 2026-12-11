/* Gestes techniques : des « coups » codés par la géométrie.
   Chacun a un attribut de maîtrise (0–100) : un joueur qui le maîtrise mal y pense rarement
   et l'exécute de façon imprécise. Chargé après ai.js (utilise PF.aiUtil). */
(function () {
  const PF = window.PF, F = PF.F, E = PF.engine;
  const U = () => PF.aiUtil;
  const hyp = Math.hypot, clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const norm = (x, y) => { const l = hyp(x, y) || 1; return { x: x / l, y: y / l }; };

  // Gestes qui se terminent par une frappe, puis le joueur suit son ballon
  const KICK = { pushrun: 'Pousser-courir', bank: 'Jeu en bande', nutmeg: 'Grand pont' };
  // Gestes de conduite (pas de frappe)
  const MOVE = { feint: 'Feinte de corps', hook: 'Crochet' };
  const SKILL = { pushrun: 'g_pousse', bank: 'g_bande', nutmeg: 'g_pont', feint: 'g_feinte', hook: 'g_crochet' };

  // Tout le monde connaît les gestes ; la maîtrise règle la JUSTESSE du jugement (erreur d'évaluation)
  const thinks = () => Math.random() < 0.7;
  const misjudge = (A, k) => (Math.random() + Math.random() - 1) * 0.35 * (1 - (A[SKILL[k]] ?? 0.5));
  const vmax = (p) => p.acc * 24;

  // L'adversaire vu le plus menaçant devant le porteur (dans l'axe du but adverse)
  function opponentAhead(v, bp, maxD) {
    const fwd = norm(v.s * F.W - bp.x, -bp.y); let best = null, bd = maxD;
    for (const o of v.opps) {
      if (!o.seen) continue;
      const dx = o.x - bp.x, dy = o.y - bp.y, d = hyp(dx, dy);
      if (d < bd && (dx * fwd.x + dy * fwd.y) / (d || 1) > 0.45) { bd = d; best = o; }
    }
    return best && { o: best, d: bd, fwd };
  }
  function oppBestReach(v, pt) {
    let t = 1e9; for (const o of v.opps) if (o.seen) t = Math.min(t, U().reachTime(o, pt.x, pt.y, 0.1)); return t;
  }
  const inField = (pt, m = 25) => Math.abs(pt.x) < F.W - m && Math.abs(pt.y) < F.H - m;

  /* Point à viser sur le mur pour qu'après rebond le ballon passe par Q.
     Au rebond, le mur garde la vitesse horizontale et divise la verticale par 2. */
  function bankPoint(B, Q, side) {
    const yw = side * (F.H - F.BR), d1 = Math.abs(yw - B.y), d2 = Math.abs(yw - Q.y);
    if (d1 < 15 || d1 + 2 * d2 < 1) return null;
    const r = (Q.x - B.x) / (d1 + 2 * d2);
    const W = { x: B.x + r * d1, y: yw };
    return { W, path: hyp(W.x - B.x, W.y - B.y) + hyp(Q.x - W.x, Q.y - W.y) * 1.4 };   // trajet « équivalent » (perte au rebond)
  }

  /* Candidats proposés à la couche décision quand le joueur a le ballon */
  function candidates(m, br, A, v, bp, sp, sb) {
    const p = br.p, out = [], u = U(), me = v.me;
    const ahead = opponentAhead(v, bp, 130);

    // 1. Pousser et courir : envoyer le ballon dans l'espace et y arriver avant tout le monde
    if (thinks(A, 'pushrun')) {
      const goal = norm(v.s * F.W - bp.x, -bp.y), axis = norm(bp.x - me.x, bp.y - me.y);
      const dirs = [goal, { x: goal.x * 0.88 - goal.y * 0.48, y: goal.x * 0.48 + goal.y * 0.88 }, { x: goal.x * 0.88 + goal.y * 0.48, y: -goal.x * 0.48 + goal.y * 0.88 }];
      if (axis.x * v.s > 0.3) dirs.push(axis);                    // dans sa course : pas besoin de se retourner
      for (const d of dirs) {
        const D = 130 + 50 * A.g_pousse, T = { x: bp.x + d.x * D, y: bp.y + d.y * D };
        if (!inField(T)) continue;
        const ballT = u.travelTime(D, p.kick), myT = u.reachTime(me, T.x, T.y, p.acc) + 6, opT = oppBestReach(v, T);
        if (ballT === Infinity) continue;
        const adv = opT - Math.max(myT, ballT * 0.8);
        if (adv < 4) continue;
        const align = clamp01((d.x * axis.x + d.y * axis.y + 0.2) / 1.2);
        out.push({ type: 'pushrun', aim: T, after: { until: m.tick + 70 }, label: 'Pousser-courir',
          u: 0.2 + 0.4 * clamp01(adv / 40) + 0.15 * align + 0.1 * clamp01((T.x * v.s + F.W) / (2 * F.W)) + sb('dribble', { forward: d.x * v.s * 100, y: T.y }) + sp });
      }
    }

    // 2. Jeu en bande : passe à un coéquipier masqué, ou relais avec soi-même le long du mur
    if (thinks(A, 'bank')) {
      for (const e of v.mates) {
        if (!e.seen) continue;
        const Q = { x: e.x + e.vx * 15, y: e.y + e.vy * 15 };
        if (u.laneClear(bp.x, bp.y, Q.x, Q.y, v.opps, p.kick) > 0.5) continue;   // la passe directe suffit
        for (const side of [-1, 1]) {
          const b = bankPoint(bp, Q, side); if (!b || Math.abs(b.W.x) > F.W - 20) continue;
          if (u.travelTime(b.path, p.kick) === Infinity) continue;
          const lane = Math.min(u.laneClear(bp.x, bp.y, b.W.x, b.W.y, v.opps, p.kick), u.laneClear(b.W.x, b.W.y, Q.x, Q.y, v.opps, p.kick * 0.8));
          if (lane < 0.4) continue;
          const val = Math.max(u.posValue(Q, v) * 0.75, u.shotQuality(Q, v).q);
          out.push({ type: 'bank', aim: b.W, mate: e.id, label: 'Bande → ' + e.q.prof.name, after: null,
            u: lane * lane * (0.05 + 0.7 * val) + 0.04 + sb('pass', { forward: (Q.x - bp.x) * v.s, y: Q.y }) + sp });
        }
      }
      // relais avec soi-même : contourner l'adversaire par le mur
      if (ahead && ahead.d < 110 && Math.abs(bp.y) > F.H * 0.4) {
        const side = Math.sign(bp.y), Q = { x: ahead.o.x + v.s * 90, y: side * (F.H - 60) };
        const b = bankPoint(bp, Q, side);
        if (b && inField(Q) && Math.abs(b.W.x) < F.W - 20) {
          const myT = u.reachTime(me, Q.x, Q.y, p.acc) + 8, opT = oppBestReach(v, Q), adv = opT - myT;
          if (adv > 0) out.push({ type: 'bank', aim: b.W, self: true, label: 'Une-deux avec le mur', after: { until: m.tick + 70 },
            u: 0.3 + 0.4 * clamp01(adv / 30) + sp });
        }
      }
    }

    // 3. Grand pont : ballon d'un côté de l'adversaire, course de l'autre
    if (ahead && ahead.d > 40 && ahead.d < 115 && thinks(A, 'nutmeg')) {
      const o = ahead.o, f = ahead.fwd, perp = { x: -f.y, y: f.x };
      for (const side of [-1, 1]) {
        const R = F.PR + F.BR + 14;
        const T = { x: o.x + perp.x * side * R + f.x * 110, y: o.y + perp.y * side * R + f.y * 110 };
        const WP = { x: o.x - perp.x * side * (F.PR * 2 + 12), y: o.y - perp.y * side * (F.PR * 2 + 12) };
        if (!inField(T) || !inField(WP, 18)) continue;
        const myT = u.reachTime(me, WP.x, WP.y, p.acc) + hyp(T.x - WP.x, T.y - WP.y) / vmax(p) + 4;
        const rush = clamp01((o.vx * -f.x + o.vy * -f.y) / 1.5);         // lancé vers moi : il ne peut pas se retourner
        const opT = u.reachTime(o, T.x, T.y, 0.1) + 8 + 18 * rush;
        const adv = opT - myT;
        if (adv < -10) continue;
        out.push({ type: 'nutmeg', aim: T, after: { wp: WP, until: m.tick + 60 }, label: 'Grand pont',
          u: 0.22 + 0.45 * clamp01((adv + 10) / 35) + sp });
      }
    }

    // 4. Feinte de corps et 5. crochet : contre un adversaire qui arrive de face
    if (ahead && ahead.d < 95) {
      const closing = ((ahead.o.vx) * (bp.x - ahead.o.x) + (ahead.o.vy) * (bp.y - ahead.o.y)) / (ahead.d || 1);
      const side = Math.random() < 0.5 ? -1 : 1;
      // La feinte ne sert que contre un adversaire proche qui fonce sur le porteur
      if (ahead.d < 70 && closing > 0.5 && thinks(A, 'feint')) out.push({ type: 'feint', side, opp: ahead.o.id, t0: m.tick, label: 'Feinte de corps',
        u: 0.16 + 0.22 * v.pressure + 0.12 * clamp01(closing / 1.5) + sp });
      if (closing > 0.6 && ahead.d < 75 && thinks(A, 'hook')) out.push({ type: 'hook', side, t0: m.tick, label: 'Crochet',
        u: 0.24 + 0.3 * v.pressure + sp });
    }
    for (const g of out) g.u += misjudge(A, g.type) - 0.06;     // calibrage : un geste n'est pas gratuit
    return out;
  }

  /* Exécution des gestes de conduite (feinte, crochet). Renvoie la cible, ou null. */
  function executeMove(m, br, A, v, a) {
    const p = br.p, bp = E.predictBall(v.ball.x, v.ball.y, v.ball.vx, v.ball.vy, 3);
    const fwd = norm(v.s * F.W - bp.x, -bp.y), perp = { x: -fwd.y, y: fwd.x }, t = m.tick - a.t0;
    const R = p.r + F.BR, sk = A[SKILL[a.type]] ?? 0.5;
    if (a.type === 'feint') {
      const fake = 8 + Math.round((1 - sk) * 8);                // une feinte lente se voit
      if (t < fake) {                                          // montre une intention : se décale comme pour frapper de l'autre côté
        return { tx: bp.x - fwd.x * (R + 4) + perp.x * a.side * 22, ty: bp.y - fwd.y * (R + 4) + perp.y * a.side * 22, arrive: 0.15 };
      }
      const d = norm(fwd.x * 0.75 - perp.x * a.side * (0.6 + 0.3 * sk), fwd.y * 0.75 - perp.y * a.side * (0.6 + 0.3 * sk));
      return { tx: bp.x + d.x * 22, ty: bp.y + d.y * 22, arrive: 0, push: d };
    }
    if (a.type === 'hook') {
      const d = norm(perp.x * a.side + fwd.x * 0.25 * sk, perp.y * a.side + fwd.y * 0.25 * sk);
      const rx = p.x - bp.x, ry = p.y - bp.y;
      if (rx * d.x + ry * d.y > -R * 0.4) return { tx: bp.x - d.x * (R + 6), ty: bp.y - d.y * (R + 6), arrive: 0.2 };   // se met du bon côté
      return { tx: bp.x + d.x * 20, ty: bp.y + d.y * 20, arrive: 0, push: d };
    }
    return null;
  }
  // Durée max d'un geste de conduite avant de redécider
  const moveDuration = (a) => (a.type === 'feint' ? 34 : 18);

  PF.gestes = { KICK, MOVE, SKILL, candidates, executeMove, moveDuration, bankPoint };
})();
