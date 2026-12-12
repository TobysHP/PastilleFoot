/* Le joueur du match en possession : ce qu'il a appris au taureau et au quatre contre deux, mis au service du but.
   Interrupteur : possOn (js/ai.js). Quand son équipe a le ballon, le cerveau du match demande ici ce que fait chaque joueuse de champ.
   Principes (ceux du futsal et du hockey en salle en supériorité numérique : avancer vite, fixer le défenseur, donner, finir de près) :
     - la PORTEUSE tire quand la chance de marquer est bonne ; sinon elle donne tout de suite la passe qui fait gagner du terrain sans risque
       (dans la course d'une partenaire) ; sinon elle avance balle au pied vers le but tant que l'espace est libre ; quand le défenseur arrive,
       elle donne la meilleure passe qui a le temps de partir et d'arriver (modèle d'interception mesuré) ; sinon elle conduit vers l'espace ;
     - la RECEVEUSE prend le ballon dans sa course si elle est lancée ou si l'espace est libre devant, joue en une touche si le défenseur est
       sur elle, sinon fait un contrôle posé vers sa prochaine passe ;
     - LES AUTRES tiennent leur rôle autour de la porteuse : un appui devant côté ouvert, une joueuse en profondeur de l'autre côté, un soutien
       en retrait, une joueuse en largeur ; chacune affine sa place par la valeur dynamique (être trouvable, avoir une suite).
   Quand l'équipe n'a pas le ballon (ou pour la gardienne), cette page ne dit rien : le cerveau du match décide comme avant.
   Réglages : pz_<nom> dans les réglages du cerveau (départ : valeurs du quatre contre deux, js/drills2.js, quand le réglage y existe). */
(function () {
  const PF = window.PF, F = PF.F;
  const hyp = Math.hypot, norm = (x, y) => { const l = hyp(x, y) || 1; return { x: x / l, y: y / l }; };
  const R = F.PR + F.BR, cl = (a, lo, hi) => Math.max(lo, Math.min(hi, a)), sig = (x) => 1 / (1 + Math.exp(-x));
  const K0 = {
    // repris du quatre contre deux
    safe: 17, stay: 0.168, walk: 419, vEnd: 5.39, vOT: 3.49, ctl: 12.8, ctlT: 5.3, minD: 116, pressT: 33.8, spotT: 4.57, dK: 0.125, leadT: 20.2, planAway: 0.416,
    carryT: 88.3, carryD: 79.8, carryP: 0.179,
    // rôles autour de la porteuse (angles en degrés par rapport au sens du jeu, distances en px)
    aA: 45, dA: 190,          // appui devant, côté ouvert
    aP: 25, dP: 380,          // profondeur, de l'autre côté
    aS: 150, dS: 170,         // soutien en retrait, côté ouvert
    aL: 80, dL: 230,          // largeur, de l'autre côté
    goalK: 0.5,               // part du « vers le but » (le reste : droit devant) dans le sens du jeu
    margin: 60, edge: 50, apart: 140, shR: 62, step: 30, gLine: 100,   // marges aux lignes · une passe qui arrive à moins de edge px d'une ligne vaut moins · écart entre partenaires · rayon et pas de la recherche de place · distance minimale à la ligne de but adverse
    // la porteuse
    shootQ: 0.45, shootQP: 0.2, shootD: 150,   // elle tire à partir de cette chance de marquer · la même si elle est pressée · ou à moins de shootD px du but
    lead2: 90, lead3: 180, vSp: 3, spLead: 3,   // passes « dans l'espace » : points visés plus loin devant la course de la partenaire · vitesse du ballon à l'arrivée · avance (images) que la partenaire doit avoir sur le ballon au point visé
    gainMin: 60, pNow: 0.8, vNow: 0.55,     // passe immédiate : elle fait gagner au moins gainMin px, arrive presque sûrement, et vaut au moins vNow
    wProg: 0.5, wFree: 0.25, wShot: 0.8, wTex: 0.1, passMax: 1.6,   // valeur d'une passe : terrain gagné · temps libre de la receveuse · chance de marquer de là où elle recevra · coût du temps qu'il faut pour se placer et la frapper (par seconde) · elle renonce si se placer prend passMax fois plus que prévu
    runM: 12, runD: 80, runA: 6,            // avance qu'il faut (images) pour avancer balle au pied · longueur du pas regardé · coût d'un écart d'angle
    run2D: 200, run2M: 0, pMin: 0.6, runS: 10, cV: 1.8, sideK: 0.15, sideD: 0.3, rNow: 0.5, dT1: 0, dT2: 0, turnA: 12, turnB: 0,
    finOn: 1, finR: 560, finT: 10, finM: -25, finD: 188, laneL: 170, laneW: 0, shReal: 0,   // laneW 0 et shReal 0 : éteints (essayés à la main, ils font baisser le 2 contre 1 de 41 à 21 et 33 buts ; à faire régler par la recherche)
    finBk: -15, finB: 16, finD2: 300, finBE: 40, finAl: 350, finX: 80, finL: 90, finY: 60,   // finition seule face au gardien : dans finR px du but et sans défenseur de champ à moins de finT images, elle conduit vers un côté (à finX px de la ligne, finL px de l'axe) puis tire à finD px dans le coin opposé (finY), à contre-pied du gardien
     escF: 0.4,   // dT1, dT2 : passes visées là où la partenaire SERA dans dT images en courant vers sa place (le une-deux)
     escD: 160, escT: 40, fb: 0,   // fb : sans solution sûre, la porteuse rend la main au cerveau du match (ses dribbles, ses gestes)   // cV : vitesse d'une conduite (px par image ; une joueuse sans ballon court à 2,75) · sideK : avantage au côté déjà choisi        // « elle est partie » : encore en avance sur tout défenseur run2D px plus loin · une passe sous pression doit arriver avec au moins cette chance
    goP: 0.3, engT: 75,                     // pressée, elle donne si la passe vaut au moins ça · un défenseur « vient sur elle » quand il peut être sur le ballon en moins de engT images
    own: 60, ownT: 4,                       // « on a le ballon » : il est à moins de own px d'une des nôtres, qui y est avant tout adversaire (ownT : tolérance une fois en possession)
    shM: -3, shS: 2.5, shMax: 0.86, shOn: 1, shTex: 20, shoot1: 0.4, vOT1: 4.2,   // shTex : au-delà de ce temps pour se placer, le tir ne vaut plus grand-chose · shoot1 : chance de marquer à partir de laquelle la receveuse reprend en une touche · vOT1 : vitesse minimale de cette reprise
    _u: 0,              // chance de marquer face au gardien qui lit les tirs : marge (images) à partir de laquelle le tir passe, et sa pente
    stride: 1.2,                            // vitesse vers l'avant à partir de laquelle la receveuse prend le ballon dans sa course
  };
  // Réglages trouvés par la recherche GitHub « echelle-2 » (12 déc., 2 contre 1, 3 contre 1 et 3 contre 2 partis du fond, face au gardien qui lit les tirs),
  // plus finT 80 et finM 10 réglés à la main pour que la finition seule ne gêne pas le jeu à plusieurs. Sur 96 situations neuves par barreau :
  // 40 buts au 2 contre 1 et 39 au 3 contre 1 (cerveau actuel : 3 et 2), 3 au 3 contre 2. Les valeurs écrites plus haut sont celles d'avant.
  Object.assign(K0, { safe: 7.859, vEnd: 5.843, vOT: 3.217, ctl: 12.387, ctlT: 6.165, minD: 96.698, pressT: 47.431, spotT: 3.569, dK: 0.591, leadT: 16.074, planAway: 0.604, carryT: 69.822, carryD: 53.863, carryP: 0.383, aA: 32.295, dA: 294.2, aP: 31.327, dP: 356.6, aS: 136.9, dS: 174.6, aL: 76.371, dL: 283.2, goalK: 0.548, margin: 51.046, edge: 48.393, apart: 176.7, shR: 48.89, gLine: 79.618, shootQ: 0.269, shootQP: 0.331, shootD: 243.6, lead2: 156.8, lead3: 212.0, vSp: 2.083, spLead: -4.61, gainMin: 73.842, pNow: 0.824, vNow: 0.71, wProg: 0.446, wFree: 0.658, wShot: 0.845, wTex: 0.144, passMax: 2.018, runM: -7.748, runD: 48.58, runA: 11.545, run2D: 313.0, run2M: -1.204, pMin: 0.667, runS: 5.414, cV: 1.575, sideK: 0.118, goP: 0.238, engT: 44.888, stride: 0.374, escF: 0.617, escD: 215.6, escT: 50.952, shoot1: 0.549, vOT1: 3.489, shTex: 33.114, rNow: 0.356, sideD: 0.703, finT: 80, finM: 10 });
  const KAP = { c0: -1.2731, m: 0.2008, t: 3.2521, v0: 5.9 };
  let KC = K0;
  const settings = (W) => { let o = null; for (const k in K0) { const v = W['pz_' + k]; if (v != null) (o = o || { ...K0 })[k] = v; } return o || K0; };
  const U = () => PF.aiUtil;
  // Temps d'une joueuse pour rejoindre un point. Le cerveau compte 12 images de retard pour une joueuse lancée dos au point ; mesuré dans le moteur, un
  // demi-tour en coûte environ 47 et un quart de tour 31 (turnA 23.5, turnB 7.5). Par défaut (turnA 12, turnB 0) : le même calcul que le cerveau.
  const rt = (e, tx, ty, acc) => { const dx = tx - e.x, dy = ty - e.y, d = hyp(dx, dy), vmax = acc * 24; if (d < 1) return 0;
    const sp = hyp(e.vx, e.vy), k = Math.min(1, sp / vmax), c = sp > 0.05 ? (e.vx * dx + e.vy * dy) / (d * sp) : 1;
    return Math.max(0, d - R) / vmax + 12 * (1 - k) + k * (KC.turnA * (1 - c) + KC.turnB * Math.sqrt(Math.max(0, 1 - c * c))); };
  // --- les mêmes calculs qu'au quatre contre deux ---
  // kaPass : la passe de A vers B. p = chance d'arriver ; (x, y) = où la receveuse rejoint le ballon ; tr = quand ; M = son avance là-bas sur le défenseur le plus proche (images)
  const kaPass = (ax, ay, bx, by, D, rec, vk) => {
    const u = U(), dx = bx - ax, dy = by - ay, L = hyp(dx, dy); if (L < 1) return { p: 1, x: bx, y: by, tr: 0, M: 0 }; const ux = dx / L, uy = dy / L, v0 = vk || KAP.v0;
    let sr = L;
    if (rec) for (let s = 40; s <= L; s += 20) { const t = u.travelTime(s, v0); if (t === Infinity) break; if (rt(rec, ax + ux * s, ay + uy * s, rec.acc) <= t) { sr = s; break; } }
    let mg = 1e9;
    for (const o of D) for (let s = 0; s <= sr - 10; s += 20) { const t = u.travelTime(s, v0); if (t === Infinity) break; const g = rt(o, ax + ux * s, ay + uy * s, o.acc) - t; if (g < mg) mg = g; }
    const se = Math.min(sr, 589), tr = u.travelTime(se, v0), x = ax + ux * se, y = ay + uy * se;
    let M = 1e9; for (const o of D) M = Math.min(M, rt(o, x, y, o.acc) - tr);
    return { p: sig(KAP.c0 + KAP.m * cl(mg, -20, 25) + KAP.t * Math.min(tr, 100) / 100), x, y, tr, M };
  };
  const kaArr = (ax, ay, bx, by, D, rec, vk) => kaPass(ax, ay, bx, by, D, rec, vk).p;
  const otSpeed = (bv, cosDev, kick) => { const along = -bv * cosDev, perp2 = bv * bv * (1 - cosDev * cosDev); return perp2 >= kick * kick ? 0 : along + Math.sqrt(kick * kick - perp2); };
  const kaReach = (D, x, y) => { let t = 1e9; for (const o of D) t = Math.min(t, rt(o, x, y, o.acc)); return t; };
  const kaNear = (D, x, y) => { let t = 1e9; for (const o of D) t = Math.min(t, hyp(o.x - x, o.y - y)); return t; };
  // valeur dynamique d'une place : y être trouvable × y avoir une suite (le temps de contrôler, et une passe derrière)
  const kaValue = (c, src, nexts, D, rec) => {
    const W = PF.aiParams, R0 = rec || { x: c.x, y: c.y, vx: 0, vy: 0, acc: D[0].acc };
    const ps = kaPass(src.x, src.y, c.x, c.y, D, R0), u1 = norm(src.x - ps.x, src.y - ps.y); let best = 0;
    for (const O of nexts) { const u2 = norm(O.x - ps.x, O.y - ps.y), tex = PF.execT(u1.x * u2.x + u1.y * u2.y, 1.5);
      best = Math.max(best, (0.6 + 0.4 * kaArr(ps.x, ps.y, O.x, O.y, D, { x: O.x, y: O.y, vx: 0, vy: 0, acc: D[0].acc })) * sig((ps.M - W.txP * tex - W.txLat - KC.ctlT) / W.txScale)); }
    if (!nexts.length) best = sig((ps.M - KC.ctlT) / W.txScale);
    return ps.p * best;
  };
  // le même temps, avec le coût mesuré d'un changement de direction (un gardien lancé d'un côté ne revient pas : c'est ce qui rend le tir à contre-pied possible)
  const rtReal = (e, tx, ty, acc) => { const dx = tx - e.x, dy = ty - e.y, d = hyp(dx, dy), vmax = acc * 24; if (d < 1) return 0;
    const sp = hyp(e.vx || 0, e.vy || 0), k = Math.min(1, sp / vmax), c = sp > 0.05 ? (e.vx * dx + e.vy * dy) / (d * sp) : 1;
    return Math.max(0, d - R) / vmax + 12 * (1 - k) + k * (23.5 * (1 - c) + 7.5 * Math.sqrt(Math.max(0, 1 - c * c))); };
  /* Chance de marquer d'un point, face à un gardien qui lit les tirs (et aux défenseurs sur la trajectoire). Pour chaque point visé dans le but :
     la marge = le minimum, le long de la trajectoire, de (temps d'un adversaire pour y être − temps du ballon). On garde le point visé de plus grande marge.
     kAt : où sera le gardien (s'il doit se déplacer pendant une passe) ; tex : images qu'il faut à la tireuse pour frapper (les défenseurs de champ en profitent). */
  function shotQ(from, D, s, kick, tex, kAt) {
    const u = U(), gx = s * F.W, GY = F.GY; let best = { q: 0, mg: -99, aim: { x: gx + s * 15, y: 0 } };
    if (hyp(gx - from.x, from.y) > 460) return best;
    for (let i = 0; i <= 8; i++) {
      const ym = GY - F.BR - F.POST - 4, y = -ym + i * 2 * ym / 8, dx = gx - from.x, dy = y - from.y, L = hyp(dx, dy), ux = dx / L, uy = dy / L; let mg = 1e9;
      for (const o of D) { const O = o.slot === 0 && kAt ? kAt : o, late = o.slot === 0 ? 0 : 0.5 * (tex || 0);
        for (let d = 20; d <= L; d += 12) { const g = (KC.shReal > 0.5 ? rtReal : u.reachTime)(O, from.x + ux * d, from.y + uy * d, o.acc) - u.travelTime(d, kick) - late; if (g < mg) mg = g; } }
      if (mg > best.mg) best = { mg, aim: { x: gx + s * 15, y }, q: 0 };
    }
    best.q = KC.shMax * sig((best.mg - KC.shM) / KC.shS); return best;
  }
  // où sera le gardien dans t images si le ballon va en pt : il va vers sa place (bissectrice de l'angle ballon → poteaux, sortie selon la distance) à sa vitesse
  function keeperAt(k, pt, s, t, W) {
    const gx = s * F.W, GY = F.GY, bx = Math.max(6, (gx - pt.x) * s), by = pt.y, d1 = hyp(bx, by - GY), d2 = hyp(bx, by + GY), fy = (GY * d2 - GY * d1) / (d1 + d2), d = hyp(bx, by - fy);
    const out = Math.min(W.gkOut, Math.max(W.gkIn, W.gkOut * (1 - (d - W.gkNear) / W.gkFar)), d * 0.5), T = { x: gx - s * Math.max(12, bx / d * out), y: cl(fy + (by - fy) / d * out, -GY + 4, GY - 4) };
    const dd = hyp(T.x - k.x, T.y - k.y), mv = Math.min(dd, Math.max(0, t - 8) * 2.4), r = dd > 1 ? mv / dd : 0;
    return { x: k.x + (T.x - k.x) * r, y: k.y + (T.y - k.y) * r, vx: 0, vy: 0, acc: k.acc, slot: 0 };
  }
  const perms = (n) => { const out = [], a = Array.from({ length: n }, (_, i) => i); const rec = (k) => { if (k === n) { out.push(a.slice()); return; } for (let i = k; i < n; i++) { [a[k], a[i]] = [a[i], a[k]]; rec(k + 1); [a[k], a[i]] = [a[i], a[k]]; } }; rec(0); return out; };
  const PERMS = {};

  // Ce que fait chaque joueuse de champ de l'équipe t à cette image ; rien si l'équipe n'a pas le ballon.
  function plan(m, t, S, W) {
    KC = settings(W); S.tick = m.tick; S.acts = {};
    if (m.kickoff || m.phase !== 'play') { S.on = false; return; }
    const u = U(), b = m.ball, s = t === 0 ? 1 : -1, brs = m.ai.brains, Wp = PF.aiParams;
    const A = m.players.filter((q) => q.team === t && q.slot !== 0), D = m.players.filter((q) => q.team !== t);
    if (!A.length || !D.length) { S.on = false; return; }
    const bv = hyp(b.vx, b.vy); let tp = 1e9; for (const o of D) tp = Math.min(tp, u.intercept(o, b, o.acc, 120).t);
    let near = null, nd = 1e9; for (const q of A) { const dd = hyp(q.x - b.x, q.y - b.y); if (dd < nd) { nd = dd; near = q; } }
    const ps0 = m.ai.pass && m.ai.pass.team === t ? m.ai.pass : null; let rcv = null;
    if (ps0) { const rc = m.players[ps0.to]; if (rc.slot !== 0 && !(m.lastTouch === rc && rc.lastTouchTick > ps0.t)) rcv = rc; }
    const tA = u.intercept(near, b, near.acc, 120).t;
    const has = !!rcv || (nd < KC.own && tA <= tp + (S.on ? KC.ownT : 0));
    if (!has) { if (S.on) for (const q of A) brs[q.id].next = m.tick; S.on = false; S.spots = {}; S.shA = null; return; }
    S.on = true;
    const hx = F.W, hy = F.H, inside = (p, mg = 30) => Math.abs(p.x) < hx - mg && Math.abs(p.y) < hy - mg;
    const where = (e, k = KC.leadT) => ({ x: e.x + e.vx * k, y: e.y + e.vy * k });
    const goal = { x: s * hx, y: 0 }, holder = rcv || near, off = A.filter((x) => x !== holder);
    const fwdAt = (p) => { const g = norm(goal.x - p.x, goal.y - p.y); return norm((1 - KC.goalK) * s + KC.goalK * g.x, KC.goalK * g.y); };   // le sens du jeu vu d'un point : entre « droit devant » et « vers le but »
    // --- RÔLES autour de la porteuse ---
    const n0 = fwdAt(holder), rot = (v, a) => ({ x: v.x * Math.cos(a) - v.y * Math.sin(a), y: v.x * Math.sin(a) + v.y * Math.cos(a) }), rad = Math.PI / 180;
    const cf = (p) => ({ x: cl(p.x * s, -hx + KC.margin, hx - KC.gLine) * s, y: cl(p.y, -hy + KC.margin, hy - KC.margin) });
    const at = (ang, d) => { const v = rot(n0, ang * rad); return cf({ x: holder.x + v.x * d, y: holder.y + v.y * d }); };
    // côté ouvert : celui où l'appui devant est le mieux trouvable (pas dans l'ombre d'un défenseur) et a le plus de place ; on ne change pas de côté pour un rien
    { const sc = (sd) => { const T = at(sd * s * KC.aA, KC.dA); return kaArr(holder.x, holder.y, T.x, T.y, D, { x: T.x, y: T.y, vx: 0, vy: 0, acc: holder.acc }) + 0.25 * Math.min(1, hyp(T.x - holder.x, T.y - holder.y) / KC.dA) + (S.side === sd && S.sideH === holder.id ? KC.sideK : 0) - KC.sideD * Math.min(...off.map((x) => hyp(x.x - T.x, x.y - T.y))) / 300; };
      if (S.sideH !== holder.id || m.tick % 6 === 0) { S.side = sc(1) >= sc(-1) ? 1 : -1; S.sideH = holder.id; } }
    const sg = S.side * s;
    const ROLES = [at(sg * KC.aA, KC.dA), at(-sg * KC.aP, KC.dP), at(sg * KC.aS, KC.dS), at(-sg * KC.aL, KC.dL)];
    const nO = off.length, TT = ROLES.slice(0, nO); while (TT.length < nO) TT.push(at(180, KC.dS + 60 * (TT.length - 3)));
    const roleT = {};
    { const PM = PERMS[nO] || (PERMS[nO] = perms(nO)); let bestP = PM[0], bestC = 1e9;
      for (const pm of PM) { let c = 0; for (let k = 0; k < nO; k++) c += hyp(off[k].x - TT[pm[k]].x, off[k].y - TT[pm[k]].y); if (S.shA && S.shA.h === holder.id && pm.every((v, k) => S.shA.ids[k] === off[k].id && S.shA.pm[k] === v)) c -= 60; if (c < bestC) { bestC = c; bestP = pm; } }
      S.shA = { h: holder.id, ids: off.map((x) => x.id), pm: bestP }; off.forEach((x, k) => { roleT[x.id] = TT[bestP[k]]; }); }
    const toSpot = (e, T) => { const dst = S.spots[e.id] || roleT[e.id]; if (!dst) return null; const dx = dst.x - e.x, dy = dst.y - e.y, dd = hyp(dx, dy); if (dd < 50) return null; const r = Math.min(dd, Math.max(0, 2.6 * (T - 10))) / dd; return { x: e.x + dx * r, y: e.y + dy * r }; };
    // une passe dont le couloir frôle un défenseur dans ses laneL premiers px est refusée : elle tape dedans (vu par Pierre au 2 contre 1)
    const blocked = (fx, fy, L) => { const dx = L.x - fx, dy = L.y - fy, dl = hyp(dx, dy) || 1, ux = dx / dl, uy = dy / dl; for (const o of D) { const t = (o.x - fx) * ux + (o.y - fy) * uy; if (KC.laneW > 0 && t > 0 && t < Math.min(dl, KC.laneL) && Math.abs((o.x - fx) * uy - (o.y - fy) * ux) < KC.laneW + 0.12 * t) return true; } return false; };
    const errOf = (q) => (PF.aiCore ? PF.aiCore.gauss() : 0) * (1 - q.prof.attr.technique / 100) * 0.35;
    const kp = D.find((o) => o.slot === 0) || null, Wd = PF.aiCore ? PF.aiCore.W(m, 1 - t) : PF.aiParams;
    // chance de marquer en une touche d'un point où le ballon arrivera dans tr images (le gardien se sera déplacé)
    const shotAt = (pt, q, v, tex, tpx, tr) => (KC.shOn > 0 ? shotQ(pt, D, s, q.kick, 3, kp ? keeperAt(kp, pt, s, (tr || 0) + 3, Wd) : null).q
      : v && u.shotPG && hyp(goal.x - pt.x, goal.y - pt.y) < 420 ? u.shotPG(pt, v, q, null, 0, W, tex, tpx).q : 0);
    // finMatch sans possOn : on ne prend au nouveau joueur que sa finition (seule face au gardien, chemin libre) ; tout le reste est décidé par le cerveau du match
    const only = !(W.possOn > 0.5);
    for (const q of A) {
      if (only && !(q === near && !rcv)) continue;
      const br = brs[q.id], mates = A.filter((x) => x !== q), cur = br.action && br.action.pz ? br.action : null, pz = br.pz || (br.pz = { hold: 0, cs: null });
      let act;
      if (rcv === q) {
        // --- RECEVEUSE ---
        const back = bv > 0.3 ? { x: -b.vx / bv, y: -b.vy / bv } : norm(b.x - q.x, b.y - q.y);
        let best = null, bs = 0, pl = mates[0], pv = -1;
        for (const e of mates) {
          const L = where(e), dir = norm(L.x - q.x, L.y - q.y), dev = Math.acos(cl(back.x * dir.x + back.y * dir.y, -1, 1)) * 180 / Math.PI;
          const far = Math.min(1, kaNear(D, L.x, L.y) / 170), ok = inside(L, KC.edge) ? 1 : 0.3, prog = 1 + KC.wProg * cl((L.x - q.x) * s / 300, -1, 1);
          const vo = Math.min(q.kick, otSpeed(bv, back.x * dir.x + back.y * dir.y, q.kick)), need = Math.min(q.kick, 2 + 0.01 * hyp(L.x - q.x, L.y - q.y));
          const s1 = (vo < need ? 0 : kaArr(q.x, q.y, L.x, L.y, D, e, vo)) * (0.45 + 0.55 * far) * ok * (dev < 35 ? 0.97 : dev < 95 ? 0.9 : dev < 135 ? 0.75 : 0);
          if (s1 > bs) { bs = s1; best = { e, L, dev }; }
          const s2 = kaValue(L, q, A.filter((x) => x !== e && x !== q).map((x) => where(x)), D, e) * ok * prog; if (s2 > pv) { pv = s2; pl = e; }
        }
        const tBall = bv > 0.3 ? Math.max(0, hyp(b.x - q.x, b.y - q.y) - R) / bv : 0, safe = tp > tBall + KC.safe;
        const ip = u.intercept(q, b, q.acc, 120), M = kaReach(D, ip.x, ip.y) - ip.t, calm = M >= KC.ctl, f0 = fwdAt(ip);
        // reprise au but : le gardien n'a pas eu le temps de traverser, et la physique permet une frappe assez forte dans cette direction
        let rep1 = null;
        if (KC.shOn > 0 && hyp(goal.x - ip.x, goal.y - ip.y) < 330) { const s1 = shotQ(ip, D, s, q.kick, 3, kp ? keeperAt(kp, ip, s, ip.t, Wd) : null), ad = norm(s1.aim.x - ip.x, s1.aim.y - ip.y), vo = otSpeed(bv, back.x * ad.x + back.y * ad.y, q.kick);
          if (vo >= KC.vOT1) { const s2 = shotQ(ip, D, s, Math.min(q.kick, vo), 3, kp ? keeperAt(kp, ip, s, ip.t, Wd) : null); if (s2.q >= KC.shoot1) rep1 = s2; } }
        if (rep1) act = cur && cur.type === 'shoot' && cur.oneTouch ? Object.assign(cur, { aim: rep1.aim }) : { type: 'shoot', aim: rep1.aim, oneTouch: true, err: errOf(q), label: 'Reprise au but' };
        else if (best && bs >= 0.5 && safe && !calm) act = cur && cur.oneTouch && cur.mate === best.e.id ? cur : { type: 'pass', mate: best.e.id, aim: best.L, oneTouch: true, noInstinct: true, noReflex: true, tw: 28, vEnd: KC.vOT, err: errOf(q), label: (best.dev < 35 ? 'Remise' : 'Déviation') + ' en une touche → ' + best.e.prof.name };
        else if (cur && cur.oneTouch && cur.type === 'pass' && hyp(b.x - q.x, b.y - q.y) <= 70) act = cur;
        else {
          let fd = null, fv = -1e9;
          for (const an of [0, 0.45, -0.45, 0.9, -0.9]) { const d0 = rot(f0, an), c = { x: ip.x + d0.x * KC.runD, y: ip.y + d0.y * KC.runD }; if (!inside(c, 20)) continue; const fr = kaReach(D, c.x, c.y) - ip.t - KC.runD / KC.cV, sc = fr - KC.runA * Math.abs(an) / 0.45; if (fr >= KC.runM && sc > fv) { fv = sc; fd = d0; } }
          const vf = q.vx * f0.x + q.vy * f0.y, dI = hyp(ip.x - q.x, ip.y - q.y);
          // la suite prévue : une passe vers l'avant (au pied ou dans l'espace) à une partenaire lancée, jugée d'où elle recevra et à l'instant où elle recevra
          let nx = null, nv = 0;
          for (const e of mates) {
            const E2 = { x: e.x + e.vx * ip.t, y: e.y + e.vy * ip.t, vx: e.vx, vy: e.vy, acc: e.acc }, ef = fwdAt(E2), L0 = where(E2);
            const cs2 = [0, KC.lead2, KC.lead3].map((ld) => ({ x: L0.x + ef.x * ld, y: L0.y + ef.y * ld, ld })); for (const T of [KC.dT1, KC.dT2]) { const c = T > 0 ? toSpot(e, T + ip.t) : null; if (c) { c.ld = 1; cs2.push(c); } }
            for (const L of cs2) { const ld = L.ld, dist = hyp(L.x - ip.x, L.y - ip.y); if (dist < 80 || !inside(L, 20) || blocked(ip.x, ip.y, L)) continue;
              const v0 = ld > 0 ? Math.min(q.kick, KC.vSp + 0.01 * dist) : 0; if (ld > 0 && rt(E2, L.x, L.y, e.acc) > u.travelTime(dist, v0) - KC.spLead) continue;
              const pp = kaPass(ip.x, ip.y, L.x, L.y, D, E2, v0 || undefined), gain = (pp.x - ip.x) * s, val = pp.p * (0.35 + KC.wProg * cl(gain / 300, -0.6, 1) + KC.wFree * sig((pp.M - KC.ctlT) / Wp.txScale));
              if (gain >= KC.gainMin && pp.p >= KC.pNow - 0.1 && val > nv) { nv = val; nx = { e, L }; } } }
          if (PF.poss.traceR) PF.poss.traceR({ q, nx, nv, M, ip, fd, calm, mates, spots: S.spots, D });
          if (dI > 45 && ip.t > 18) {
            // le ballon passe loin d'elle (passe dans l'espace) : elle court à sa rencontre et le prend dans sa course
            const rd = norm(ip.x - q.x, ip.y - q.y); act = cur && cur.type === 'receive' && cur.runDir && cur.go ? Object.assign(cur, { planDir: fd || f0 }) : { type: 'receive', runDir: rd, go: true, planDir: fd || f0, planLabel: 'l’espace devant', noOT: true, label: 'Va chercher la passe dans sa course' };
          } else if (nx && nv >= KC.rNow && M >= KC.ctlT) {
            // contrôle posé tourné vers sa passe vers l'avant : elle la frappera dans l'axe, tout de suite
            act = { type: 'receive', orient: true, pose: true, planDir: norm(nx.L.x - ip.x, nx.L.y - ip.y), planLabel: nx.e.prof.name, noOT: true, label: 'Contrôle posé → passe vers l’avant à ' + nx.e.prof.name };
          } else if (calm && fd) {
            // de l'espace devant : elle part avec le ballon. Lancée, elle le prend dans sa course ; à l'arrêt, contrôle orienté vers l'avant.
            if (vf >= KC.stride) act = cur && cur.type === 'receive' && cur.runDir ? Object.assign(cur, { planDir: fd }) : { type: 'receive', runDir: norm(q.vx, q.vy), planDir: fd, planLabel: 'l’espace devant', noOT: true, label: 'Contrôle dans la course' };
            else act = { type: 'receive', orient: true, planDir: fd, planLabel: 'l’espace devant', noOT: true, label: 'Contrôle orienté vers l’avant' };
          } else {
            let pd = norm(where(pl).x - q.x, where(pl).y - q.y);
            if (KC.planAway > 0) { let no = D[0]; for (const o of D) if (hyp(o.x - q.x, o.y - q.y) < hyp(no.x - q.x, no.y - q.y)) no = o; const aw = norm(q.x - no.x, q.y - no.y); pd = norm((1 - KC.planAway) * pd.x + KC.planAway * aw.x, (1 - KC.planAway) * pd.y + KC.planAway * aw.y); }
            act = { type: 'receive', orient: true, pose: true, planDir: pd, planLabel: pl.prof.name, noOT: true, label: 'Contrôle posé → ' + pl.prof.name };
          }
        }
      } else if (q === near && !rcv) {
        // --- PORTEUSE ---
        const bl = hyp(b.x - q.x, b.y - q.y) || 1, ax = { x: (b.x - q.x) / bl, y: (b.y - q.y) / bl }, v = br.view, dG = hyp(goal.x - b.x, goal.y - b.y), f0 = fwdAt(b);
        let sh = null;
        if (KC.shOn > 0) { const s0 = shotQ(b, D, s, q.kick, 0, null), ad = norm(s0.aim.x - b.x, s0.aim.y - b.y), tx = PF.execT(ax.x * ad.x + ax.y * ad.y, bv); sh = shotQ(b, D, s, q.kick, tx, null); sh.q *= sig((KC.shTex - tx) / 6) / sig(KC.shTex / 6); }
        else sh = v && u.shotPG ? u.shotPG(b, v, q, ax, bv, W) : null;
        // les passes : à chaque partenaire, au pied (là où elle sera) ou plus loin dans sa course ; chacune jugée là où elle REJOINDRA le ballon
        let best = null, bs = 0;
        for (const e of mates) {
          const ef = fwdAt(e), run = Math.max(0, e.vx * ef.x + e.vy * ef.y), L0 = where(e), cands = [L0];
          for (const ld of [KC.lead2, KC.lead3]) if (ld > 0) cands.push(run >= 0.8 ? { x: L0.x + ef.x * ld, y: L0.y + ef.y * ld } : null);
          for (const T of [KC.dT1, KC.dT2]) cands.push(T > 0 ? toSpot(e, T) : null);
          for (let k = 0; k < cands.length; k++) {
            const L = cands[k]; if (!L) continue; const dist = hyp(L.x - b.x, L.y - b.y); if (dist < 80 || !inside(L, 20) || blocked(b.x, b.y, L)) continue;
            // dans l'espace : passe dosée pour que le ballon arrive doucement au point visé, où la partenaire doit être AVANT lui (le ballon vient à elle, elle ne court pas derrière)
            const v0 = k > 0 ? Math.min(q.kick, KC.vSp + 0.01 * dist) : 0; if (k > 0 && rt(e, L.x, L.y, e.acc) > u.travelTime(dist, v0) - KC.spLead) continue;
            const pp = kaPass(b.x, b.y, L.x, L.y, D, e, v0 || undefined), gain = (pp.x - b.x) * s, dir = norm(L.x - b.x, L.y - b.y), tex = PF.execT(ax.x * dir.x + ax.y * dir.y, bv), part = sig((tp - Wp.txP * tex - Wp.txLat) / Wp.txScale);
            const val = pp.p * (0.35 + KC.wProg * cl(gain / 300, -0.6, 1) + KC.wFree * sig((pp.M - KC.ctlT) / Wp.txScale) + KC.wShot * shotAt(pp, e, v, 12, Math.max(0, pp.M), pp.tr) - KC.wTex * tex / 60) * (inside(pp, KC.edge) ? 1 : 0.5);
            const sc = part * val;
            if (sc > bs) { bs = sc; best = { e, L, pp, gain, val, part, k, tex }; }
          }
        }
        pz.hold++;
        // une passe qu'elle n'arrive pas à frapper (elle tourne autour du ballon bien plus longtemps que prévu) : elle y renonce un moment
        if (cur && cur.type === 'pass' && !cur.oneTouch) { if (!pz.pT) pz.tex0 = cur.tex0 || 30; pz.pT = (pz.pT || 0) + 1; if (pz.pT > KC.passMax * Math.max(25, pz.tex0) + 20) { pz.noPass = m.tick + 45; pz.pT = 0; } } else pz.pT = 0;
        if (pz.noPass && m.tick < pz.noPass) { best = null; bs = 0; }
        if (PF.poss.trace) PF.poss.trace({ t: m.tick, q, best, bs, sh, tp, D });
        // 0. seule face au gardien : elle l'emmène d'un côté, puis tire dans le coin d'où elle vient (mesuré : 20 sur 20 de face comme à 40° de côté)
        // Un défenseur DANS SON DOS (plus loin du but qu'elle, derrière le ballon dans le sens du but) ne l'empêche pas de finir : seuls comptent ceux qui sont devant.
        // S'il va la rattraper (tpB < finB) et qu'elle est à moins de finD2 px du but, elle tire tout de suite.
        const gd = norm(goal.x - b.x, goal.y - b.y), lone = !mates.some((e) => hyp(e.x - b.x, e.y - b.y) < KC.finAl), front = (o) => !lone || (o.x - b.x) * gd.x + (o.y - b.y) * gd.y > KC.finBk;   // avec une partenaire à portée (finAl px), le jeu à deux reste meilleur : tout défenseur compte
        let tpF = 1e9, tpB = 1e9; for (const o of D) if (o.slot !== 0) { const ti = u.intercept(o, b, o.acc, 120).t; if (front(o)) tpF = Math.min(tpF, ti); else tpB = Math.min(tpB, ti); }
        let finGo = KC.finOn > 0 && dG < KC.finR && tpF > KC.finT && (pz.fin > m.tick - 30 || (dG > KC.finD - 25 && tpB > KC.finBE));   // pour se lancer, il faut que le poursuivant ne soit pas déjà sur elle (finBE images)
        if (finGo && !(pz.fin > m.tick - 30)) pz.fs = Math.abs(b.y) > 12 ? Math.sign(b.y) : (q.id % 2 ? 1 : -1);
        if (finGo && dG > KC.finD) {
          // le chemin jusqu'au point de tir est-il libre ? Aucun défenseur de champ ne doit pouvoir y être avant elle (à finM images près) : un poursuivant dans son dos ne compte pas, un défenseur devant elle si
          const T = { x: goal.x - s * KC.finX, y: -pz.fs * KC.finL }, dT = hyp(T.x - b.x, T.y - b.y) || 1, ux = (T.x - b.x) / dT, uy = (T.y - b.y) / dT; let ds = 0;
          while (ds < dT && hyp(goal.x - (b.x + ux * ds), goal.y - (b.y + uy * ds)) > KC.finD) ds += 10;
          for (const fr of [0.5, 1]) { const px = b.x + ux * ds * fr, py = b.y + uy * ds * fr; for (const o of D) if (o.slot !== 0 && front(o) && rt(o, px, py, o.acc) < ds * fr / KC.cV + KC.finM) finGo = false; }
        }
        if (finGo) {
          pz.fin = m.tick;
          if (dG <= KC.finD || (tpB < KC.finB && dG <= KC.finD2)) act = cur && cur.type === 'shoot' ? cur : { type: 'shoot', aim: { x: goal.x + s * 15, y: pz.fs * KC.finY }, err: errOf(q), label: 'Tir à contre-pied du gardien' };
          else { const T = { x: goal.x - s * KC.finX, y: -pz.fs * KC.finL }; act = { type: 'carry', T, path: [{ x: b.x, y: b.y }, T], label: 'Emmène le gardien d’un côté' }; }
        }
        else if (only) act = null;
        // 1. le tir
        else if (sh && (sh.q >= KC.shootQ || (sh.q >= KC.shootQP && (tp < KC.pressT || dG < KC.shootD)))
          && !(best && best.pp.p * shotAt(best.pp, best.e, v, 12, Math.max(0, best.pp.M), best.pp.tr) * best.part > sh.q + 0.1)) act = cur && cur.type === 'shoot' ? cur : { type: 'shoot', aim: sh.aim, err: errOf(q), label: 'Tir' };
        else {
          const passAct = () => (cur && cur.type === 'pass' && !cur.oneTouch && cur.mate === best.e.id && hyp(cur.aim.x - best.L.x, cur.aim.y - best.L.y) < 60 ? cur : { type: 'pass', mate: best.e.id, aim: best.L, fixed: best.k > 0, tex0: best.tex, noInstinct: true, noReflex: true, tw: 28, vEnd: best.k > 0 ? KC.vSp : KC.vEnd, err: errOf(q), label: (best.k > 0 ? 'Passe dans l’espace → ' : best.gain > KC.gainMin ? 'Passe vers l’avant → ' : 'Passe → ') + best.e.prof.name });
          // 3. avancer balle au pied : la direction la plus libre autour du sens du jeu
          let run = null, rv = -1e9;
          let away = null, av = -1e9;                                  // une direction où elle distance tout le monde (encore en avance run2D px plus loin)
          for (const an of [0, 0.45, -0.45, 0.9, -0.9]) { const d0 = rot(f0, an), c = { x: b.x + d0.x * KC.runD, y: b.y + d0.y * KC.runD }; if (!inside(c, 20)) continue; const fr = kaReach(D, c.x, c.y) - KC.runD / KC.cV, sc = fr - KC.runA * Math.abs(an) / 0.45 + (pz.an === an ? KC.runS : 0); if (fr < KC.runM) continue; c.an = an; if (sc > rv) { rv = sc; run = c; }
            const c2 = { x: cl(b.x + d0.x * KC.run2D, -hx + 25, hx - 25), y: cl(b.y + d0.y * KC.run2D, -hy + 25, hy - 25) }, fr2 = kaReach(D, c2.x, c2.y) - hyp(c2.x - b.x, c2.y - b.y) / KC.cV, sc2 = Math.min(fr, fr2) - KC.runA * Math.abs(an) / 0.45 + (pz.an === an ? KC.runS : 0); if (fr2 >= KC.run2M && sc2 > av) { av = sc2; away = c; } }
          // 2. la passe qui fait gagner du terrain sans risque part tout de suite (ou dès qu'elle était déjà engagée)
          if (best && ((best.gain >= KC.gainMin && best.pp.p >= KC.pNow && bs >= KC.vNow) || (cur && cur.type === 'pass' && !cur.oneTouch && cur.mate === best.e.id && bs >= KC.goP))) act = passAct();
          else if (away || (run && tp >= KC.engT)) { const T = away || run; pz.hold = 0; pz.cs = null; pz.an = T.an; act = { type: 'carry', T, path: [{ x: b.x, y: b.y }, T], label: 'Avance balle au pied' }; }
          // 4. un défenseur vient sur elle : elle donne tout de suite la meilleure passe qui a le temps de partir (se placer pour la frapper prend 25 à 60 images)
          else if (best && bs >= KC.goP && best.pp.p >= KC.pMin) act = passAct();
          else if (run) { pz.hold = 0; pz.cs = null; pz.an = run.an; act = { type: 'carry', T: run, path: [{ x: b.x, y: b.y }, run], label: 'Avance balle au pied' }; }
          else if (KC.fb > 0.5) act = null;
          else if (tp < KC.carryT) {
            // 5. pas de solution : elle conduit vers l'endroit qui lui donne le plus de temps et la meilleure passe
            // elle s'en va franchement, à l'opposé du défenseur le plus proche (un peu vers l'avant), et tient cette direction : chaque image gagnée
            // laisse à ses partenaires le temps de se replacer. (Avant : elle rechoisissait sa direction toutes les 15 images et restait presque sur place.)
            if (!pz.cs || m.tick >= pz.cs.until || !inside(pz.cs, 30)) {
              let no = D[0]; for (const o of D) if (hyp(o.x - b.x, o.y - b.y) < hyp(no.x - b.x, no.y - b.y)) no = o;
              const aw = norm(b.x - no.x, b.y - no.y); let bp = null, bv2 = -1e9;
              for (const an of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) { const d0 = rot(norm(aw.x + KC.escF * f0.x, aw.y + KC.escF * f0.y), an), c = { x: b.x + d0.x * KC.escD, y: b.y + d0.y * KC.escD }; if (!inside(c, 40)) continue;
                const val = kaReach(D, c.x, c.y) - KC.escD / KC.cV - 12 * Math.abs(an); if (val > bv2) { bv2 = val; bp = c; } }
              pz.cs = bp ? { x: bp.x, y: bp.y, until: m.tick + KC.escT } : null;
            }
            act = pz.cs ? { type: 'carry', T: pz.cs, path: [{ x: b.x, y: b.y }, { x: pz.cs.x, y: pz.cs.y }], label: 'Conduit vers l’espace' } : { type: 'protect', noReflex: true, C: { x: b.x, y: b.y }, R: 110, label: 'Protège le ballon' };
          }
          else act = { type: 'protect', noReflex: true, C: { x: b.x, y: b.y }, R: 110, label: 'Attend une solution' };
        }
      } else {
        // --- SANS BALLON : la meilleure place près de son rôle ---
        const src = rcv && rcv !== q ? rcv : b, old = S.spots[q.id], others = mates.filter((x) => x !== holder).map((x) => S.spots[x.id] || x), sT = Math.max(2, Math.round(KC.spotT)), rt = roleT[q.id];
        if (!old || m.tick % sT === q.id % sT) {
          let bsc = -1e9, bp = null; const nG = Math.max(1, Math.floor(KC.shR / KC.step));
          for (let ix = -nG; ix <= nG; ix++) for (let iy = -nG; iy <= nG; iy++) {
            const gx = rt.x + ix * KC.step, gy = rt.y + iy * KC.step;
            if (hyp(gx - rt.x, gy - rt.y) > KC.shR || !inside({ x: gx, y: gy }, KC.margin - 1) || (hx - gx * s) < KC.gLine - 1 || hyp(gx - src.x, gy - src.y) < KC.minD) continue;
            let sc = kaValue({ x: gx, y: gy }, src, others, D) + (old && hyp(gx - old.x, gy - old.y) < 45 ? KC.stay : 0) - hyp(gx - q.x, gy - q.y) / KC.walk + KC.dK * Math.min(1, kaNear(D, gx, gy) / 170);
            for (const O of others) if (hyp(gx - O.x, gy - O.y) < KC.apart) sc -= 0.6;
            if (sc > bsc) { bsc = sc; bp = { x: gx, y: gy }; }
          }
          S.spots[q.id] = bp || { x: rt.x, y: rt.y };
        }
        pz.hold = 0; pz.an = null; act = { type: 'support', spot: S.spots[q.id], label: 'Se place pour la suite' };
      }
      if (act) { act.pz = true; S.acts[q.id] = act; }
    }
  }
  // Point d'entrée appelé par le cerveau du match : l'action de cette joueuse, ou null (le cerveau décide comme avant).
  function act(m, br, W) {
    const t = br.p.team, P = m.ai.poss || (m.ai.poss = [{ spots: {} }, { spots: {} }]), S = P[t];
    if (S.tick !== m.tick) plan(m, t, S, W);
    return S.acts[br.p.id] || null;
  }
  PF.poss = { act, K: K0, kaPass, kaValue, shotQ: (from, D, s, kick, tex, kAt, K) => { const o = KC; KC = K || K0; const r = shotQ(from, D, s, kick, tex, kAt); KC = o; return r; }, keeperAt };
})();
