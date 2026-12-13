/* IA en couches : perception → lecture du jeu → collectif → décision → exécution.
   Chaque couche lit les attributs du joueur EN DIRECT (modifiables pendant le match).
   L'IA ne produit que des touches (8 directions + tir), comme un humain. */
(function () {
  const PF = window.PF, F = PF.F, E = PF.engine;
  const hyp = Math.hypot, clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  const norm = (x, y) => { const l = hyp(x, y) || 1; return { x: x / l, y: y / l }; };
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.4;
  // Bruit lisse (ne tremble pas d'une image à l'autre) : erreur de perception persistante
  const nz = (seed, t) => Math.sin(t * 0.023 + seed) * 0.6 + Math.sin(t * 0.057 + seed * 1.7) * 0.4;
  const ZERO = { dx: 0, dy: 0, k: false };

  // Repères de formation 2-2-1 (attaque vers +x) : gardien, déf. G, déf. D, milieu G, milieu D, attaquant
  const FORM = [[-0.95, 0], [-0.64, -0.4], [-0.64, 0.4], [-0.3, -0.45], [-0.3, 0.45], [-0.02, 0]];
  const ROLE_LABEL = { porteur: 'Porteur', presseur: 'Presseur', soutien: 'Soutien', marquage: 'Marquage', couverture: 'Couverture', gardien: 'Gardien', zone: 'Zone', largeur: 'Largeur', profondeur: 'Profondeur' };
  const RUNS = { run: 1, givego: 1 };

  /* ---------- Poids de l'IA (réglés à la main puis optimisés automatiquement, voir outils/optimise.js) ---------- */
  const DEF = {
    shootBase: 0.12, passBase: 0.4906, passVal: 0.1302, passKeep: 0.35, passUrgent: 0.35, passRun: 0.17, passPlan: 0.25,
    turnK: 0.7741, switchB: 0.15, dribBase: 0.22, dribFree: 0.45, dribPress: 0.25, dribBlocked: 0.25, tempo: 0.45, clearK: 0.45,
    chaseFirst: 0.75, chaseIntercept: 0.45, pressInt: 0.35, supportBase: 0.2305, supportCarrierB: 0.25, runBase: 0.2, widthBase: 0.25,
    givego: 0.8708, markBase: 0.4, coverBase: 0.3, homeBase: 0.2, hystOn: 0.4823, hystOff: 0.15, keepCur: 0.4562,
    supDist: 190, supCrowd: 0.3, supAxis: 0.25, supLane: 0.45, widthY: 0.78, blockedGap: 110, urgentT: 35,
    instinctCos: 0.9583, tolPass: 0.9137, depthOff: 70,
    // Conduite de balle et arrêt — valeurs optimisées sur les exercices (outils/optimise-exercices.js)
    carrySpeed: 0.6785, vMin: 0.9979, brakeK: 0.0069, turnLook: 65.9035, turnSlow: 0.1147, behindTol: 0.5287, alignTol: 0.3358,
    orbitStep: 0.2432, orbitR: 2.5431, latGain: 0.3999, gapGain: 0.0047, stopLead: 0.4249, techErr: 0.25,
    // Anticipation physique (simulation mentale des prochaines touches) — à optimiser sur les exercices
    // Anticipation + amortissement : valeurs optimisées sur les 4 exercices (outils/optimise-exercices.js)
    mpcH: 19.5414, mpcSplit: 5.7606, mpcProg: 2.5407, mpcGap: 0.2367, mpcGapMax: 6.5437, mpcHit: 41.4886, mpcVel: 13.6395, mpcVelK: 0.0084, mpcStop: 79.4263, mpcEvery: 3.8258, mpcLat: 0.7095, mpcCorner: 0.0018, mpcBehind: 14.8258, mpcZone: 7.6413, mpcTurnRate: 1.4162, mpcLatD: 82.0562, mpcLook: 52.4854, mpcSwitch: 0.745, latD: 0,
    // Notion d'obstacle : contournement planifié et zone de répulsion autour des plots (et plus tard des adversaires)
    planClear: 37.7994, planDist: 22.3555, mpcClearR: 14.6926, mpcClear: 0.0179, mpcClearP: 17.8468,
    // Protection : l'adversaire est un obstacle qui bouge (prédit dans la simulation mentale)
    precK: 0.6, kickCarry: 0.0523, orbitPrec: 0.708, orbitMax: 0.5959, orbitHyst: 0.4, strideSlack: 6, strideLat: 0.3, strideNear: 70, orientDist: 13.877, orientBack: 0.5492, orientLead: 18.533, orientQ: 0.9945, orientStill: 0.3, orientSideK: 0.75, orientSideC: 0.2, kickSettle: 2, poseOn: 0, poseCtl: 25, passVEnd: 1.6, dvK: 0, dvNeed: 25, possOn: 0, finMatch: 0, netOn: 0, netCarry: 0, netId: 0, gkOn: 1, gkShotV: 2.2, gkLead: 2, gkWide: 30, gkOut: 70, gkIn: 22, gkNear: 160, gkFar: 420, rcvHold: 0, rcvPlan: 0, rcvPlanP: 0.6, rcvPlanFwd: 0, orientSpeed: 2.9442, strideBrake: 0, strideAhead: 40, passOrbit: 1.1788, recvOff: 1.3812, recvArrive: 0.1855, passBehind: -4.4268, passThrough: 16.6119, kickComp: 1.0012, leadTrigger: 63.9506, leadAhead: 0.2011, zoneWait: 70, throughVEnd: 1.2, shotPrep: 159.333, tackleThrough: 25, tackleReach: 3, tackleAhead: 6, shotPrecK: 0.5871, shotTol: 0.9311, gkReact: 6, postSafe: 30, postK: 1.5, oneTouchBack: 0.8845, oneTouchLead: 0.8476, oneTouchTol: 0.7232, readBack: 27.4143, readSide: 12.4423, readWait: 65.558, crossVEnd: 1.9345, ffDist: 114.5247, ffKeeper: 138.0183, throughLead: 10, throughSide: 12, throughRelease: 40, throughMargin: 130, leadVEnd: 2.9956, stuckT: 276.8586, stuckS: 20.0001, ctrlMaxDev: 0.3, reflexK: 0.0001, laneMates: 0.0006, holdU: 0.15, xtOn: 1, xtNet: 1, xtK: 1.1142, xtPow: 1, xtRisk: 0.7762, xtGain: 6.236, xtCarry: 1.2841, cLook: 1.4452, dmVal: 0.2205, dmFree: 0.3, dmNear: 260, dmClose: 1, dmCrowd: 0.3, dmSpread: 130, dmGG: 1, dmTop: 10, dmRoles: 0, execRisk: 0, kickLat: 14, kickTurn: 46, recvLat: 8, holdRisk: 1, holdT: 25, spRun: 1, spCells: 1, spAdv: 12, dmFollow: 1, dmMarkR: 90, dmLag: 25, dmDrag: 0, dmMin: 150, dmOn: 1, dmT: 0.1, dmBase: 0.3, dmProg: 1, dmBeyond: 0.8, dmBack: 0.6, dmRun: 0.1, dmHyst: 0.05, otOn: 1, otPow: 0.9913, otMinP: 0.9, fwOn: 0, fwT: 30, fwTop: 4, fwK: 1, fwRel: 1, itOn: 1, itStill: 8, itAway: 15, itV: 1, rtOn: 1, rtK: 0, rtBlock: 45, rtSoft: 140, rtPen: 4, rtLambda: 0.0002, rtLead: 8, rtEvery: 10, rtPath: 1, rtAhead: 110, rtBonus: 0.3, rtMate: 0, rtMateN: 0, rtMateD: 300, rtHyst: 0, rtHystP: 0, rtEdge: 0, rtEdgePen: 2, rtLook: 0, rtExec: 0, rtGate: 28,
    orbitGap: 6, orbitLead: 16, orbitArrive: 0.25,
    rlOn: 0, rlK: 0.8, rlArr: 0.1, rlLead: 18, rlRun: 30, rlMax: 90, rlTurn: 0, rlSafe: 30, rlAhead: 60, rlPush: 0.4, rlLate: 12, rlNoBack: 1, psShot: 0, otShot: 0, otShotAng: 1.2,
    vmAlt: 0, sxOn: 1, sxK: 1, sxMin: 0, sxV: 0, txOn: 1, txK: 0, txP: 0.549, txLat: -6.3, txScale: 14.4, otFree: 1, otBack: 1.1133, otLead: 6.3546, otSafe: 10, otTime: 0.032, otArrive: 0.4274, otTol: 0.5584, otWait: 1, otAlign: 0.9995, otMaxAng: 1.6, otDist: 140, carryMpc: 1, mpcAimLat: 0.3, carryPath: 1, avOn: 1, avScan: 191.2113, avReact: 14.9466, avClear: 13.4236, avH: 20.0005, avProg: 2.9049, avRisk: 0.3549, avHyst: 0.1671, avEvery: 11.3212, avR: 58.2412, avP: 0.468, avK: 0.2803, avTouch: 134.9443, avChaseD: 35.6275, psOn: 1, psEvery: 10, psGate: 1, psRange: 520, psIdle: 10, psOrient: 1, psBonus: 0.12, look: 0.3293, tempOpt: 0.35, cBase: 0.3562, progK: 0.25, hystCarry: 0.15, carryV: 1.8, carryH: 54.1299, pBase: 0.3, pVal: 0.5, pRisk: 1.3567, pFree: 0.0178, freeT: 40, pMargin: 12, pScale: 6, turnT: 20, readNoise: 25, spaceK: 0.0765, spaceDist: 60, spaceAway: 2.5408, spaceRace: 55.3791,
    protOpp: 0.1107, protRange: 49.2515, protOut: 0.8281, protMargin: 59.9674, protTouch: 3.5711,
    protH: 46.4642, protSplit: 9.5388, protEvery: 2.228, protGap: 0.0101, protGapMax: 19.9998
  };
  const W_ = (m, team) => (m && m.wt && m.wt[team]) || PF.aiParams;
  PF.aiParams = PF.aiParams || { ...DEF };
  PF.aiDefaults = DEF;
  function attrs(p) { const a = p.prof.attr, o = {}; for (const k in a) o[k] = a[k] / 100; return o; }
  function clampField(pt, m = 0) {
    pt.x = Math.max(-F.W + m, Math.min(F.W - m, pt.x)); pt.y = Math.max(-F.H + m, Math.min(F.H - m, pt.y)); return pt;
  }

  /* ---------- 1. PERCEPTION ---------- */
  function perceive(m, br, A) {
    const p = br.p, t = m.tick;
    const delay = 1 + Math.round((1 - A.reaction) * 12);
    const h = E.snapshot(m, delay);
    let near = 1e9;
    for (const q of m.players) if (q.team !== p.team) { const o = (q.id + 1) * 4; near = Math.min(near, hyp(h[o] - p.x, h[o + 1] - p.y)); }
    const pressure = clamp01(1 - (near - 30) / 70);
    const stress = 1 + pressure * (1 - A.sangfroid) * 1.5;           // le stress amplifie toutes les erreurs
    let fx = p.vx, fy = p.vy; if (hyp(fx, fy) < 0.3) { fx = h[0] - p.x; fy = h[1] - p.y; }
    const f = norm(fx, fy);
    const blind = A.vision < 0.6 ? Math.cos((100 + A.vision * 130) * Math.PI / 180) : -2; // angle mort
    const comp = delay * A.anticipation;                              // compense une partie du retard
    const bd = hyp(h[0] - p.x, h[1] - p.y), bs = (1 - A.vision) * 0.06 * bd * stress, vk = 1 + (1 - A.anticipation) * 0.35 * nz(br.seed + 5, t);
    const ball = { x: h[0] + h[2] * comp + bs * nz(br.seed, t), y: h[1] + h[3] * comp + bs * nz(br.seed + 2, t), vx: h[2] * vk, vy: h[3] * vk };
    const mates = [], opps = [];
    for (const q of m.players) {
      if (q === p) continue;
      const o = (q.id + 1) * 4, d = hyp(h[o] - p.x, h[o + 1] - p.y);
      const seen = d < 60 || ((h[o] - p.x) * f.x + (h[o + 1] - p.y) * f.y) / (d || 1) >= blind;
      const sg = (1 - A.vision) * 0.12 * d * stress;
      const e = { id: q.id, q, seen, vx: h[o + 2], vy: h[o + 3],
        x: h[o] + h[o + 2] * comp * 0.7 + sg * nz(br.seed + q.id * 3.1, t),
        y: h[o + 1] + h[o + 3] * comp * 0.7 + sg * nz(br.seed + q.id * 5.3, t) };
      (q.team === p.team ? mates : opps).push(e);
    }
    return { me: { x: p.x, y: p.y, vx: p.vx, vy: p.vy }, ball, mates, opps, pressure, stress, delay, s: p.team === 0 ? 1 : -1, tick: t, seed: br.seed, m, team: p.team };
  }

  /* ---------- 2. LECTURE DU JEU ---------- */
  function reachTime(e, tx, ty, acc) {
    const dx = tx - e.x, dy = ty - e.y, d = hyp(dx, dy), vmax = acc * 24;
    if (d < 1) return 0;
    const va = (e.vx * dx + e.vy * dy) / d;
    return Math.max(0, d - F.PR - F.BR) / vmax + 12 * (1 - Math.max(-1, Math.min(1, va / vmax)));
  }
  // Premier instant où le joueur peut atteindre le ballon sur sa trajectoire prédite
  // (BK[t] = distance parcourue par le ballon en t images pour 1 px/image de vitesse : même calcul que E.predictBall, précalculé)
  const BK = Array.from({ length: 201 }, (_, t) => (1 - Math.pow(F.BDAMP, t)) / (1 - F.BDAMP));
  const cx = (x) => Math.max(-F.W + 5, Math.min(F.W - 5, x)), cy = (y) => Math.max(-F.H + 5, Math.min(F.H - 5, y));
  function intercept(e, ball, acc, maxT) {
    for (let t = 0; t <= maxT; t += 3) {
      const k = BK[t], x = cx(ball.x + ball.vx * k), y = cy(ball.y + ball.vy * k);
      if (reachTime(e, x, y, acc) <= t) return { t, x, y };
    }
    const k = BK[maxT], x = cx(ball.x + ball.vx * k), y = cy(ball.y + ball.vy * k);
    return { t: maxT + reachTime(e, x, y, acc), x, y };
  }
  // 1 = ligne libre, 0 = un adversaire vu peut couper la trajectoire
  // Images pour que le ballon frappé à v0 parcoure d (Infinity s'il n'y arrive jamais)
  function travelTime(d, v0) { const q = 1 - d * (1 - F.BDAMP) / v0; return q <= 0.02 ? Infinity : Math.log(q) / Math.log(F.BDAMP); }
  // Force de passe : le ballon doit arriver avec une vitesse résiduelle faible (v0 = v_fin + 0,01·D)
  function passSpeed(D, kick, vEnd = 1.6) { return Math.max(0.35 * kick, Math.min(kick, vEnd + (1 - F.BDAMP) * D)); }
  function laneClear(ax, ay, bx, by, opps, v0 = 5) {
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1, L = Math.sqrt(L2), R = (F.PR + F.BR) * 0.8;
    if (travelTime(L, v0) === Infinity) return 0;
    let c = 1;
    for (const o of opps) {
      if (!o.seen) continue;
      const t = ((o.x - ax) * dx + (o.y - ay) * dy) / L2; if (t < 0 || t > 1.05) continue;
      const dp = hyp(o.x - ax - dx * t, o.y - ay - dy * t), reach = R + Math.min(200, travelTime(t * L, v0)) * 1.0;
      c = Math.min(c, clamp01((dp - R) / Math.max(1, reach - R)));
    }
    return c;
  }
  /* Passe de A vers B, telle que mesurée au quatre contre deux (14 000 passes imposées) : la chance qu'elle arrive (p), le point où la
     receveuse rejoint le ballon (elle va à sa rencontre), l'instant (tr) et l'avance M qu'elle y aura sur l'adversaire le plus proche. */
  const ARR = { c0: -1.2731, m: 0.2008, t: 3.2521 };
  function arrPass(ax, ay, bx, by, opps, rec, v0) {
    const dx = bx - ax, dy = by - ay, L = hyp(dx, dy); if (L < 1) return { p: 1, x: bx, y: by, tr: 0, M: 0 }; const ux = dx / L, uy = dy / L;
    let sr = L;
    if (rec) for (let s = 40; s <= L; s += 20) { const t = travelTime(s, v0); if (t === Infinity) break; if (reachTime(rec, ax + ux * s, ay + uy * s, rec.acc) <= t) { sr = s; break; } }
    let mg = 1e9;
    for (const o of opps) { if (o.seen === false) continue; for (let s = 0; s <= sr - 10; s += 20) { const t = travelTime(s, v0); if (t === Infinity) break; const g = reachTime(o, ax + ux * s, ay + uy * s, o.q ? o.q.acc : o.acc) - t; if (g < mg) mg = g; } }
    let se = sr, tr = travelTime(se, v0); while (tr === Infinity && se > 20) { se -= 20; tr = travelTime(se, v0); }
    const x = ax + ux * se, y = ay + uy * se;
    let M = 1e9; for (const o of opps) { if (o.seen === false) continue; M = Math.min(M, reachTime(o, x, y, o.q ? o.q.acc : o.acc) - tr); }
    return { p: 1 / (1 + Math.exp(-(ARR.c0 + ARR.m * Math.max(-20, Math.min(25, mg)) + ARR.t * Math.min(tr, 100) / 100))), x, y, tr, M };
  }
  // Un coéquipier VU posé sur la trajectoire bloque aussi le ballon : 1 = rien sur la ligne, 0 = coéquipier dessus
  function mateClear(ax, ay, bx, by, v, skip) {
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1, R = F.PR + F.BR + 2; let c = 1;
    for (const e of v.mates) { if (!e.seen || e.id === skip) continue; const t = ((e.x - ax) * dx + (e.y - ay) * dy) / L2; if (t <= 0 || t >= 1) continue;
      const dp = Math.hypot(e.x - ax - dx * t, e.y - ay - dy * t); c = Math.min(c, clamp01((dp - R) / 12)); }
    return c;
  }
  const minOppDist = (pt, v) => { let d = 1e9; for (const o of v.opps) if (o.seen) d = Math.min(d, hyp(o.x - pt.x, o.y - pt.y)); return d; };
  /* Carte de valeur du terrain (js/valeur.js), apprise sur nos propres matchs : chance de marquer avant de perdre le
     ballon quand on l'a à cet endroit. Lue par interpolation, dans le repère de l'équipe qui attaque vers s.
     fieldValue renvoie une valeur 0..1 : (valeur / valeur max) ^ xtPow — l'exposant < 1 redonne du relief loin du but,
     là où les valeurs brutes sont toutes petites (avancer de son camp vers le milieu doit déjà « valoir » quelque chose). */
  let VMAP = null, VMAX = 0, NMIN = 0, NMAX = 1;
  function valueMap() {
    if (VMAP === null) {
      VMAP = PF.valueMap || false;
      if (!VMAP && typeof require === 'function') { try { require('./valeur.js'); VMAP = PF.valueMap || false; } catch (e) { VMAP = false; } }
      if (VMAP) { VMAX = Math.max(...VMAP.att); NMIN = Math.min(...VMAP.net); NMAX = Math.max(...VMAP.net); }
    }
    return VMAP;
  }
  // Deux cartes peuvent cohabiter (pour comparer une nouvelle carte en duel) : PF.valueMap, et PF.valueMapAlt pour l'équipe dont le
  // réglage vmAlt vaut 1. useMap() est appelé avant de faire réfléchir chaque joueur.
  let VSETS = null, VCUR = 0;
  function useMap(alt) {
    if (!alt && !VCUR) return;
    valueMap(); if (!VSETS) VSETS = [{ M: VMAP, VMAX, NMIN, NMAX }, null];
    if (alt && !VSETS[1] && PF.valueMapAlt) { const M = PF.valueMapAlt; VSETS[1] = { M, VMAX: Math.max(...M.att), NMIN: Math.min(...M.net), NMAX: Math.max(...M.net) }; }
    const S = (alt && VSETS[1]) || VSETS[0]; VMAP = S.M; VMAX = S.VMAX; NMIN = S.NMIN; NMAX = S.NMAX; VCUR = alt && VSETS[1] ? 1 : 0;
  }
  function rawValue(x, y, s, key = 'att') {
    const M = valueMap(); if (!M) return 0;
    const a = M[key], gx = Math.max(0, Math.min(M.NX - 1, (x * s + F.W) / (2 * F.W) * M.NX - 0.5)), gy = Math.max(0, Math.min(M.NY - 1, (y * s + F.H) / (2 * F.H) * M.NY - 0.5));
    const x0 = Math.floor(gx), y0 = Math.floor(gy), x1 = Math.min(M.NX - 1, x0 + 1), y1 = Math.min(M.NY - 1, y0 + 1), fx = gx - x0, fy = gy - y0;
    return (a[y0 * M.NX + x0] * (1 - fx) + a[y0 * M.NX + x1] * fx) * (1 - fy) + (a[y1 * M.NX + x0] * (1 - fx) + a[y1 * M.NX + x1] * fx) * fy;
  }
  // xtNet = 1 : on lit la carte « nette » (buts pour − contre attendus) : elle monte déjà régulièrement dans notre camp,
  // parce que s'éloigner de son but réduit ce qu'on risque en perdant le ballon ; xtNet = 0 : carte d'attaque seule.
  function fieldValue(pt, s, W) {
    if (!valueMap()) return 0;
    const k = W.xtNet ? (rawValue(pt.x, pt.y, s, 'net') - NMIN) / (NMAX - NMIN) : rawValue(pt.x, pt.y, s) / VMAX;
    return Math.pow(clamp01(k), W.xtPow);
  }
  // Ce que coûte une perte de balle selon l'endroit : la valeur du terrain vue par l'ADVERSAIRE à cet endroit.
  // Facteur autour de 1 (perte devant notre but : jusqu'à 1 + xtRisk ; devant le leur : 1 − xtRisk).
  function lossFactor(pt, v, W) { return W.xtOn && W.xtRisk && valueMap() ? 1 + W.xtRisk * (2 * fieldValue(pt, -v.s, W) - 1) : 1; }
  // Valeur nette du terrain ramenée à 0..1, sans aucun réglage : l'étalon des exercices (progression, coût d'une perte)
  function net01(pt, s) { return valueMap() ? clamp01((rawValue(pt.x, pt.y, s, 'net') - NMIN) / (NMAX - NMIN)) : clamp01((pt.x * s + F.W) / (2 * F.W)); }
  function posValue(pt, v) {
    const W = W_(v.m, v.team), open = clamp01(minOppDist(pt, v) / 130);
    if (W.xtOn && valueMap()) return W.xtK * fieldValue(pt, v.s, W) + 0.4 * open;
    const prog = clamp01((pt.x * v.s + F.W) / (2 * F.W));
    return 0.5 * prog + 0.4 * open + (hyp(pt.x - v.s * F.W, pt.y) < 300 ? 0.2 : 0);
  }
  /* CARTE DES CHEMINS (« où ça mène ») : ce que la carte de maîtrise ne dit pas au porteur. La maîtrise répond à « qui arrive
     le premier ici ? » — utile pour une passe, pas pour conduire : seul face à un bloc, tout ce qui est devant « appartient »
     à l'adversaire. Ici on lit l'espace TEL QU'IL EST : une case est fermée si un adversaire est dessus (rtBlock px, en comptant
     un peu de sa course), chère s'il est proche (jusqu'à rtSoft px). Puis la valeur du terrain « remonte » de case en case à
     travers l'espace ouvert, en perdant rtLambda par px parcouru : R(case) = la meilleure valeur qu'on peut atteindre d'ici,
     moins le chemin pour y aller. Devant un mur, R est plus fort du côté de l'ouverture, même si elle est loin.
     Retour : { NX, NY, R, blk } ; at(pt) lit R (interpolé), blocked(pt) dit si la case est fermée. */
  const RT_NX = 40, RT_NY = 18, RT_BASE = {};
  function routeMap(opps, s, W) {
    const NX = RT_NX, NY = RT_NY, n = NX * NY, cw = 2 * F.W / NX, ch = 2 * F.H / NY, R = new Float32Array(n), pen = new Float32Array(n), blk = new Uint8Array(n);
    // valeur du terrain de chaque case : elle ne dépend que du sens d'attaque et de deux réglages → calculée une fois
    const bk = VCUR + (s > 0 ? 'a' : 'b') + W.xtPow + '/' + W.xtNet; let base = RT_BASE[bk];
    if (!base) { base = RT_BASE[bk] = new Float32Array(n); for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) base[j * NX + i] = fieldValue({ x: -F.W + (i + 0.5) * cw, y: -F.H + (j + 0.5) * ch }, s, W); }
    const ox = opps.map((o) => o.x + (o.vx || 0) * W.rtLead), oy = opps.map((o) => o.y + (o.vy || 0) * W.rtLead), rb2 = W.rtBlock * W.rtBlock;
    const heap = [], push = (i) => { let k = heap.length; heap.push(i); while (k > 0) { const q = (k - 1) >> 1; if (R[heap[q]] >= R[heap[k]]) break; const t = heap[q]; heap[q] = heap[k]; heap[k] = t; k = q; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { let b = k; const l = 2 * k + 1, r = l + 1; if (l < heap.length && R[heap[l]] > R[heap[b]]) b = l; if (r < heap.length && R[heap[r]] > R[heap[b]]) b = r; if (b === k) break; const t = heap[b]; heap[b] = heap[k]; heap[k] = t; k = b; } } return top; };
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const x = -F.W + (i + 0.5) * cw, y = -F.H + (j + 0.5) * ch, c = j * NX + i; let d2 = 1e12;
      for (let k = 0; k < ox.length; k++) { const dx = ox[k] - x, dy = oy[k] - y, dd = dx * dx + dy * dy; if (dd < d2) d2 = dd; }
      if (d2 < rb2) { blk[c] = 1; R[c] = -1; continue; }
      pen[c] = 1 + W.rtPen * clamp01((W.rtSoft - Math.sqrt(d2)) / Math.max(1, W.rtSoft - W.rtBlock));
      if (W.rtEdge > 0) { const de = Math.min(F.H - Math.abs(y), F.W - Math.abs(x)); if (de < W.rtEdge) pen[c] += W.rtEdgePen * (1 - de / W.rtEdge); }   // longer une ligne coûte : le tracé garde ses distances avec les bords
      R[c] = base[c]; push(c);
    }
    const done = new Uint8Array(n), lam = W.rtLambda, dg = Math.hypot(cw, ch);
    while (heap.length) {
      const c = pop(); if (done[c]) continue; done[c] = 1;
      const i = c % NX, j = (c - i) / NX;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= NX || b >= NY) continue;
        const q = b * NX + a; if (blk[q] || done[q]) continue;
        if (di && dj && (blk[j * NX + a] || blk[b * NX + i])) continue;                 // pas de diagonale qui rase un coin fermé
        const r = R[c] - lam * (di && dj ? dg : di ? cw : ch) * pen[q];
        if (r > R[q]) { R[q] = r; push(q); }
      }
    }
    for (let c = 0; c < n; c++) if (blk[c]) {   // case fermée : un peu moins que sa meilleure voisine ouverte (pour lire R partout)
      const i = c % NX, j = (c - i) / NX; let best = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= NX || b >= NY) continue; const q = b * NX + a; if (!blk[q] && R[q] > best) best = R[q]; }
      R[c] = Math.max(0, best - 0.1);
    }
    const cell = (pt) => Math.max(0, Math.min(NY - 1, Math.floor((pt.y + F.H) / ch))) * NX + Math.max(0, Math.min(NX - 1, Math.floor((pt.x + F.W) / cw)));
    const at = (pt) => {
      const gx = Math.max(0, Math.min(NX - 1, (pt.x + F.W) / cw - 0.5)), gy = Math.max(0, Math.min(NY - 1, (pt.y + F.H) / ch - 0.5));
      const x0 = Math.floor(gx), y0 = Math.floor(gy), x1 = Math.min(NX - 1, x0 + 1), y1 = Math.min(NY - 1, y0 + 1), fx = gx - x0, fy = gy - y0;
      return (R[y0 * NX + x0] * (1 - fx) + R[y0 * NX + x1] * fx) * (1 - fy) + (R[y1 * NX + x0] * (1 - fx) + R[y1 * NX + x1] * fx) * fy;
    };
    // valeur « où ça mène » au bout d'une conduite de A vers B : lue au dernier point avant une case fermée (on ne traverse pas un mur)
    const along = (A, B) => { const L = hyp(B.x - A.x, B.y - A.y), N = Math.max(1, Math.ceil(L / 16)); let last = A; for (let k = 1; k <= N; k++) { const q = { x: A.x + (B.x - A.x) * k / N, y: A.y + (B.y - A.y) * k / N }; if (blk[cell(q)]) break; last = q; } return at(last); };
    // Le chemin lui-même, depuis A : de case en case vers la voisine qui « mène » le mieux, puis lissé (on coupe tout droit
    // quand la ligne droite ne passe pas plus près des adversaires que le tracé). Longueur limitée à maxLen px.
    const ctr = (c) => ({ x: -F.W + (c % NX + 0.5) * cw, y: -F.H + (Math.floor(c / NX) + 0.5) * ch });
    const clear = (P, Q, lim) => { const L = hyp(Q.x - P.x, Q.y - P.y), N = Math.max(1, Math.ceil(L / 14)); for (let k = 1; k < N; k++) { const c = cell({ x: P.x + (Q.x - P.x) * k / N, y: P.y + (Q.y - P.y) * k / N }); if (blk[c] || pen[c] > lim) return false; } return true; };
    const path = (A, maxLen = 300) => {
      let c = cell(A); if (blk[c]) return null;
      const raw = [{ x: A.x, y: A.y, p: pen[c] }], seen = new Set([c]); let len = 0;
      for (let k = 0; k < 80 && len < maxLen + 60; k++) {
        const i = c % NX, j = (c - i) / NX; let best = -1, bR = R[c];
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = i + di, b = j + dj; if ((!di && !dj) || a < 0 || b < 0 || a >= NX || b >= NY) continue; const q = b * NX + a; if (blk[q] || seen.has(q) || (di && dj && (blk[j * NX + a] || blk[b * NX + i]))) continue; if (R[q] > bR) { bR = R[q]; best = q; } }
        if (best < 0) break; c = best; seen.add(c); const q = ctr(c), l = raw[raw.length - 1]; len += hyp(q.x - l.x, q.y - l.y); raw.push({ x: q.x, y: q.y, p: pen[c] });
      }
      if (raw.length < 2) return null;
      const out = [raw[0]]; let i = 0;
      while (i < raw.length - 1) { let j = raw.length - 1; for (; j > i + 1; j--) { let lim = 1; for (let k = i; k <= j; k++) lim = Math.max(lim, raw[k].p); if (clear(raw[i], raw[j], lim + 0.15)) break; } out.push(raw[j]); i = j; }
      // coupe à maxLen
      const res = [{ x: out[0].x, y: out[0].y }]; let rest = maxLen;
      for (let k = 1; k < out.length && rest > 0; k++) { const a = out[k - 1], b = out[k], L = hyp(b.x - a.x, b.y - a.y); if (L <= rest) { res.push({ x: b.x, y: b.y }); rest -= L; } else { res.push({ x: a.x + (b.x - a.x) * rest / L, y: a.y + (b.y - a.y) * rest / L }); rest = 0; } }
      return res.length > 1 ? res : null;
    };
    return { NX, NY, R, blk, at, along, path, cell, blocked: (pt) => !!blk[cell(pt)] };
  }
  // carte des chemins de l'équipe, refaite au plus toutes les rtEvery images (partagée par ses joueurs)
  function teamRoute(m, v, W) {
    const T = m.ai && m.ai.teams && m.ai.teams[v.team]; if (!T) return routeMap(v.opps, v.s, W);
    if (!T.rt || m.tick - T.rt.tick >= W.rtEvery || m.tick < T.rt.tick) T.rt = { tick: m.tick, map: routeMap(v.opps, v.s, W) };
    return T.rt.map;
  }
  const AIMS = [-0.8, -0.55, -0.3, 0, 0.3, 0.55, 0.8];
  function shotQuality(pt, v, kick = 5) {
    const gx = v.s * F.W; let best = { q: 0, aim: { x: gx, y: 0 } };
    const ang = Math.abs(Math.atan2(F.GY - pt.y, gx - pt.x) - Math.atan2(-F.GY - pt.y, gx - pt.x));
    const angF = 0.4 + 0.6 * clamp01(Math.min(ang, 2 * Math.PI - ang) / 0.5);
    for (const ay of AIMS) {
      const aim = { x: gx, y: ay * F.GY }, d = hyp(aim.x - pt.x, aim.y - pt.y), distF = clamp01(1 - (d - 120) / 380);
      const q = distF * angF * (0.25 + 0.75 * laneClear(pt.x, pt.y, aim.x, aim.y, v.opps, kick));
      if (q > best.q) best = { q, aim };
    }
    return best;
  }
  // « Le cerveau connaît son corps », pour le tir : chance de MARQUER mesurée sur 200 matchs de 5 contre 5 sans gardien (5 300 tirs
  // imposés, outils/tir-match.js). Elle dépend surtout de la marge du défenseur le mieux placé sur la trajectoire (images d'avance
  // du ballon sur lui), du temps qu'il me faut pour frapper (table TX), du presseur et des défenseurs dans le couloir.
  // Renvoie le meilleur des points visés. Au-delà de la portée de la frappe, la chance est nulle.
  const SX = /*TIR*/{ c0: -0.8436, lm: 0.04734, tex: -0.03624, tp: 0.01149, gd: 0.05204, nb: -1.3593 }/*FINTIR*/;
  function shotP(pt, v, p, ax, bv) {
    const gx = v.s * F.W, gd = hyp(gx - pt.x, pt.y); let best = { q: 0, aim: { x: gx, y: 0 } };
    let tp = 120; for (const o of v.opps) if (o.seen) tp = Math.min(tp, intercept(o, v.ball, o.q.acc, 120).t);
    for (const ay of AIMS) {
      const aim = { x: gx, y: ay * F.GY }, d = hyp(aim.x - pt.x, aim.y - pt.y), dx = (aim.x - pt.x) / d, dy = (aim.y - pt.y) / d;
      if (travelTime(d, p.kick) === Infinity) continue;                                   // hors de portée
      let lm = 99, nb = 0;
      for (const o of v.opps) if (o.seen) {
        for (let k = 20; k <= d; k += 15) { const mg = reachTime(o, pt.x + dx * k, pt.y + dy * k, o.q.acc) - travelTime(k, p.kick); if (mg < lm) lm = mg; }
        const al = (o.x - pt.x) * dx + (o.y - pt.y) * dy, la = Math.abs(-(o.x - pt.x) * dy + (o.y - pt.y) * dx); if (al > 0 && al < d && la < 60) nb++;
      }
      const tex = Math.min(110, execT(ax.x * dx + ax.y * dy, bv));
      const z = SX.c0 + SX.lm * Math.max(-30, Math.min(30, lm)) + SX.tex * tex + SX.tp * Math.max(0, Math.min(90, tp)) + SX.gd * Math.min(700, gd) / 100 + SX.nb * Math.min(3, nb);
      const q = 1 / (1 + Math.exp(-z));
      if (q > best.q) best = { q, aim };
    }
    return best;
  }
  // … et face à un GARDIEN (format de référence) : chance de marquer mesurée sur 24 000 tirs en situation (outils/tir-gardien.js),
  // au point du but que « shotAim » lit comme le meilleur. Elle dépend de la marge du gardien (images de retard sur le ballon), du temps
  // qu'il me faut pour frapper (table TX — d'où l'intérêt des frappes en un temps), du presseur, des défenseurs sur la trajectoire et de la distance.
  // texFix / tpFix : temps de frappe et presseur imposés (pour juger un endroit où un partenaire recevrait et frapperait en un temps).
  const SXG = /*TIRG*/{ c0: 0.596, mk: 0.0675, mkp: -0.076, tex: -0.051, tp: 0.0185, lmf: 0.0535, gd: -0.935 }/*FINTIRG*/;
  function shotPG(pt, v, p, ax, bv, W, texFix, tpFix) {
    const gx = v.s * F.W, gd = hyp(gx - pt.x, pt.y), sa = shotAim(v, pt, p.kick, W); if (!sa) return { q: 0, aim: { x: gx, y: 0 } };
    const aim = sa.aim, d = hyp(aim.x - pt.x, aim.y - pt.y), dx = (aim.x - pt.x) / d, dy = (aim.y - pt.y) / d;
    if (travelTime(d, p.kick) === Infinity) return { q: 0, aim };
    let kp = null, kd = 1e9, lmf = 99, tp = 120;
    for (const o of v.opps) if (o.seen) { const g = hyp(o.x - gx, o.y); if (g < kd) { kd = g; kp = o; } }      // le « gardien » : l'adversaire le plus près de son but (comme shotAim)
    for (const o of v.opps) if (o.seen) {
      if (tpFix == null) tp = Math.min(tp, intercept(o, v.ball, o.q.acc, 120).t);
      if (o === kp) continue;
      for (let k = 20; k <= d; k += 15) { const tb = travelTime(k, p.kick); if (tb === Infinity) break; const mg = reachTime(o, pt.x + dx * k, pt.y + dy * k, o.q.acc) - tb; if (mg < lmf) lmf = mg; }
    }
    const tex = texFix != null ? texFix : Math.min(110, execT(ax.x * dx + ax.y * dy, bv)), mk = Math.max(-30, Math.min(30, sa.margin));
    const z = SXG.c0 + SXG.mk * mk + SXG.mkp * Math.max(0, mk) + SXG.tex * tex + SXG.tp * Math.max(0, Math.min(90, tpFix != null ? tpFix : tp)) + SXG.lmf * Math.max(-30, Math.min(30, lmf)) + SXG.gd * Math.min(420, gd) / 100;
    return { q: 1 / (1 + Math.exp(-z)), aim, margin: sa.margin };
  }
  function homeSpot(p, v) {
    const C = PF.coach, m = v.m;
    if (C && m && m.coach && p.slot !== 0) return C.anchor(m, p, v, m.ai ? m.ai.teams[p.team].phase : 'neutre');
    const [fx, fy] = p.form || FORM[p.slot % FORM.length];   // position de référence du rôle (format de match)
    return clampField({ x: v.s * fx * F.W + v.ball.x * 0.5, y: fy * F.H + v.ball.y * 0.25 }, 40);
  }
  // Gardien : sur l'axe but → ballon (anticipé), juste devant sa ligne
  /* Gardien (gkOn) : (1) il LIT LE TIR — si le ballon file vers son but, il va couper la trajectoire au premier point où il peut être avant le ballon
     (sinon là où le ballon passera à sa hauteur), à pleine vitesse ; (2) sinon il se place sur la bissectrice de l'angle ballon → poteaux (il ferme
     l'angle, premier poteau compris) et sort d'autant plus que le ballon est près (jusqu'à gkOut px de sa ligne). Avant : sur la droite centre du but →
     ballon, à 40 px au plus, sans regarder où va le tir. */
  function keeperSmart(v, A, p, W) {
    const s = v.s, gx = -s * F.W, b = v.ball, bs = hyp(b.vx, b.vy), GY = F.GY;
    // (1) le ballon va-t-il vers le but ? On suit sa trajectoire jusqu'à la ligne
    if (bs > W.gkShotV && b.vx * -s > 0.5) {
      let hit = null, first = null, level = null;
      for (let t = 1; t <= 150; t += 1) {
        const q = E.predictBall(b.x, b.y, b.vx, b.vy, t), ahead = (q.x - gx) * s;      // distance du ballon à la ligne de but
        if (!level && ahead <= (v.me.x - gx) * s) level = { x: q.x, y: q.y, t };       // là où il passe à ma hauteur
        if (!first && ahead > 8 && reachTime(v.me, q.x, q.y, p.acc) <= t - W.gkLead) first = { x: q.x, y: q.y, t };
        if (ahead <= 0) { hit = { y: q.y, t }; break; }
        if (hyp(q.x - b.x, q.y - b.y) < 0.5 * t * 0.2) break;                          // le ballon s'arrête avant
      }
      if (hit && Math.abs(hit.y) < GY + W.gkWide) {
        const T = first || level || { x: gx + s * 12, y: hit.y };
        return { x: gx + s * Math.max(10, (T.x - gx) * s), y: Math.max(-GY - 10, Math.min(GY + 10, T.y)), full: true };
      }
    }
    // (2) placement : bissectrice de l'angle ballon → poteaux, sortie selon la distance
    const bp = E.predictBall(b.x, b.y, b.vx, b.vy, 4 + 10 * A.anticipation), bx = Math.max(6, (bp.x - gx) * s), by = bp.y;      // ballon dans le repère du but (bx : distance à la ligne)
    const d1 = hyp(bx, by - GY), d2 = hyp(bx, by + GY), fy = (GY * d2 - GY * d1) / (d1 + d2);    // pied de la bissectrice sur la ligne (théorème de la bissectrice)
    const d = hyp(bx, by - fy), out = Math.min(W.gkOut, Math.max(W.gkIn, W.gkOut * (1 - (d - W.gkNear) / W.gkFar)), d * 0.5);
    const ux = bx / d, uy = (by - fy) / d;
    return { x: gx + s * Math.max(12, ux * out), y: Math.max(-GY + 4, Math.min(GY - 4, fy + uy * out)) };
  }
  function keeperSpot(v, A, p, W) {
    if (W && W.gkOn > 0.5 && p) return keeperSmart(v, A, p, W);
    const own = { x: -v.s * F.W, y: 0 }, b = E.predictBall(v.ball.x, v.ball.y, v.ball.vx, v.ball.vy, 4 + 10 * A.anticipation);
    const n = norm(b.x - own.x, b.y), d = hyp(b.x - own.x, b.y), k = Math.min(40, 14 + d * 0.06);
    const pt = { x: own.x + n.x * k, y: n.y * k };
    if ((pt.x - own.x) * v.s < 14) pt.x = own.x + v.s * 14;
    pt.y = Math.max(-F.GY + 6, Math.min(F.GY - 6, pt.y));
    pt.y += (1 - A.defense) * 30 * nz(v.seed + 41, v.tick * 0.5);
    return pt;
  }
  function markSpot(o, v, A) {
    const own = { x: -v.s * F.W, y: 0 }, g = norm(own.x - o.x, own.y - o.y);
    const goalSide = { x: o.x + g.x * 26, y: o.y + g.y * 26 }, lane = lerp(v.ball, o, 0.82);
    const good = lerp(goalSide, lane, 0.45);
    return misread(good, v, A.defense, 11);                   // mauvais lecteur = se place à côté
  }
  // Erreur de placement persistante (ne tremble pas), d'autant plus grande que l'attribut est bas
  function misread(pt, v, a, seed) {
    const e = (1 - a) * 90, t = v.tick;
    return clampField({ x: pt.x + e * nz(v.seed + seed, t * 0.5), y: pt.y + e * nz(v.seed + seed * 2.3, t * 0.5) }, 20);
  }
  function zoneSpot(p, v, A) {
    const h = homeSpot(p, v), own = { x: -v.s * F.W, y: 0 };
    let tgt = null, bd = 130; for (const o of v.opps) if (o.seen) { const d = hyp(o.x - h.x, o.y - h.y); if (d < bd) { bd = d; tgt = o; } }
    if (!tgt) return misread(h, v, A.defense, 29);
    const g = norm(own.x - tgt.x, own.y - tgt.y);
    return misread(lerp(h, { x: tgt.x + g.x * 30, y: tgt.y + g.y * 30 }, 0.55), v, A.defense, 29);
  }
  function coverSpot(v, A) {
    const own = { x: -v.s * F.W, y: 0 }, d = hyp(v.ball.x - own.x, v.ball.y), n = norm(v.ball.x - own.x, v.ball.y);
    const k = Math.max(50, Math.min(230, d * 0.35));
    return misread({ x: own.x + n.x * k, y: n.y * k }, v, A.defense, 17);
  }
  /* Se rendre disponible : une place où le porteur peut me trouver.
     Candidats en anneau autour du ballon ; on garde la ligne de passe libre, on s'écarte des adversaires,
     on ne s'empile pas sur un coéquipier (ni sur la place qu'il a réservée), on garde un peu la forme d'équipe. */
  const PROG = [0, 0.04, 0.04, 0.16, 0.16, 0.32];               // penchant vers l'avant selon le poste
  function supportSpot(p, v, A, claims) {
    const anchor = homeSpot(p, v), b = v.ball, n = 8 + Math.round(A.placement * 28);
    const prog = PROG[p.slot] ?? 0.15;
    let best = anchor, bs = -1e9;
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2, r = 120 + Math.random() * 170;
      const c = clampField({ x: b.x + Math.cos(ang) * r, y: b.y + Math.sin(ang) * r }, 25);
      const sc = spotScore(c, p, v, anchor, prog, claims);
      if (sc > bs) { bs = sc; best = c; }
    }
    const a2 = spotScore(anchor, p, v, anchor, prog, claims);   // sa place de base reste une option
    if (a2 > bs) { best = anchor; bs = a2; }
    return { spot: misread(best, v, A.placement, 23), score: bs };
  }
  function spotScore(c, p, v, anchor, prog, claims) {
    const b = v.ball, dB = hyp(c.x - b.x, c.y - b.y), W = W_(v.m, p.team);
    let crowd = 0;
    for (const e of v.mates) if (hyp(e.x - c.x, e.y - c.y) < 120) crowd++;
    if (claims) for (const id in claims) if (+id !== p.id && hyp(claims[id].x - c.x, claims[id].y - c.y) < 120) crowd++;
    const progress = Math.max(-1, Math.min(1, (c.x - b.x) * v.s / 200));
    // Se montrer dans la course du porteur : là où il peut passer sans se retourner
    let inAxis = 0;
    const car = v.m && v.m.lastTouch && v.m.lastTouch.team === p.team && v.m.lastTouch !== p ? v.mates.find((e) => e.id === v.m.lastTouch.id) : null;
    if (car) { const ax = norm(b.x - car.x, b.y - car.y), d = norm(c.x - b.x, c.y - b.y); inAxis = clamp01((ax.x * d.x + ax.y * d.y - 0.1) / 0.7); }
    // Valeur dynamique de la place (dvK, 0 = éteint) : la passe m'y arrive-t-elle, et aurai-je le temps d'y contrôler et de rejouer (dvNeed images) ?
    let dv = 0;
    if (W.dvK > 0) { const ps = arrPass(b.x, b.y, c.x, c.y, v.opps, { x: c.x, y: c.y, vx: 0, vy: 0, acc: p.acc }, passSpeed(dB, p.kick, W.passVEnd)); dv = W.dvK * ps.p / (1 + Math.exp(-(ps.M - W.dvNeed) / 14.4)); }
    return dv + W.supAxis * inAxis + W.supLane * laneClear(b.x, b.y, c.x, c.y, v.opps) + 0.25 * clamp01(minOppDist(c, v) / 120)
      + 0.2 * clamp01(1 - Math.abs(dB - W.supDist) / 170) + prog * progress
      - 0.25 * hyp(c.x - anchor.x, c.y - anchor.y) / 220 - W.supCrowd * crowd
      - (Math.abs(c.x) > F.W - 40 ? 0.2 : 0);                    // pas collé à la ligne de fond
  }
  /* Préparer sa passe : pendant que le ballon arrive, choisir déjà la prochaine solution depuis le point de réception */
  function planNext(p, v, A, P) {
    // Direction d'où vient le ballon : on ne peut rediriger en une touche que vers l'arrière ou le côté (≤ ~105°)
    const inc = norm(-v.ball.vx, -v.ball.vy), fast = hyp(v.ball.vx, v.ball.vy) > 1;
    let best = null, bu = 0.12;
    for (const e of v.mates) {
      if (!e.seen || e.q.slot === 0 && (P.x * v.s > -F.W * 0.3)) continue;
      const L = { x: e.x + e.vx * 15, y: e.y + e.vy * 15 }, d = hyp(L.x - P.x, L.y - P.y);
      if (d < 70 || d > p.kick * 95) continue;
      const dir = norm(L.x - P.x, L.y - P.y);
      if (fast && dir.x * inc.x + dir.y * inc.y < -0.25) continue;     // impossible en une touche
      const lane = laneClear(P.x, P.y, L.x, L.y, v.opps, passSpeed(d, p.kick));
      const val = Math.max(posValue(L, v) * 0.75, shotQuality(L, v).q);
      const u = lane * lane * (0.1 + 0.7 * val) + (1 - A.decision) * (Math.random() - 0.5) * 0.3;   // le joueur moins lucide prévoit moins bien
      if (u > bu) { bu = u; best = { mate: e.id, dir, label: e.q.prof.name }; }
    }
    if (!best) {
      // Pas de passe jouable : contrôle orienté vers l'espace, dans la limite de ce que l'angle d'arrivée permet
      let g = norm(v.s * F.W - P.x, -P.y);
      if (fast && g.x * inc.x + g.y * inc.y < -0.25) { const side = norm(-inc.y, inc.x); g = side.x * g.x + side.y * g.y > 0 ? side : { x: -side.x, y: -side.y }; }
      best = { mate: null, dir: g, label: 'l’espace' };
    }
    return best;
  }
  /* Écarter côté faible : large, de l'autre côté du ballon, un peu devant lui (option de transfert) */
  function widthSpot(p, v, A) {
    const y = -(Math.sign(v.ball.y) || 1) * F.H * W_(v.m, p.team).widthY;
    const x = Math.max(-F.W + 80, Math.min(F.W - 90, (v.ball.x * v.s + 40) )) * v.s;
    return misread({ x, y }, v, A.placement, 53);
  }
  /* Appel en profondeur : attaquer l'espace dans le dos du dernier défenseur, dans un trou entre deux défenseurs */
  function depthSpot(p, v, A) {
    let line = -F.W;                                            // ligne du dernier défenseur adverse (hors gardien)
    for (const o of v.opps) if (o.seen && o.q.slot !== 0) line = Math.max(line, o.x * v.s);
    const x = Math.min(F.W - 70, line + W_(v.m, p.team).depthOff) * v.s;
    let best = null, bs = -1e9;
    for (let i = 0; i < 6 + Math.round(A.placement * 8); i++) {
      const y = (Math.random() * 2 - 1) * F.H * 0.7, c = { x, y };
      const sc = clamp01(minOppDist(c, v) / 120) + 0.4 * laneClear(v.ball.x, v.ball.y, c.x, c.y, v.opps) - Math.abs(y - p.y) / 600;
      if (sc > bs) { bs = sc; best = c; }
    }
    return misread(best, v, A.placement, 43);
  }
  /* Une-deux : après la passe, je repars dans l'espace devant moi pour recevoir le retour */
  function giveGoSpot(p, v, A, R) {
    // R = point où mon coéquipier va recevoir ; je cherche où il pourra me la remettre
    let best = null, bs = -1e9;
    for (let i = 0; i < 10 + Math.round(A.collectif * 14); i++) {
      const ang = Math.random() * Math.PI * 2, r = 120 + Math.random() * 120;
      const c = clampField({ x: R.x + Math.cos(ang) * r, y: R.y + Math.sin(ang) * r }, 30);
      const prog = Math.max(-1, Math.min(1, (c.x - p.x) * v.s / 180)), run = hyp(c.x - p.x, c.y - p.y);
      const sc = 0.45 * laneClear(R.x, R.y, c.x, c.y, v.opps) + 0.3 * clamp01(minOppDist(c, v) / 110) + 0.25 * prog - run / 900;
      if (sc > bs) { bs = sc; best = c; }
    }
    return misread(best, v, A.placement, 47);
  }
  /* DÉMARQUAGE : le joueur sans ballon cherche la position où il devient une vraie solution pour le porteur.
     Pour chaque position candidate autour de lui : temps pour y aller, passe du porteur vers ce point (course du juge,
     sur ce qu'il perçoit), valeur du point (terrain gagné, être derrière l'adversaire qui presse, espace). */
  function demarqueSpot(m, p, v, A, W, prev) {
    const Jg = PF.judge || (typeof require === 'function' ? (require('./decision.js'), PF.judge) : null); if (!Jg) return null;
    let b = v.ball, car = null, cd = 45;
    for (const e of v.mates) if (e.seen) { const dd = hyp(e.x - b.x, e.y - b.y); if (dd < cd) { cd = dd; car = e; } }
    // passe en cours vers un coéquipier : c'est lui le prochain porteur, je me démarque déjà par rapport à lui
    if (!car && m.ai && m.ai.pass && m.ai.pass.team === p.team && m.ai.pass.to !== p.id) { car = v.mates.find((e) => e.id === m.ai.pass.to && e.seen) || null; if (car) b = { x: car.x, y: car.y }; }
    if (!car) return null;
    const opps = v.opps.filter((e) => e.seen).map((e) => ({ x: e.x, y: e.y, vx: e.vx, vy: e.vy, acc: e.q.acc, prof: e.q.prof, team: e.q.team, id: e.id }));
    const carO = { x: car.x, y: car.y, vx: 0, vy: 0, acc: car.q.acc, prof: car.q.prof, team: p.team, id: car.id };
    let pr = null, pd = 1e9; for (const o of opps) { const dd = hyp(o.x - b.x, o.y - b.y); if (dd < pd) { pd = dd; pr = o; } }   // le presseur
    const kick = car.q.kick, range = Math.min(500, kick * 95), cands = [];
    const fv0 = W.dmVal && W.xtOn ? fieldValue(b, v.s, W) : 0;
    // les autres coéquipiers (et les places qu'ils ont réservées) : on ne s'empile pas, on s'étale
    const others = []; const claims = m.ai && m.ai.teams[p.team].claims;
    if (W.dmCrowd) for (const e of v.mates) if (e.seen && e.id !== car.id) { const c = claims && claims[e.id]; others.push(c || e); }
    // Mon marqueur me suit : l'espace que je vois ailleurs n'existera plus quand j'y serai. Pour chaque point étudié,
    // les adversaires qui me marquent (proches de moi, plus près de moi que du ballon) sont replacés là où ils
    // seront à mon arrivée : même écart qu'aujourd'hui, avec un petit retard (dmLag px) dans le sens de ma course.
    const marks = W.dmFollow ? opps.filter((o) => { const dm = hyp(o.x - p.x, o.y - p.y); return dm < W.dmMarkR && dm < hyp(o.x - b.x, o.y - b.y); }) : [];
    const oppsAt = (S) => {
      if (!marks.length) return opps;
      const dx = S.x - p.x, dy = S.y - p.y, d = hyp(dx, dy); if (d < 15) return opps;
      const L = Math.min(W.dmLag, d * 0.5), ux = dx / d, uy = dy / d;
      return opps.map((o) => (marks.includes(o) ? { ...o, x: S.x + (o.x - p.x) * W.dmFollow - ux * L, y: S.y + (o.y - p.y) * W.dmFollow - uy * L, vx: 0, vy: 0 } : o));
    };
    // Points étudiés : tout le terrain (grille de 16 × 8 cases) + ma place et ses abords. Un tri rapide (valeur de
    // l'endroit × espace que j'y aurais) garde les meilleurs, et seuls ceux-là passent devant le juge de passe.
    const pts = [];
    { const NXg = 16, NYg = 8, cw = 2 * F.W / NXg, ch = 2 * F.H / NYg;
      for (let j = 0; j < NYg; j++) for (let i = 0; i < NXg; i++) pts.push({ x: -F.W + (i + 0.5) * cw, y: -F.H + (j + 0.5) * ch });
      pts.push({ x: p.x, y: p.y }); for (let i = 0; i < 6; i++) pts.push(clampField({ x: p.x + Math.cos(i * Math.PI / 3) * 45, y: p.y + Math.sin(i * Math.PI / 3) * 45 }, 25)); }
    const score = (S, dB, tS, margin, P) => {
      const prog = Math.max(-1, Math.min(1, (S.x - b.x) * v.s / 200)), beyond = pr && (S.x - pr.x) * v.s > 10 ? 1 : 0;
      const val = W.dmProg * prog + W.dmBeyond * beyond + 0.2 * clamp01(minOppDist(S, v) / 120)
        + (W.dmVal && W.xtOn ? W.dmVal * (fieldValue(S, v.s, W) - fv0) : 0);   // ce que vaut le terrain à cet endroit, par rapport au ballon
      // temps libre à la réception (au-delà du simple « la passe arrive ») et distance au porteur : trop près, on
      // s'enferme et on amène son adversaire sur le ballon ; s'éloigner ouvre l'angle
      const free = clamp01((margin - W.pMargin) / W.freeT), close = dB < W.dmNear ? 1 - dB / W.dmNear : 0;
      let crowd = 0; for (const o of others) { const dd = hyp(o.x - S.x, o.y - S.y); if (dd < W.dmSpread) crowd += 1 - dd / W.dmSpread; }
      let sc = P * (W.dmBase + val + W.dmFree * free) - W.dmClose * close - W.dmCrowd * crowd - W.dmRun * tS / 60 - (prog < -0.1 ? W.dmBack * -prog : 0);   // revenir derrière le ballon : seulement si rien d'autre
      if (prev && hyp(prev.x - S.x, prev.y - S.y) < 30) sc += W.dmHyst;
      return { sc, val, beyond };
    };
    // tri rapide : mon avance (en images) sur le premier adversaire à cet endroit, si je m'y rends
    let pre = [];
    for (const S of pts) {
      const dB = hyp(S.x - b.x, S.y - b.y); if (dB < W.dmMin || dB > range) continue;
      const tS = reachTime(v.me, S.x, S.y, p.acc);
      let tO = 1e9; for (const o of oppsAt(S)) { const t = Jg.reachT(o, S.x, S.y, 6); if (t < tO) tO = t; }
      const adv = Math.min(60, tO - tS), Pq = 1 / (1 + Math.exp(-(adv - W.pMargin) / W.pScale));
      pre.push({ S, dB, tS, adv, q: score(S, dB, tS, adv, Pq).sc });
    }
    const cells = pre;
    if (pre.length > W.dmTop) pre = pre.slice().sort((x, y) => y.q - x.q).slice(0, W.dmTop);
    // Appels « pour les autres » : si je suis marqué, quelques points de côté par rapport à l'axe porteur → but sont
    // étudiés même s'ils sont mauvais pour moi — y aller emmène mon marqueur et peut libérer le porteur.
    const drag = W.dmDrag > 0 && marks.length > 0, gdir = norm(v.s * F.W - b.x, -b.y);
    if (drag) for (const k of [-180, -100, 100, 180]) {
      const S = clampField({ x: p.x - gdir.y * k, y: p.y + gdir.x * k }, 25), dB = hyp(S.x - b.x, S.y - b.y);
      if (dB >= W.dmMin && dB <= range && !pre.some((c) => hyp(c.S.x - S.x, c.S.y - S.y) < 40)) pre.push({ S, dB, tS: reachTime(v.me, S.x, S.y, p.acc), q: 0 });
    }
    // Ce que mon déplacement change pour le porteur : sa meilleure conduite vers le but et sa meilleure passe vers un
    // autre coéquipier, rejugées avec mon marqueur là où il sera quand je serai arrivé.
    let teamV = null;
    if (drag) {
      const vc = W.carryV * (0.8 + 0.2 * attrs(car.q).vitesse), dirs = [0, 0.5, -0.5].map((a) => ({ x: gdir.x * Math.cos(a) - gdir.y * Math.sin(a), y: gdir.x * Math.sin(a) + gdir.y * Math.cos(a) }));
      const cb = m.ai && m.ai.brains[car.id], po = cb && cb.passOpts && cb.optsT != null && m.tick - cb.optsT < 30 ? cb.passOpts.filter((o) => o.mate !== p.id).sort((x, y) => y.val - x.val)[0] : null;
      const rcv = po ? v.mates.find((e) => e.id === po.mate && e.seen) : null, rO = rcv ? { x: rcv.x, y: rcv.y, vx: rcv.vx, vy: rcv.vy, acc: rcv.q.acc, prof: rcv.q.prof, team: p.team, id: rcv.id } : null;
      const sig = (mg) => 1 / (1 + Math.exp(-(Math.min(60, mg) - W.pMargin) / W.pScale));
      teamV = (os) => {
        let pc = 0; for (const d of dirs) pc = Math.max(pc, sig(Jg.carry(b, d, carO, [carO, ...os], W.carryH, vc).margin));
        const pp = rO ? sig(Jg.pass(b, po.T, rO, carO, [carO, rO, ...os], kick).margin) : 0;
        return pc + 0.5 * pp;
      };
    }
    const team0 = teamV ? teamV(opps) : 0;
    for (const c of pre) {
      const S = c.S, me = { x: S.x, y: S.y, vx: 0, vy: 0, acc: p.acc, prof: p.prof, team: p.team, id: p.id };
      const jr = Jg.pass(b, S, me, carO, [carO, me, ...oppsAt(S)], kick);
      const margin = Math.min(60, jr.margin) - W.dmT * c.tS;
      const P = 1 / (1 + Math.exp(-(margin - W.pMargin) / W.pScale)), r = score(S, c.dB, c.tS, margin, P);
      const dg = teamV ? teamV(oppsAt(S)) - team0 : 0;   // > 0 : en y allant, j'ouvre le jeu pour le porteur
      cands.push({ S, P, val: r.val, sc: r.sc + W.dmDrag * dg, tS: c.tS, beyond: r.beyond, drag: dg });
    }
    let best = null; for (const c of cands) if (!best || c.sc > best.sc) best = c;
    return best ? { spot: best.S, score: best.sc, best, cands, cells } : null;
  }
  // Garde sa place tant qu'elle reste presque aussi bonne (évite de courir partout)
  function refreshSupport(p, v, A, cur, claims) {
    const Wd = W_(v.m, p.team);
    if (Wd.dmOn && v.m && v.m.ai) { const dm = demarqueSpot(v.m, p, v, A, Wd, cur && cur.spot); if (dm) { const br = v.m.ai.brains[p.id]; if (br) { br.dm = dm; br.dmT = v.m.tick; } return misread(dm.spot, v, A.placement, 23); } }
    const fresh = supportSpot(p, v, A, claims);
    if (cur && cur.spot) {
      const keep = spotScore(cur.spot, p, v, homeSpot(p, v), PROG[p.slot] ?? 0.15, claims);
      if (keep > fresh.score - 0.08) return cur.spot;
    }
    return fresh.spot;
  }

  /* ---------- 3. COLLECTIF (coordinateur d'équipe, infos partagées) ---------- */
  function coordinate(m, team) {
    const T = m.ai.teams[team], ball = m.ball;
    const it = (p) => ({ p, i: intercept(p, ball, p.acc, 120) });
    const oi = m.players.filter((p) => p.team === team && p.slot !== 0).map(it).sort((a, b) => a.i.t - b.i.t);
    const ti = m.players.filter((p) => p.team !== team).map(it).sort((a, b) => a.i.t - b.i.t);
    const dt = ti[0].i.t - oi[0].i.t;
    // Inertie : on ne bascule attaque/défense que sur un écart net (sinon on garde la phase actuelle)
    if (m.kickoff) T.phase = m.kickTeam === team ? 'att' : 'def';
    else if (dt > 10) T.phase = 'att'; else if (dt < -10) T.phase = 'def';
    else if (T.phase !== 'att' && T.phase !== 'def') T.phase = 'neutre';
    T.roles = {};
    for (const p of m.players) if (p.team === team && p.slot === 0) T.roles[p.id] = { role: 'gardien' };
    const C = PF.coach, plan = C && m.coach ? C.tactic(m, team) : null;
    const nPress = plan ? C.pressers(m, team) : 2;
    const zone = plan && plan.marquage === 'zone';
    const first = oi[0].p;
    T.roles[first.id] = { role: T.phase === 'att' ? 'porteur' : nPress > 0 ? 'presseur' : 'zone' };
    const ownX = (team === 0 ? -1 : 1) * F.W;
    const rest = oi.slice(1).map((o) => o.p).sort((a, b) => hyp(a.x - ownX, a.y) - hyp(b.x - ownX, b.y));
    // en attaque avec un seul partenaire, pas de couverture : il doit se rendre disponible
    const cover = T.phase === 'att' && rest.length < 2 ? null : rest.shift(); if (cover) T.roles[cover.id] = { role: 'couverture' };
    if (T.phase !== 'att' && nPress >= 2 && rest.length) { const p2 = rest.shift(); T.roles[p2.id] = { role: 'presseur' }; }
    if (T.phase === 'att') {
      // Côté faible = l'autre côté du terrain par rapport au ballon : un joueur va y écarter
      const s = team === 0 ? 1 : -1, weakY = -(Math.sign(ball.y) || 1) * F.H * 0.78;
      const att = rest.find((p) => p.slot === 5);
      if (att) { T.roles[att.id] = { role: 'profondeur' }; rest.splice(rest.indexOf(att), 1); }
      if (rest.length > (cover ? 0 : 1)) {
        let wb = null, wd = 1e9;
        for (const p of rest) { const d = hyp(p.x - (ball.x + s * 40), p.y - weakY) + (p.slot <= 2 ? 120 : 0); if (d < wd) { wd = d; wb = p; } }
        T.roles[wb.id] = { role: 'largeur' }; rest.splice(rest.indexOf(wb), 1);
      }
      for (const p of rest) T.roles[p.id] = { role: 'soutien' };
    }
    else {
      const threats = ti.slice(1).map((o) => o.p);
      if (zone) for (const p of rest) T.roles[p.id] = { role: 'zone' };
      else for (const p of rest) {
        let best = null, bd = 1e9;
        for (const o of threats) { const d = hyp(o.x - p.x, o.y - p.y) + hyp(o.x - ownX, o.y) * 0.5; if (d < bd) { bd = d; best = o; } }
        if (best) threats.splice(threats.indexOf(best), 1);
        T.roles[p.id] = { role: 'marquage', mark: best ? best.id : null };
      }
    }
  }

  /* ---------- 4. DÉCISION (utilités + softmax) ---------- */
  const ONBALL = { shoot: 1, pass: 1, dribble: 1, clear: 1, pushrun: 1, bank: 1, nutmeg: 1, feint: 1, hook: 1 };
  /* Options de passe d'un porteur, telles qu'il les voit. Chaque option : receveur, point visé, manière (pied / espace),
     marge (images d'avance du ballon sur l'adversaire, course du juge) et chance de réussite P. */
  const SPACE_ANG = [0, 0.75, -0.75];                          // devant le receveur, puis en diagonale de chaque côté
  // « Le cerveau connaît son corps » : images entre la décision de passer et la frappe, MESURÉES au niveau 100 (ballon au pied,
  // cible à 200 px), selon la vitesse du ballon (lignes V, px/image) et l'angle entre l'axe joueur→ballon et la passe (colonnes A, degrés).
  // Table refaite par : node outils/temps-passe.js ecrire   (à relancer quand le geste de passe change)
  const TX = /*TEMPS*/{ V: [0, 0.5, 1, 1.5, 2, 2.4], A: [0, 20, 40, 60, 80, 100, 120, 140, 160, 180], T: [[1,14,22,29,36,42,48,54,59,65],[1,16,25,33,40,46,52,57,62,67],[1,18,29,38,46,53,59,65,69,73],[1,21,34,45,55,62,68,73,77,81],[1,27,45,58,68,75,80,86,90,95],[1,40,59,73,82,87,93,98,102,106]] }/*FIN*/;
  function execT(cosA, bv) {
    const a = Math.acos(Math.max(-1, Math.min(1, cosA))) * 180 / Math.PI, V = TX.V, A = TX.A, vv = Math.max(V[0], Math.min(V[V.length - 1], bv));
    let i = 0; while (i < V.length - 2 && vv > V[i + 1]) i++;
    let j = 0; while (j < A.length - 2 && a > A[j + 1]) j++;
    const fv = (vv - V[i]) / (V[i + 1] - V[i]), fa = Math.max(0, Math.min(1, (a - A[j]) / (A[j + 1] - A[j])));
    return (TX.T[i][j] * (1 - fa) + TX.T[i][j + 1] * fa) * (1 - fv) + (TX.T[i + 1][j] * (1 - fa) + TX.T[i + 1][j + 1] * fa) * fv;
  }
  PF.execT = execT;   // (pour les outils de mesure)
  function passOptionsAI(m, br, A, v, p, bp, ax, hurry, range, W, deep, lead = 0) {
    const Jg = PF.judge || (typeof require === 'function' ? (require('./decision.js'), PF.judge) : null); if (!Jg) return [];
    const me = { x: bp.x, y: bp.y, vx: 0, vy: 0, acc: p.acc, prof: p.prof, team: p.team, id: p.id };
    const ent = (e) => ({ x: e.x, y: e.y, vx: e.vx, vy: e.vy, acc: e.q.acc, prof: e.q.prof, team: e.q.team, id: e.id, e });
    const mates = v.mates.filter((e) => e.seen).map(ent), opps = v.opps.filter((e) => e.seen).map(ent), all = [me, ...mates, ...opps];
    const out = [], xg = W.xtOn && W.xtGain && valueMap(), fv0 = xg ? fieldValue(bp, v.s, W) : 0;
    // Cases libres (vraie décision seulement, pas le coup d'avance) : pour chaque case du terrain, l'instant où le premier
    // adversaire peut y être. Un coéquipier qui y arrive avant lui peut y recevoir le ballon.
    let grid = null;
    if (deep && W.spCells > 0 && opps.length) {
      const NXg = 16, NYg = 8, cw = 2 * F.W / NXg, ch = 2 * F.H / NYg; grid = [];
      for (let j = 0; j < NYg; j++) for (let i = 0; i < NXg; i++) {
        const x = -F.W + (i + 0.5) * cw, y = -F.H + (j + 0.5) * ch, d = hyp(x - bp.x, y - bp.y); if (d < 110 || d > range) continue;
        let tO = 1e9; for (const o of opps) { const t = Jg.reachT(o, x, y, 6); if (t < tO) tO = t; }
        grid.push({ x, y, tO, fv: xg ? fieldValue({ x, y }, v.s, W) : 0 });
      }
    }
    // Ai-je le temps de faire cette passe ? Temps avant que le premier adversaire soit sur le ballon, comparé au temps
    // réel du geste (mesuré : ~14 images si je suis déjà derrière le ballon, jusqu'à ~60 s'il faut en faire le tour).
    // lead = images avant que le ballon soit dans mes pieds (coup d'avance : il est encore en route).
    const bvNow = hyp(v.ball.vx, v.ball.vy), txOn = W.txOn > 0.5 && deep;   // txOn : temps d'exécution mesuré (vraie décision, ballon au pied)
    let tPress = 1e9; if (W.execRisk && !txOn) for (const o of opps) { const t = Jg.reachT(o, bp.x, bp.y, 6); if (t < tPress) tPress = t; }
    // txOn : le presseur ne court pas vers un point fixe — pendant que je tourne autour du ballon, il continue de rouler.
    // Son temps = le premier instant où il peut rejoindre le ballon EN MOUVEMENT (au-delà de 2 s : pas de pression).
    if (txOn) for (const o of v.opps) if (o.seen) { const t = intercept(o, v.ball, o.q.acc, 120).t; if (t < tPress) tPress = t; }
    for (const r of mates) {
      const e = r.e;
      if (nz(br.seed + e.id * 7.7, m.tick * 0.3) > -0.9 + 1.9 * A.collectif) continue;      // passes « oubliées » (peu collectif)
      const ea = m.ai.brains[e.id] && m.ai.brains[e.id].action, running = ea && (ea.type === 'run' || ea.type === 'givego');
      const lk = running ? 28 : 12, foot = clampField({ x: e.x + e.vx * lk, y: e.y + e.vy * lk }, 20);
      const pts = [{ T: foot, kind: 'pied' }];
      if (!running) {
        let ux = e.x - bp.x, uy = e.y - bp.y; const l = hyp(ux, uy) || 1; ux /= l; uy /= l;
        for (const a of SPACE_ANG) { const c0 = Math.cos(a), s0 = Math.sin(a), dx = ux * c0 - uy * s0, dy = ux * s0 + uy * c0;
          const T = { x: e.x + dx * W.spaceDist, y: e.y + dy * W.spaceDist };
          if (Math.abs(T.x) < F.W - 25 && Math.abs(T.y) < F.H - 25) pts.push({ T, kind: 'espace', side: a }); }
      }
      // … là où il va : la place qu'il a choisie pour se démarquer (ou son appel) — le ballon peut partir pendant sa course
      if (W.spRun && ea && ea.spot && (ea.type === 'support' || ea.type === 'givego' || ea.type === 'run' || ea.type === 'width') && hyp(ea.spot.x - e.x, ea.spot.y - e.y) > 45)
        pts.push({ T: clampField({ x: ea.spot.x, y: ea.spot.y }, 25), kind: 'course', side: 3 });
      // … et dans les meilleures cases libres pour lui : il y arrive avant tout adversaire, et l'endroit vaut cher
      if (grid) {
        const best = [], ca = br.action, keepAim = ca && ca.type === 'pass' && ca.kind === 'libre' && ca.mate === e.id ? ca.aim : null;   // même case qu'à la décision précédente si elle tient toujours
        for (const g of grid) {
          if (hyp(g.x - e.x, g.y - e.y) < 70) continue;
          const adv = Math.min(60, g.tO - Jg.reachT(r, g.x, g.y, 4)); if (adv < W.spAdv) continue;   // il faut une vraie avance : de l'espace, pas un duel
          const q = (1 / (1 + Math.exp(-(adv - W.pMargin) / W.pScale))) * (W.pBase + W.pVal * (W.xtGain * (g.fv - fv0) + W.progK * (g.x - bp.x) * v.s / 300) + W.pFree * clamp01((adv - W.pMargin) / W.freeT));
          best.push({ g, q: q + (keepAim && hyp(g.x - keepAim.x, g.y - keepAim.y) < 20 ? 0.3 : 0) });
        }
        best.sort((a, b) => b.q - a.q);
        for (let i = 0; i < Math.min(W.spCells, best.length); i++) pts.push({ T: { x: best[i].g.x, y: best[i].g.y }, kind: 'libre', side: 4 + i });
      }
      for (const pt of pts) {
        const T = pt.T, d = hyp(T.x - bp.x, T.y - bp.y);
        if (d < 60 || d > range) continue;
        const jr = Jg.pass(bp, T, r, me, all, p.kick);
        // se retourner autour du ballon retarde la frappe : autant d'images de gagnées pour l'adversaire
        const dir = norm(T.x - bp.x, T.y - bp.y), tEx = txOn ? execT(dir.x * ax.x + dir.y * ax.y, bvNow) : 0;
        // txOn : la part txK du temps d'exécution mesuré est comptée à l'adversaire qui peut couper la passe (il avance pendant que je tourne)
        const tTurn = txOn ? W.txK * tEx : W.turnT * hurry * (1 - (dir.x * ax.x + dir.y * ax.y)) / 2;
        const misr = nz(br.seed + e.id * 3.3 + (pt.side || 0) * 5, m.tick * 0.2) * (1 - A.decision) * W.readNoise;   // erreur de lecture
        const margin = Math.max(-60, Math.min(60, jr.margin)) - tTurn + misr;
        let P = 1 / (1 + Math.exp(-(margin - W.pMargin) / W.pScale));
        // … et un adversaire qui sera sur moi avant que la passe parte la rend risquée : c'est ce qui dit à quelle distance d'un presseur je peux encore la tenter
        if (txOn) { if (tPress < 1e8) P *= 1 / (1 + Math.exp(-(tPress - W.txP * tEx - W.txLat) / W.txScale)); }
        else if (W.execRisk && tPress < 1e8) {
          const t01 = (1 - (dir.x * ax.x + dir.y * ax.y)) / 2, oneTouch = !deep && W.otOn && Math.acos(Math.max(-1, Math.min(1, dir.x * ax.x + dir.y * ax.y))) <= W.otMaxAng;
          const tExec = lead + (oneTouch ? 3 : (deep ? 0 : W.recvLat) + W.kickLat + W.kickTurn * t01);
          P *= 1 / (1 + Math.exp(-(tPress - tExec) / W.pScale));
        }
        // valeur du point visé : sa position, ou la chance d'y marquer. sxOn : la vraie chance qu'aurait le partenaire en frappant en un temps (sxV)
        const val = Math.max(posValue(T, v) * 0.75, W.sxOn > 0.5 && W.sxV > 0 ? W.sxV * shotPG(T, v, p, null, 0, W, 8, 45).q : shotQuality(T, v).q) + W.progK * (T.x - bp.x) * v.s / 300   // terrain gagné
          + (xg ? W.xtGain * (fieldValue(T, v.s, W) - fv0) : 0);   // … et valeur gagnée (ou perdue) sur la carte du terrain : une passe en retrait coûte
        out.push({ e, mate: e.id, name: e.q.prof.name, kind: pt.kind, T, P, margin, judge: jr.margin, why: jr.why, val, tTurn, rk: lossFactor(T, v, W) });
      }
    }
    return out;
  }
  // Options de conduite telles que le porteur les voit : 12 directions, ~0,8 s de course avec le ballon
  const CARRY_DIRS = Array.from({ length: 12 }, (_, i) => i * Math.PI / 6);
  /* LIRE L'INTENTION D'UN ADVERSAIRE. Le juge prête à tout adversaire la même promptitude : il part tout de suite, à fond,
     vers le point où il peut couper. C'est juste pour celui qui presse — pas pour celui qui attend. Le porteur regarde donc
     ce que l'adversaire FAIT : il vient sur moi (ou vers là où je vais) → aucun délai, c'est un presseur ; il est immobile →
     il lui faudra itStill images de plus pour se décider et se lancer ; il recule → encore plus (itAway). Dès qu'il se met
     en mouvement vers moi, le délai fond (entièrement à itV px/image). Renvoie ce délai en images. */
  function intentLag(e, bp, T, W) {
    if (!W.itOn) return 0;
    const cl = (X) => { const dx = X.x - e.x, dy = X.y - e.y, d = hyp(dx, dy); return d > 1 ? (e.vx * dx + e.vy * dy) / d : 0; };
    const c = T ? Math.max(cl(bp), cl(T)) : cl(bp);
    return c >= 0 ? W.itStill * (1 - clamp01(c / W.itV)) : W.itStill + (W.itAway - W.itStill) * clamp01(-c / W.itV);
  }
  function carryOptionsAI(m, br, A, v, p, bp, ax, hurry, W, lead = 0, mateP = 0) {   // mateP : chance de réussite de ma meilleure passe (0 = personne à qui donner)
    const Jg = PF.judge || (typeof require === 'function' ? (require('./decision.js'), PF.judge) : null); if (!Jg) return [];
    const me = { x: bp.x, y: bp.y, vx: 0, vy: 0, acc: p.acc, prof: p.prof, team: p.team, id: p.id };
    const opps = v.opps.filter((e) => e.seen).map((e) => ({ x: e.x, y: e.y, vx: e.vx, vy: e.vy, acc: e.q.acc, prof: e.q.prof, team: e.q.team, id: e.id }));
    const out = [], vc = W.carryV * (0.8 + 0.2 * A.vitesse);
    const rt = W.rtOn && valueMap() ? teamRoute(m, v, W) : null, rt0 = rt ? rt.at(bp) : 0;
    for (const a of CARRY_DIRS) {
      const dir = { x: Math.cos(a) * v.s, y: Math.sin(a) };
      if (W.itOn) { const E = { x: bp.x + dir.x * vc * W.carryH, y: bp.y + dir.y * vc * W.carryH }; for (const o of opps) o.lag = intentLag(o, bp, E, W); }
      const jr = Jg.carry(bp, dir, me, [me, ...opps], W.carryH, vc);
      if (jr.why === 'Sort du terrain') continue;
      const tTurn = W.turnT * hurry * (1 - (dir.x * ax.x + dir.y * ax.y)) / 2;
      const misr = nz(br.seed + a * 4.1, m.tick * 0.2) * (1 - A.decision) * W.readNoise;
      const margin = Math.max(-60, Math.min(60, jr.margin)) - tTurn + misr - lead;   // l'adversaire avance pendant que le ballon arrive
      const P = 1 / (1 + Math.exp(-(margin - W.pMargin) / W.pScale));
      const val = posValue(jr.end, v) * 0.75 + W.progK * (jr.end.x - bp.x) * v.s / 150   // terrain gagné
        + (W.xtOn && W.xtGain && valueMap() ? W.xtGain * W.xtCarry * (fieldValue(jr.end, v.s, W) - fieldValue(bp, v.s, W)) : 0)
;
      const deg = Math.round(a * 180 / Math.PI), dev = deg <= 180 ? deg : deg - 360, name = dev === 0 ? 'tout droit' : Math.abs(dev) === 180 ? 'en arrière' : `${dev * v.s > 0 ? 'à droite' : 'à gauche'} ${Math.abs(dev)}°`;
      out.push({ dir, name, kind: 'conduite', T: jr.end, P, margin, judge: jr.margin, val, tTurn, rk: lossFactor(bp, v, W), rg: rt && W.rtK ? rt.along(bp, jr.end) - rt0 : 0 });
    }
    // Conduite « par le chemin » : suivre le tracé de la carte des chemins (virages anticipés, comme dans le slalom).
    // Jugée comme les autres : même juge sur son premier tronçon, même valeur, plus ce que le tracé fait gagner.
    if (rt && W.rtPath) {
      const key = rt.cell(bp); let poly;   // le tracé ne change pas tant que la carte et la case du ballon sont les mêmes
      if (br.rtp && br.rtp.map === rt && br.rtp.key === key) poly = br.rtp.poly; else { poly = rt.path(bp, Math.max(W.rtAhead, W.rtLook)); br.rtp = { map: rt, key, poly }; }
      // le tracé gardé en mémoire part d'un ancien point : on enlève les virages déjà atteints, et s'il n'en reste pas on le refait d'ici
      if (poly) { let k = 1; while (k < poly.length - 1 && hyp(poly[k].x - bp.x, poly[k].y - bp.y) < 30) k++; poly = [{ x: bp.x, y: bp.y }, ...poly.slice(k)]; }
      if (poly && hyp(poly[1].x - bp.x, poly[1].y - bp.y) <= 30) { poly = rt.path(bp, Math.max(W.rtAhead, W.rtLook)); br.rtp = { map: rt, key, poly }; if (poly) poly = [{ x: bp.x, y: bp.y }, ...poly.slice(1)]; }
      if (poly) {
        const w1 = poly[1], d1 = hyp(w1.x - bp.x, w1.y - bp.y);
        if (d1 > 20) {
          const dir = { x: (w1.x - bp.x) / d1, y: (w1.y - bp.y) / d1 };
          if (W.itOn) { const E = { x: bp.x + dir.x * vc * W.carryH, y: bp.y + dir.y * vc * W.carryH }; for (const o of opps) o.lag = intentLag(o, bp, E, W); }
          const jr = Jg.carry(bp, dir, me, [me, ...opps], W.carryH, vc);
          if (jr.why !== 'Sort du terrain') {
            const tTurn = W.turnT * hurry * (1 - (dir.x * ax.x + dir.y * ax.y)) / 2, margin = Math.max(-60, Math.min(60, jr.margin)) - tTurn - lead;
            const P = 1 / (1 + Math.exp(-(margin - W.pMargin) / W.pScale)), end = poly[poly.length - 1];
            let near = 0; for (const e of v.mates) if (e.q.slot !== 0) near = Math.max(near, clamp01(1 - (hyp(e.x - bp.x, e.y - bp.y) - W.rtMateD) / 300));   // un partenaire de champ à portée (1 à moins de rtMateD px, 0 au-delà de +300)
            const val = posValue(jr.end, v) * 0.75 + W.progK * (jr.end.x - bp.x) * v.s / 150
              + (W.xtOn && W.xtGain && valueMap() ? W.xtGain * W.xtCarry * (fieldValue(jr.end, v.s, W) - fieldValue(bp, v.s, W)) : 0)
              + W.rtBonus * (1 - clamp01(Math.max(W.rtMate * mateP, W.rtMateN * near)));   // petit avantage au tracé (il anticipe les virages) — qui fond quand j'ai un partenaire jouable :
                                                                // seule, je suis le chemin ; à deux, le chemin m'éloigne du défenseur au lieu de le fixer
            out.push({ dir, name: 'par le chemin', kind: 'conduite', T: jr.end, P, margin, judge: jr.margin, val, tTurn, rk: lossFactor(bp, v, W), route: poly, routeT: end, rg: W.rtK ? rt.along(bp, jr.end) - rt0 : 0 });
          }
        }
      }
    }
    // Où chaque direction MÈNE (carte des chemins) : la direction qui mène le mieux ne gagne rien, les autres paient leur
    // détour. Ainsi la conduite n'est pas gonflée face à la passe ou au tir : la carte ne fait que départager les directions.
    if (rt && W.rtK) { let mx = -1e9; for (const o of out) if (o.rg > mx) mx = o.rg; for (const o of out) o.val += W.rtK * (o.rg - mx); }
    return out;
  }
  /* PRESCAN : un joueur sans ballon prépare en permanence ce qu'il fera s'il le reçoit. Depuis son point de réception
     probable, il évalue ses options (passes et conduites, mêmes calculs que le porteur) sur ce qu'il voit, et garde
     la meilleure. Elle guide son contrôle (orienté vers son plan) et sa première décision ; ses coéquipiers la lisent
     pour juger une passe vers lui (un coup d'avance). Plus la vision est bonne, plus le prescan est fréquent. */
  const OPT_U = (o, W) => o.P * ((o.kind === 'conduite' ? W.cBase : W.pBase) + W.pVal * o.val + W.pFree * clamp01((o.margin - W.pMargin) / W.freeT)) - W.pRisk * (o.rk ?? 1) * (1 - o.P);
  function prescan(m, br, A, v, W) {
    const p = br.p, b = v.ball;
    // point de réception : là où le ballon passe le plus près de moi s'il vient vers moi, sinon ma position
    let R = { x: p.x, y: p.y };
    const bs = hyp(b.vx, b.vy);
    let tArr = 0;
    if (bs > 0.5) { let bd = 1e9; for (let t = 0; t <= 90; t += 3) { const q = E.predictBall(b.x, b.y, b.vx, b.vy, t), dd = hyp(q.x - p.x, q.y - p.y); if (dd < bd) { bd = dd; if (dd < 60) { R = { x: q.x, y: q.y }; tArr = t; } } } }
    const lead = W.execRisk ? tArr : 0;
    const ax = norm(b.x - R.x, b.y - R.y);                      // à la réception, je fais face au ballon
    const range = Math.min(220 + A.vision * 320, p.kick * 95);
    const pso = passOptionsAI(m, br, A, v, p, R, ax, 1, range, W, false, lead), opts = [...pso, ...carryOptionsAI(m, br, A, v, p, R, ax, 1, W, lead, pso.reduce((a, o) => Math.max(a, o.P), 0))];
    let best = null; for (const o of opts) { o.u = OPT_U(o, W); if (!best || o.u > best.u) best = o; }
    // Tir prévu avant de recevoir (psShot = qualité de tir minimale, 0 = jamais) : si, de là où je vais recevoir, le tir vaut
    // mieux que mes passes et mes conduites, je prépare ma réception vers le but (contrôle orienté, voire reprise : otShot)
    if (W.psShot > 0) { const sq = W.sxOn > 0.5 ? shotPG(R, v, p, null, 0, W, 8, 45) : shotQuality(R, v, p.kick + 1), us = W.shootBase + sq.q; if (sq.q >= W.psShot && (!best || us > best.u)) best = { kind: 'tir', T: sq.aim, P: 1, u: us, q: sq.q, name: 'le but' }; }
    br.prescan = best ? { t: m.tick, R, best, n: opts.length,
      dir: best.kind === 'conduite' ? best.dir : norm(best.T.x - R.x, best.T.y - R.y),
      label: best.kind === 'conduite' ? 'conduite ' + best.name : best.kind === 'tir' ? 'tir' : (best.kind === 'pied' ? 'passe → ' : 'passe dans l’espace → ') + best.name } : null;
  }
  const prescanFresh = (m, br) => br.prescan && m.tick - br.prescan.t < 45;
  function decide(m, br, A, v) {
    const p = br.p, T = m.ai.teams[p.team], R = T.roles[p.id] || { role: 'soutien' }, role = R.role;
    const own = { x: -v.s * F.W, y: 0 }, opp = { x: v.s * F.W, y: 0 };
    const C = PF.coach, auth = C ? C.authority(m, p.team) : 0.6;
    const W = W_(m, p.team);
    const bonus = (...r) => (r.includes(role) ? 0.1 + A.discipline * 0.5 * (0.6 + 0.4 * auth) : 0);
    const sb = (kind, info) => (C && m.coach ? C.styleBonus(m, p.team, kind, info) : 0);
    const maxT = 30 + Math.round(A.anticipation * 90);
    const my = intercept(v.me, v.ball, p.acc, maxT);
    let mateBest = 1e9; for (const e of v.mates) if (e.seen) mateBest = Math.min(mateBest, intercept(e, v.ball, 0.1, maxT).t);
    let oppBest = 1e9; for (const e of v.opps) if (e.seen) oppBest = Math.min(oppBest, intercept(e, v.ball, 0.1, maxT).t);
    const onBallNow = br.action && ONBALL[br.action.type];
    const near = onBallNow ? 50 : 30;                          // hystérésis du seuil « sur le ballon »
    const first = my.t <= mateBest + (onBallNow ? 6 : 2), winChance = clamp01(0.5 + (oppBest - my.t) / 25);
    const c = [];

    const plan = br.plan && m.tick < br.plan.until && !(m.lastTouch && m.lastTouch !== p && m.lastTouch.lastTouchTick > br.plan.t0) ? br.plan : (br.plan = null);
    // Réception : par défaut le joueur quitte son geste de réception dès que le ballon est à 45 px, donc AVANT de le toucher — le contrôle orienté
    // (ou posé) prévu n'a alors jamais lieu en match. Avec rcvHold, il garde son geste jusqu'à son premier contact avec le ballon.
    const touched = m.ai.pass && m.lastTouch === p && p.lastTouchTick > m.ai.pass.t;
    // rcvPlan : décision au premier contact. Elle ne garde son geste que si son plan (revu jusqu'au contact) est de partir balle au pied dans un
    // espace qu'elle atteint avant tout le monde (réussite >= rcvPlanP, direction pas plus en arrière que rcvPlanFwd) : contrôle orienté dans cet espace.
    // Si le plan change (un défenseur ferme l'espace, une passe devient meilleure), elle lâche le geste et joue comme avant.
    const psB = W.rcvPlan > 0.5 && prescanFresh(m, br) ? br.prescan.best : null;
    const holdPlan = !!psB && psB.kind === 'conduite' && psB.P >= W.rcvPlanP && psB.dir.x * v.s >= W.rcvPlanFwd;
    const passForMe = m.ai.pass && m.ai.pass.to === p.id && (W.rcvHold > 0.5 || holdPlan ? !touched : !(first && my.t < near && hyp(v.ball.x - p.x, v.ball.y - p.y) < 45));
    if (m.kickoff && m.kickTeam !== p.team) c.push({ type: 'home', u: 1, label: 'Attend l’engagement' });
    else if (passForMe) c.push({ type: 'receive', u: 1.5, label: 'Réception' });
    else if (plan && !(first && my.t < 12 && hyp(v.ball.x - p.x, v.ball.y - p.y) < 40)) c.push({ type: 'follow', u: 1.4, label: plan.label });
    else {
      if (first && my.t < near) {
        const bp = my, sp = bonus('porteur', 'presseur');
        // Coût de retournement : frapper dans une direction loin de l'axe joueur→ballon oblige à contourner le ballon
        const ax = norm(bp.x - p.x, bp.y - p.y);
        let oppNear = 1e9; for (const o of v.opps) if (o.seen) oppNear = Math.min(oppNear, hyp(o.x - bp.x, o.y - bp.y));
        const hurry = 0.3 + 0.7 * clamp01(1 - (oppNear - 30) / 150);
        // Lecture du blocage : reste-t-il de l'espace devant moi ? (il faut le VOIR et le COMPRENDRE)
        const fwd = norm(opp.x - bp.x, opp.y - bp.y);
        let frontGap = 200;
        for (const o of v.opps) if (o.seen) { const dx = o.x - bp.x, dy = o.y - bp.y, d = hyp(dx, dy); if (d < 200 && (dx * fwd.x + dy * fwd.y) / (d || 1) > 0.5) frontGap = Math.min(frontGap, d); }
        const blocked = clamp01(1 - (frontGap - 35) / W.blockedGap) * (0.3 + 0.7 * A.decision);
        // Temps avant pression : dans combien d'images l'adversaire le plus rapide sera sur le ballon ?
        let tPress = 1e9; for (const o of v.opps) if (o.seen) tPress = Math.min(tPress, reachTime(o, bp.x, bp.y, 0.1));
        const urgent = clamp01(1 - (tPress - 10) / W.urgentT) * (0.3 + 0.7 * A.decision);   // le bon joueur sent la pression venir
        br.urgent = urgent;
        br.blocked = blocked;
        const turn = (tx, ty, k = 1) => { const d = norm(tx - bp.x, ty - bp.y); return W.turnK * k * hurry * clamp01((1 - (d.x * ax.x + d.y * ax.y)) / 1.4); };
        // sxOn : la chance de marquer mesurée (et le point visé qui la rend la plus grande) remplace l'ancienne « qualité de tir »
        const sx = W.sxOn > 0.5, bestShot = sx ? shotPG(bp, v, p, ax, hyp(v.ball.vx, v.ball.vy), W) : shotQuality(bp, v, p.kick + 1); if (sx) bestShot.q = bestShot.q >= W.sxMin ? bestShot.q * W.sxK : -1;   // sous sxMin de chance de marquer : elle ne tire pas
        const selfish = (1 - A.collectif) * 0.1;                // l'égoïste surévalue un peu ses propres options
        c.push({ type: 'shoot', aim: bestShot.aim, u: W.shootBase + bestShot.q - (sx ? 0 : turn(bestShot.aim.x, bestShot.aim.y)) + selfish + sb('shoot', { q: bestShot.q }) + sp, label: 'Tir' });
        // PASSES : options = à qui × comment (au pied / dans l'espace) ; chance de réussite = même course que le juge,
        // calculée sur ce que le joueur PERÇOIT (positions vues, angle mort, erreurs de lecture)
        const range = Math.min(220 + A.vision * 320, p.kick * 95);
        br.passOpts = passOptionsAI(m, br, A, v, p, bp, ax, hurry, range, W, true);
        br.optsT = m.tick; br.shotOpt = bestShot;   // pour l'affichage des aides à la décision
        for (const o of br.passOpts) {
          const e = o.e;
          // temps libre du receveur à la réception (avance sur le premier adversaire) : un premier « coup d'avance »
          o.free = clamp01((o.margin - W.pMargin) / W.freeT);
          const mb = m.ai.brains[e.id]; o.next = mb && prescanFresh(m, mb) ? Math.max(0, mb.prescan.best.u) : 0;   // ce que le receveur a prévu ensuite
          o.u = o.P * (W.pBase + W.pVal * o.val + W.pFree * o.free + W.look * o.next) - W.pRisk * (o.rk ?? 1) * (1 - o.P)
            + o.P * (blocked * W.passKeep + urgent * W.passUrgent)
            + sb('pass', { forward: (o.T.x - bp.x) * v.s, y: o.T.y }) + sp;
          c.push({ type: 'pass', mate: e.id, aim: o.T, fixed: true, noInstinct: true, kind: o.kind, opt: o,
            label: (o.kind === 'pied' ? 'Passe au pied → ' : o.kind === 'course' ? 'Passe dans la course → ' : o.kind === 'libre' ? 'Passe dans l’espace libre → ' : 'Passe dans l’espace → ') + e.q.prof.name, u: o.u });
        }
        // GARDER : quand toutes les options sont risquées, protéger le ballon et attendre qu'une solution apparaisse
        if (W.holdU > 0) {
          // Attendre a un coût : si un adversaire peut être sur le ballon dans peu de temps, garder est aussi risqué
          // qu'une passe incertaine. Même calcul que les autres options : chance de le garder × gain − risque de le perdre.
          let pk = 1;
          if (W.holdRisk > 0) { const Jh = PF.judge; let tO = 1e9; if (Jh) for (const e of v.opps) if (e.seen) { const t = Jh.reachT({ x: e.x, y: e.y, vx: e.vx, vy: e.vy, acc: e.q.acc }, bp.x, bp.y, 6) + intentLag(e, bp, null, W); if (t < tO) tO = t; }
            pk = 1 / (1 + Math.exp(-(tO - W.holdT - W.pMargin) / W.pScale)); }
          br.holdP = pk;
          c.push({ type: 'protect', C: { x: bp.x, y: bp.y }, R: 110, kind: 'garde', label: 'Protège, attend une solution', u: pk * W.holdU - W.holdRisk * W.pRisk * lossFactor(bp, v, W) * (1 - pk) + sp });
        }
        // CONDUITES : mêmes calculs que les passes — directions × chance de garder le ballon (course porteur / adversaire)
        br.carryOpts = carryOptionsAI(m, br, A, v, p, bp, ax, hurry, W, 0, br.passOpts.reduce((a, o) => Math.max(a, o.P), 0));
        // En conduisant je garde mes solutions : même « coup d'avance » que pour une passe (où l'on compte ce que le
        // receveur a prévu ensuite). Ici : ma meilleure solution de passe du moment, que j'aurai encore après la conduite.
        let nextSelf = 0;
        if (W.cLook) for (const o of br.passOpts) nextSelf = Math.max(nextSelf, o.P * (W.pBase + W.pVal * o.val + W.pFree * o.free) - W.pRisk * (o.rk ?? 1) * (1 - o.P));
        for (const o of br.carryOpts) { o.free = clamp01((o.margin - W.pMargin) / W.freeT); o.next = W.cLook * nextSelf; }
        // COUP D'AVANCE DE LA CONDUITE : « si je conduis par là, quelle passe aurai-je dans une demi-seconde ? » Pour mes
        // meilleures directions, on prévoit où sera chacun (js/prevoir.js, en supposant le ballon au bout de ma conduite : le
        // presseur y vient, les autres continuent) et on note mes passes depuis là. Une conduite qui ferme ma ligne de passe
        // vaut moins, une conduite qui attire le défenseur et l'ouvre vaut plus. (Avant : la même valeur pour toutes.)
        if (W.fwOn && W.cLook && br.passOpts.length && br.carryOpts.length) {
          const FC = PF.prevoir || (typeof require === 'function' ? (require('./prevoir.js'), PF.prevoir) : null);
          if (FC && FC.data) {
            const prov = (o) => o.P * (W.cBase + W.pVal * o.val + W.pFree * o.free + W.look * o.next) - W.pRisk * (o.rk ?? 1) * (1 - o.P);
            const top = br.carryOpts.slice().sort((a, b) => prov(b) - prov(a)).slice(0, Math.max(1, Math.round(W.fwTop)));
            const S = FC.snapshot(m), T = Math.round(W.fwT), vc = W.carryV * (0.8 + 0.2 * A.vitesse);
            for (const o of top) {
              const end = clampField({ x: bp.x + o.dir.x * vc * T, y: bp.y + o.dir.y * vc * T }, 12), fc = FC.forecast(m, p.team, T, S, end);
              const mv = (e) => (fc[e.id] ? { ...e, x: fc[e.id].x, y: fc[e.id].y } : e);
              const v2 = { ...v, me: { x: end.x, y: end.y, vx: o.dir.x * vc, vy: o.dir.y * vc }, ball: { x: end.x, y: end.y, vx: o.dir.x * vc, vy: o.dir.y * vc }, mates: v.mates.map(mv), opps: v.opps.map(mv) };
              let nx = 0;
              for (const q of passOptionsAI(m, br, A, v2, p, end, o.dir, hurry, range, W, false)) { const fr = clamp01((q.margin - W.pMargin) / W.freeT); nx = Math.max(nx, q.P * (W.pBase + W.pVal * q.val + W.pFree * fr) - W.pRisk * (q.rk ?? 1) * (1 - q.P)); }
              o.nextAfter = nx;
            }
            // fwRel = 1 : la prévision ne fait que DÉPARTAGER les directions (la meilleure garde la valeur d'aujourd'hui, les autres
            // perdent leur écart) — sinon conduire vaudrait moins dans l'ensemble, la passe de demain étant jugée plus durement
            // que celle d'aujourd'hui ; fwRel = 0 : valeur absolue de la passe prévue.
            const ref = W.fwRel ? top.reduce((a, o) => Math.max(a, o.nextAfter), 0) : nextSelf;
            for (const o of top) o.next = W.cLook * Math.max(0, nextSelf + W.fwK * (o.nextAfter - ref));
            if (W.fwRel) { const low = top.reduce((a, o) => Math.min(a, o.next), 1e9); for (const o of br.carryOpts) if (o.nextAfter == null) o.next = Math.min(o.next, low); }   // les directions non examinées ne passent pas devant
          }
        }
        for (const o of br.carryOpts) {
          o.u = o.P * (W.cBase + W.pVal * o.val + W.pFree * o.free + W.look * o.next) - W.pRisk * (o.rk ?? 1) * (1 - o.P) + selfish + sb('dribble', { forward: o.dir.x * v.s * 100, y: bp.y }) + sp;
          c.push({ type: 'dribble', dir: o.dir, T: W.carryMpc ? (o.route ? o.routeT : clampField({ x: bp.x + o.dir.x * 200, y: bp.y + o.dir.y * 200 }, 30)) : null, path: o.route || null, opt: o, kind: 'conduite', label: 'Conduite ' + o.name, u: o.u });
        }
        // Gestes techniques (module gestes.js)
        if (PF.gestes && PF.config.gestes) for (const g of PF.gestes.candidates(m, br, A, v, bp, sp, sb)) c.push(g);
        // Dégagement si danger près de notre but
        const dOwn = hyp(bp.x - own.x, bp.y);
        if (dOwn < 300) {
          const cd = norm(opp.x - bp.x, (opp.y - bp.y) + Math.sign(bp.y || 1) * 220);
          c.push({ type: 'clear', aim: { x: bp.x + cd.x * 300, y: bp.y + cd.y * 300 }, label: 'Dégagement',
            u: (1 - dOwn / 300) * (W.clearK + 0.35 * A.defense) * (0.6 + 0.6 * v.pressure) + sb('clear', {}) + sp });
        }
      }
      // Gardien : reste dans ses buts, sort seulement sur un ballon gagnable près de sa surface
      if (role === 'gardien') {
        const dG = hyp(v.ball.x - own.x, v.ball.y);
        const out = dG < 200 && my.t <= mateBest + 2 ? (0.4 + 0.6 * A.defense) * winChance : 0;
        if (!(first && my.t < near)) c.push({ type: 'chase', u: out, label: 'Sortie' });
        c.push({ type: 'keep', u: 0.6, label: 'Garde son but' });
      } else {
      // Hors ballon
      // Loin du ballon et premier dessus : y aller. Déjà dessus : il doit le JOUER (actions ci-dessus).
      // Qui contrôle le ballon ? (d'après ce que JE perçois) : un joueur collé au ballon, à vitesse proche de la sienne
      let ctrlBy = 'libre';
      { let bd = F.PR + F.BR + 10;
        for (const e of v.mates) { const d = hyp(e.x - v.ball.x, e.y - v.ball.y); if (d < bd && hyp(e.vx - v.ball.vx, e.vy - v.ball.vy) < 2) { bd = d; ctrlBy = 'nous'; } }
        for (const e of v.opps) { const d = hyp(e.x - v.ball.x, e.y - v.ball.y); if (d < bd && hyp(e.vx - v.ball.vx, e.vy - v.ball.vy) < 2) { bd = d; ctrlBy = 'eux'; } } }
      br.ctrlBy = ctrlBy;
      let chase;
      if (first) chase = my.t < near ? 0.3 : W.chaseFirst;
      else if (ctrlBy === 'nous') chase = -1;                     // un coéquipier l'a : on ne lui saute pas dessus
      else if (ctrlBy === 'eux') {
        // Seuls les presseurs désignés vont au porteur ; le pressing règle leur intensité
        let carrier = null, cd = 1e9; for (const o of v.opps) { const d = hyp(o.x - v.ball.x, o.y - v.ball.y); if (d < cd) { cd = d; carrier = o; } }
        chase = role === 'presseur' ? 0.25 + (carrier && hyp(carrier.x - p.x, carrier.y - p.y) < 40 + A.pressing * 180 ? W.pressInt * A.pressing : 0) : 0.02;
      } else {
        // Ballon libre : on le dispute si on est parmi les mieux placés et que la lecture dit qu'on peut le gagner
        chase = my.t <= mateBest + 6 ? 0.1 + A.defense * W.chaseIntercept * winChance : 0.05;
      }
      if (chase >= 0) chase += (1 - A.discipline) * 0.12;       // l'indiscipliné y va quand même un peu
      // Déjà sur le ballon : il doit le jouer, pas « aller au ballon »
      if (chase >= 0 && !(first && my.t < near)) c.push({ type: 'chase', u: chase + bonus('presseur', 'porteur'), label: 'Au ballon' });
      // Une-deux en cours : je viens de passer, je repars
      if (br.gg && m.tick < br.gg.until && T.phase !== 'def') c.push({ type: 'givego', u: W.givego + 0.3 * A.collectif + bonus('soutien', 'porteur'), label: 'Se repropose (une-deux)' });
      // Appel en profondeur quand mon équipe a le ballon (pas pour les défenseurs)
      if (T.phase === 'att' && p.slot >= 3 && !first) c.push({ type: 'run', u: W.runBase + (p.slot === 5 ? 0.25 : 0.1) + 0.2 * A.placement + bonus('profondeur'), label: 'Appel en profondeur' });
      // Écarter côté faible : donner une solution de transfert de l'autre côté
      if (T.phase === 'att' && !first) c.push({ type: 'width', u: W.widthBase + 0.15 * A.placement + bonus('largeur'), label: 'Écarte côté faible' });
      const carrierB = m.lastTouch && m.lastTouch.team === p.team && m.lastTouch !== p ? m.ai.brains[m.lastTouch.id].blocked || 0 : 0;
      c.push({ type: 'support', u: (T.phase === 'def' ? 0.1 : W.supportBase) + A.placement * 0.15 + W.supportCarrierB * carrierB + bonus('soutien'), label: 'Se rend disponible' });
      {
        let tgt = R.mark != null ? v.opps.find((o) => o.id === R.mark && o.seen) : null;
        if (!tgt) { let bd = 1e9; for (const o of v.opps) if (o.seen) { const d = hyp(o.x - own.x, o.y); if (d < bd) { bd = d; tgt = o; } } }
        if (tgt) c.push({ type: 'mark', mark: tgt.id, u: (T.phase === 'att' ? 0.1 : W.markBase) + bonus('marquage'), label: 'Marque ' + tgt.q.prof.name });
      }
      if (role === 'zone') c.push({ type: 'zone', u: 0.4 + bonus('zone'), label: 'Tient sa zone' });
      const danger = clamp01(1 - hyp(v.ball.x - own.x, v.ball.y) / 400);
      c.push({ type: 'cover', u: W.coverBase + danger * 0.3 + bonus('couverture'), label: 'Couverture' });
      c.push({ type: 'home', u: W.homeBase + A.discipline * 0.1, label: 'Replacement' });
      }
    }

    // Prescan : l'option préparée avant de recevoir est jouée sans hésiter (si elle tient toujours)
    if (W.psOn && br.prescan && m.tick - br.prescan.t < 60 && (!br.action || !ONBALL[br.action.type])) {
      const pb = br.prescan.best;
      for (const x of c) {
        if (pb.kind === 'tir' ? x.type === 'shoot' : pb.kind === 'conduite' ? x.type === 'dribble' && x.dir && x.dir.x * pb.dir.x + x.dir.y * pb.dir.y > 0.9 : x.type === 'pass' && x.mate === pb.mate && x.kind === pb.kind) { x.u += W.psBonus; x.prescanned = true; }
      }
    }
    // Exercices de décision : le joueur ne choisit que parmi certains types d'options (ex. seulement des passes)
    if (br.only) { const f = c.filter((x) => br.only[x.type]); if (f.length) c.splice(0, c.length, ...f); }
    // Hystérésis : on ne change pas d'avis sans raison
    const cur = br.action;
    // Engagement : on ne change pas d'avis sans bonne raison, encore moins ballon au pied
    if (passForMe) br.next = m.tick + 3;                          // suit le ballon de près
    // Une action avec ballon déjà lancée reste possible tant qu'on a le ballon (on ne lâche pas un geste en route)
    const KEEP = { shoot: 1, pass: 1, clear: 1, pushrun: 1, bank: 1, nutmeg: 1 };   // frappes uniquement (pas les gestes de conduite)
    if (cur && KEEP[cur.type] && first && my.t < near && !c.some((x) => x.type === cur.type && x.mate === cur.mate))
      c.push({ ...cur, u: W.keepCur });
    // passe : on reste sur le même coéquipier ET la même manière (au pied, dans la course, dans l'espace…) — ou le même point
    if (cur) for (const x of c) if (x.type === cur.type && x.mate === cur.mate && x.mark === cur.mark && !(x.type === 'pass' && x.kind !== cur.kind && x.aim && cur.aim && hyp(x.aim.x - cur.aim.x, x.aim.y - cur.aim.y) > 45)) {
      if (x.type === 'dribble') { if (cur.path || x.path ? !!cur.path === !!x.path : (!cur.dir || !x.dir || x.dir.x * cur.dir.x + x.dir.y * cur.dir.y > 0.95)) x.u += W.hystCarry + (cur.path && x.path && (!x.opt || x.opt.P >= W.rtHystP) ? W.rtHyst : 0); }   // sur le chemin, on y reste (rtHyst)   // même direction de conduite
      else x.u += ONBALL[x.type] ? W.hystOn : W.hystOff;
    }
    // Softmax : la température baisse avec l'intelligence de jeu, monte avec le stress
    const temp = (0.03 + (1 - A.decision) * 0.35) * (1 + v.pressure * (1 - A.sangfroid)) * (c.some((x) => x.opt) ? W.tempOpt : 1);   // options chiffrées (passes / conduites) : l'erreur vient surtout de la lecture
    const mx = Math.max(...c.map((x) => x.u));
    let sum = 0; for (const x of c) { x.w = Math.exp((x.u - mx) / temp); sum += x.w; }
    let r = Math.random() * sum, pick = c[c.length - 1];
    for (const x of c) { r -= x.w; if (r <= 0) { pick = x; break; } }
    for (const x of c) x.prob = x.w / sum;

    if (pick.type === 'run') pick.spot = cur && cur.type === 'run' && cur.spot && Math.random() < 0.7 ? cur.spot : depthSpot(p, v, A);
    if ((pick.type === 'run' || pick.type === 'width') && W.dmOn && W.dmRoles) { const dm = demarqueSpot(m, p, v, A, W, cur && cur.type === pick.type ? cur.spot : null); if (dm) { pick.spot = dm.spot; pick.dmSpot = true; br.dm = dm; br.dmT = m.tick; } }
    if (pick.type === 'givego') {
      pick.spot = br.gg.spot;
      // une-deux : je me repropose là où je redeviens une vraie solution (même recherche que le démarquage)
      if (W.dmOn && W.dmGG) { const dm = demarqueSpot(m, p, v, A, W, cur && cur.type === 'givego' ? cur.spot : null); if (dm) { pick.spot = dm.spot; br.dm = dm; br.dmT = m.tick; } }
    }
    if (pick.type === 'width' && !pick.dmSpot) pick.spot = widthSpot(p, v, A);
    if (pick.type === 'support') {
      T.claims = T.claims || {};
      pick.spot = refreshSupport(p, v, A, cur && cur.type === 'support' ? cur : null, T.claims);
      T.claims[p.id] = pick.spot;
    } else if (pick.dmSpot) { T.claims = T.claims || {}; T.claims[p.id] = pick.spot; }
    else if (T.claims) delete T.claims[p.id];
    const gsk = PF.gestes && PF.gestes.SKILL[pick.type] ? A[PF.gestes.SKILL[pick.type]] ?? 0.5 : A.technique;
    pick.err = ONBALL[pick.type] ? gauss() * (1 - (A.technique + gsk) / 2) * 0.35 * v.stress : 0;   // erreur d'angle de frappe
    br.cands = c.sort((a, b) => b.u - a.u).slice(0, 4);
    br.role = role;
    return pick;
  }

  /* ---------- 5. EXÉCUTION (intention → touches) ---------- */
  function steer(br, p, tx, ty, arrive) {
    const dx = tx - p.x, dy = ty - p.y, d = hyp(dx, dy), vmax = p.acc * 24;
    if (arrive && d < 6 && hyp(p.vx, p.vy) < 0.6) return (br.dir = { dx: 0, dy: 0 });   // arrivé : on ne bouge plus
    const sp = arrive ? Math.min(vmax, d * arrive) : vmax;
    const wx = d > 0.5 ? dx / d * sp : 0, wy = d > 0.5 ? dy / d * sp : 0;
    const ex = wx - p.vx, ey = wy - p.vy;
    if (hyp(ex, ey) < 0.12) return (br.dir = { dx: 0, dy: 0 });
    const want = Math.atan2(ey, ex), prev = br.dir;
    // Garde la touche précédente si elle reste à moins de ~30° de la direction voulue (évite le zigzag)
    if (prev && (prev.dx || prev.dy)) {
      let diff = Math.abs(want - Math.atan2(prev.dy, prev.dx)); if (diff > Math.PI) diff = 2 * Math.PI - diff;
      if (diff < 0.5) return prev;
    }
    const ang = Math.round(want / (Math.PI / 4)) * (Math.PI / 4);
    return (br.dir = { dx: Math.round(Math.cos(ang)), dy: Math.round(Math.sin(ang)) });
  }

  // Près d'un mur, le joueur ne peut pas se placer derrière le ballon : on force une direction jouable
  function wallSafe(bp, d) {
    const mg = F.PR + F.BR + 8, k = 0.45;
    let { x, y } = d;
    if (bp.y < -F.H + mg && y < k) y = k;
    if (bp.y > F.H - mg && y > -k) y = -k;
    const sx = Math.sign(bp.x) || 1;
    if (Math.abs(bp.x) > F.W - mg && Math.abs(bp.y) > F.GY - 4 && x * sx > -k) x = -k * sx;
    return norm(x, y);
  }

  /* ---------- Conduite de balle et arrêt : contrôle en VITESSE (8 directions, comme au clavier) ---------- */
  function velSteer(br, p, vx, vy) {
    const ex = vx - p.vx, ey = vy - p.vy;
    if (hyp(ex, ey) < 0.06) return (br.dir = { dx: 0, dy: 0 });
    const want = Math.atan2(ey, ex), prev = br.dir;
    if (prev && (prev.dx || prev.dy)) {
      let diff = Math.abs(want - Math.atan2(prev.dy, prev.dx)); if (diff > Math.PI) diff = 2 * Math.PI - diff;
      if (diff < 0.4) return prev;
    }
    const ang = Math.round(want / (Math.PI / 4)) * (Math.PI / 4);
    return (br.dir = { dx: Math.round(Math.cos(ang)), dy: Math.round(Math.sin(ang)) });
  }
  // Se recaler derrière le ballon (par rapport à la direction d) en tournant au plus près
  function realign(br, p, b, d, W) {
    const R = p.r + F.BR, rx = p.x - b.x, ry = p.y - b.y, gap = hyp(rx, ry) - R;
    if (gap > 30) return steer(br, p, b.x - d.x * (R + 4), b.y - d.y * (R + 4), 0.12);
    const th = Math.atan2(ry, rx), phi = Math.atan2(-d.y, -d.x);
    let dth = phi - th; while (dth > Math.PI) dth -= 2 * Math.PI; while (dth < -Math.PI) dth += 2 * Math.PI;
    const ang = th + Math.sign(dth) * Math.min(Math.abs(dth), W.orbitStep), rr = R + W.orbitR;
    return steer(br, p, b.x + Math.cos(ang) * rr, b.y + Math.sin(ang) * rr, 0.3);
  }
  /* Conduire le ballon vers T (puis N) : derrière le ballon, vitesse choisie, freinage avant les virages.
     far = conduite de match vers l'avant (pas de freinage à l'arrivée). */
  function carry(m, br, A, v, T, N, W, far) {
    const p = br.p, b = v.ball, R = p.r + F.BR;
    let d = norm(T.x - b.x, T.y - b.y); const dist = hyp(T.x - b.x, T.y - b.y);
    if (N && dist < W.turnLook) { const dn = norm(N.x - b.x, N.y - b.y), w = 1 - dist / W.turnLook; d = norm(d.x * (1 - w) + dn.x * w, d.y * (1 - w) + dn.y * w); }
    const e = (1 - A.technique) * W.techErr * nz(br.seed + 61, m.tick * 0.7), ce = Math.cos(e), se = Math.sin(e);
    d = { x: d.x * ce - d.y * se, y: d.x * se + d.y * ce };
    const vmaxP = p.acc * 24;
    let turn = 0; if (N) { const dn = norm(N.x - T.x, N.y - T.y); turn = clamp01((1 - (d.x * dn.x + d.y * dn.y)) / 2); }
    let vDes = W.carrySpeed * vmaxP;
    // le ballon roule ~100× sa vitesse avant de s'arrêter : on ne pousse pas plus vite que la distance restante ne le permet
    if (!far) vDes = Math.min(vDes, W.vMin + W.brakeK * dist * (N ? 1 - W.turnSlow * turn : 0.7));
    const rx = p.x - b.x, ry = p.y - b.y, along = rx * d.x + ry * d.y, n = { x: -d.y, y: d.x }, lat = rx * n.x + ry * n.y, gap = hyp(rx, ry) - R;
    br.target = { x: T.x, y: T.y };
    if (along > -R * W.behindTol || Math.abs(lat) > W.alignTol * R) return realign(br, p, b, d, W);
    // derrière et aligné : avancer à vDes le long de d, corriger l'écart latéral, rattraper le ballon s'il s'éloigne
    const va = vDes + W.gapGain * Math.max(0, gap - 2) * 10;
    const vlb = b.vx * n.x + b.vy * n.y;                                  // vitesse latérale du ballon (terme dérivé)
    const corr = lat * W.latGain + vlb * W.latD;
    return velSteer(br, p, d.x * va - n.x * corr, d.y * va - n.y * corr);
  }
  /* ---------- Anticipation physique : le joueur « imagine » ses prochaines touches ----------
     81 enchaînements (direction 1 pendant mpcSplit images, puis direction 2), simulés avec la VRAIE physique
     (joueur, ballon, contact amorti, plots). Il joue la première touche du meilleur enchaînement. */
  const DIRS = [[0, 0], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  function pairHit(a, b) {                    // contact entre deux disques mobiles (même formule que le moteur)
    const dx = a.x - b.x, dy = a.y - b.y, d = hyp(dx, dy), rs = a.r + b.r;
    if (d >= rs || d === 0) return false;
    const nx = dx / d, ny = dy / d, s = a.inv + b.inv, ov = rs - d;
    a.x += nx * ov * a.inv / s; a.y += ny * ov * a.inv / s; b.x -= nx * ov * b.inv / s; b.y -= ny * ov * b.inv / s;
    const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (vn < 0) { const j = -(1 + F.BOUNCE) * vn / s; a.vx += nx * j * a.inv; a.vy += ny * j * a.inv; b.vx -= nx * j * b.inv; b.vy -= ny * j * b.inv; }
    return true;
  }
  function collideStatic(o, c, r, bounce) {     // o rebondit sur un obstacle fixe (plot)
    const dx = o.x - c.x, dy = o.y - c.y, d = hyp(dx, dy), rs = r + c.r;
    if (d >= rs || d === 0) return false;
    const nx = dx / d, ny = dy / d; o.x += nx * (rs - d); o.y += ny * (rs - d);
    const vn = o.vx * nx + o.vy * ny; if (vn < 0) { o.vx -= (1 + bounce) * vn * nx; o.vy -= (1 + bounce) * vn * ny; }
    return true;
  }
  function rollout(P0, B0, obst, acc, ctrl, a1, a2, k, H, goal, W) {
    const p = { ...P0 }, b = { ...B0 }, R = F.PR + F.BR;
    if (goal.opp0) goal.opp = { ...goal.opp0 };
    const ops = goal.opps0 ? goal.opps0.map((o) => ({ ...o })) : null; let avPen = 0, avTouch = 0;
    let oppNear = 0, oppTouch = 0, outPen = 0, clearPen = 0, hit = 0, gapPen = 0, reached = 0, tg = goal.T, turn = 0, head = hyp(b.vx, b.vy) > 0.3 ? Math.atan2(b.vy, b.vx) : null;
    for (let t = 0; t < H; t++) {
      const [dx, dy] = DIRS[t < k ? a1 : a2], l = hyp(dx, dy);
      if (l) { p.vx += dx / l * acc; p.vy += dy / l * acc; }
      p.x += p.vx; p.y += p.vy; p.vx *= F.PDAMP; p.vy *= F.PDAMP;
      b.x += b.vx; b.y += b.vy; b.vx *= F.BDAMP; b.vy *= F.BDAMP;
      // contact joueur-ballon : même calcul que le moteur (joueur inv 0,5, ballon inv 1, amorti si contrôle)
      const ddx = p.x - b.x, ddy = p.y - b.y, d = hyp(ddx, ddy);
      if (d < R && d > 0) {
        const nx = ddx / d, ny = ddy / d, ov = R - d;
        p.x += nx * ov * 0.5 / 1.5; p.y += ny * ov * 0.5 / 1.5; b.x -= nx * ov / 1.5; b.y -= ny * ov / 1.5;
        const vn = (p.vx - b.vx) * nx + (p.vy - b.vy) * ny;
        if (vn < 0) {
          const bounce = F.BOUNCE * (1 - 0.9 * ctrl);
          if (vn < -1.2) { const tx = -ny, ty = nx, vt = (b.vx - p.vx) * tx + (b.vy - p.vy) * ty; b.vx -= tx * vt * 0.35 * ctrl; b.vy -= ty * vt * 0.35 * ctrl; }
          const j = -(1 + bounce) * vn / 1.5;
          p.vx += nx * j * 0.5; p.vy += ny * j * 0.5; b.vx -= nx * j; b.vy -= ny * j;
        }
      }
      if (goal.opp) {
        // L'adversaire prédit : il fonce vers le ballon ; contacts avec le ballon et avec moi
        const o = goal.opp, ox = b.x + b.vx * 4 - o.x, oy = b.y + b.vy * 4 - o.y, ol = hyp(ox, oy) || 1;
        o.vx += ox / ol * o.acc; o.vy += oy / ol * o.acc; o.x += o.vx; o.y += o.vy; o.vx *= F.PDAMP; o.vy *= F.PDAMP;
        const ob = { r: F.PR, x: o.x, y: o.y, vx: o.vx, vy: o.vy, inv: 0.5 }, bb = { r: F.BR, x: b.x, y: b.y, vx: b.vx, vy: b.vy, inv: 1 }, pp = { r: F.PR, x: p.x, y: p.y, vx: p.vx, vy: p.vy, inv: 0.5 };
        if (pairHit(ob, bb)) oppTouch++;
        pairHit(ob, pp);
        Object.assign(o, { x: ob.x, y: ob.y, vx: ob.vx, vy: ob.vy }); Object.assign(b, { x: bb.x, y: bb.y, vx: bb.vx, vy: bb.vy }); Object.assign(p, { x: pp.x, y: pp.y, vx: pp.vx, vy: pp.vy });
        const dob = hyp(o.x - b.x, o.y - b.y) - F.PR - F.BR;
        if (dob < W.protRange) oppNear += (W.protRange - dob) ** 2;
        const dc = hyp(b.x - goal.C.x, b.y - goal.C.y) - (goal.R - W.protMargin);
        if (dc > 0) outPen += dc * dc;
      }
      if (ops) for (const o of ops) {
        // Adversaire prédit : s'il va vers le ballon (ou en est proche), il le poursuit ; sinon il garde sa course
        const tx = b.x + b.vx * 4 - o.x, ty = b.y + b.vy * 4 - o.y, tl = hyp(tx, ty) || 1;
        if (o.chase || tl < W.avChaseD) { o.vx += tx / tl * o.acc; o.vy += ty / tl * o.acc; o.vx *= F.PDAMP; o.vy *= F.PDAMP; }
        o.x += o.vx; o.y += o.vy;
        const db = hyp(b.x - o.x, b.y - o.y) - F.PR - F.BR, dp = hyp(p.x - o.x, p.y - o.y) - 2 * F.PR;
        if (db < W.avR) avPen += (W.avR - db) ** 2;
        if (dp < W.avP) avPen += (W.avP - dp) ** 2;
        if (db <= 0 && !o.hit) { o.hit = 1; avTouch++; }
      }
      for (const c of obst) {
        if (collideStatic(b, c, F.BR, F.BOUNCE)) hit++; if (collideStatic(p, c, F.PR, F.BOUNCE)) hit++;
        // Zone de répulsion : s'approcher d'un obstacle coûte, de plus en plus (ballon et corps)
        const db = hyp(b.x - c.x, b.y - c.y) - c.r - F.BR, dp = hyp(p.x - c.x, p.y - c.y) - c.r - F.PR;
        if (db < W.mpcClearR) clearPen += (W.mpcClearR - db) ** 2;
        if (dp < W.mpcClearP) clearPen += (W.mpcClearP - dp) ** 2;                // le corps du joueur aussi
      }
      const gap = hyp(p.x - b.x, p.y - b.y) - R;
      if (gap > W.mpcGapMax) gapPen += (gap - W.mpcGapMax);
      // Gyroscope : on mesure à quel point le cap du ballon tourne (un virage inutile coûte)
      if (hyp(b.vx, b.vy) > 0.3) { const h = Math.atan2(b.vy, b.vx); if (head != null) { let dh = Math.abs(h - head); if (dh > Math.PI) dh = 2 * Math.PI - dh; turn += dh; } head = h; }
      if (!reached && !goal.stop && hyp(b.x - tg.x, b.y - tg.y) < goal.r) { reached = 1; if (goal.N) tg = goal.N; }
    }
    // Coût : avancer vers la cible (puis la suivante), garder le ballon près du pied, ne pas toucher les plots,
    // ne pas arriver trop vite (le ballon doit pouvoir tourner ou s'arrêter)
    const sp = hyp(b.vx, b.vy), dEnd = hyp(b.x - tg.x, b.y - tg.y);
    let cost;
    // Bien placé : le joueur derrière le ballon dans le sens où il doit aller (ce que fait naturellement un joueur)
    const want = goal.path ? dirAhead(goal.path, b.x, b.y, W.mpcLook) : norm(tg.x - b.x, tg.y - b.y);
    // Terme dérivé : vitesse du ballon PERPENDICULAIRE au chemin (c'est elle qui fait le pendule)
    const vLat = Math.abs(b.vx * want.y - b.vy * want.x);
    const bh = hyp(b.x - p.x, b.y - p.y) || 1, behind = 1 - ((b.x - p.x) * want.x + (b.y - p.y) * want.y) / bh;
    // Arrêt : n'importe où dans la zone convient, ce qui compte c'est d'y être lentement
    if (goal.opp) cost = W.protOpp * oppNear / H + W.protOut * outPen / H + W.protTouch * oppTouch + W.mpcGap * gapPen;
    else if (goal.stop) cost = Math.max(0, dEnd - W.mpcZone) + W.mpcStop * sp + W.mpcGap * gapPen;
    else if (goal.path) {
      // Suivi du tracé : avancer le long du chemin (abscisse curviligne), rester près de la ligne,
      // et ne pas arriver trop vite au prochain virage
      const pr = projPath(goal.path, b.x, b.y);
      const vLim = 0.4 + W.mpcCorner * Math.max(0, pr.toCorner);
      cost = -W.mpcProg * pr.s + W.mpcLat * pr.lat + W.mpcGap * gapPen + W.mpcVel * Math.max(0, sp - vLim) ** 2 + W.mpcBehind * behind
        + W.mpcLatD * vLat + W.mpcTurnRate * turn;
    } else {
      const d0 = hyp(B0.x - goal.T.x, B0.y - goal.T.y);
      const prog = reached ? d0 + (goal.N ? hyp(goal.T.x - goal.N.x, goal.T.y - goal.N.y) - dEnd : 0) + 30 : d0 - dEnd;
      const vLim = 0.4 + W.mpcVelK * dEnd * (goal.N || goal.far ? 2.5 : 1);
      // écart latéral à la ligne ballon → cible : avec 8 directions de touche, un petit angle n'est jamais corrigé sinon
      const gx = goal.T.x - B0.x, gy = goal.T.y - B0.y, gl = hyp(gx, gy) || 1, lat = Math.abs((b.x - B0.x) * gy - (b.y - B0.y) * gx) / gl;
      cost = -W.mpcProg * prog + W.mpcGap * gapPen + W.mpcVel * Math.max(0, sp - vLim) ** 2 + W.mpcAimLat * lat;
    }
    return cost + W.mpcHit * hit + W.mpcClear * clearPen / H + (ops ? W.avK * avPen / H + W.avTouch * avTouch : 0);
  }
  // Projection d'un point sur une polyligne : abscisse curviligne s, écart latéral, distance au prochain virage
  // Poursuite (« pure pursuit ») : direction vers un point situé `look` px plus loin sur le tracé
  /* Lecture des obstacles sur le tracé : si un plot est sur (ou trop près d') un segment, on ajoute un point
     de contournement du côté opposé. Même idée pour des adversaires immobiles. */
  function planAround(path, cones, W) {
    const out = [path[0]];
    for (let i = 1; i < path.length; i++) {
      let a = out[out.length - 1]; const b = path[i];
      for (let pass = 0; pass < 2; pass++) {
        const dx = b.x - a.x, dy = b.y - a.y, L = hyp(dx, dy) || 1, u = { x: dx / L, y: dy / L }, n = { x: -u.y, y: u.x };
        let worst = null, wd = W.planClear;
        for (const c of cones) {
          const t = ((c.x - a.x) * u.x + (c.y - a.y) * u.y) / L; if (t < 0.05 || t > 0.95) continue;
          const side = (c.x - a.x) * n.x + (c.y - a.y) * n.y; if (Math.abs(side) < wd) { wd = Math.abs(side); worst = { c, side }; }
        }
        if (!worst) break;
        const sg = worst.side >= 0 ? -1 : 1, D = W.planDist + worst.c.r;      // on passe de l'autre côté du plot
        const det = { x: worst.c.x + n.x * sg * D, y: worst.c.y + n.y * sg * D };
        out.push(det); a = det;
      }
      out.push(b);
    }
    return out;
  }
  function dirAhead(path, x, y, look) {
    const pr = projPath(path, x, y); let target = pr.s + look, acc = 0;
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1], L = hyp(b.x - a.x, b.y - a.y) || 1;
      if (acc + L >= target || i === path.length - 2) { const t = Math.min(1, Math.max(0, (target - acc) / L)); return norm(a.x + (b.x - a.x) * t - x, a.y + (b.y - a.y) * t - y); }
      acc += L;
    }
    return { x: 1, y: 0 };
  }
  function dirOnPath(path, x, y) {           // direction du chemin à l'endroit où se trouve le ballon
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1], dx = b.x - a.x, dy = b.y - a.y, L = hyp(dx, dy) || 1;
      if (((x - a.x) * dx + (y - a.y) * dy) / (L * L) < 1 || i === path.length - 2) return norm(b.x - x, b.y - y);
    }
    return { x: 1, y: 0 };
  }
  function projPath(path, x, y) {
    // On avance segment par segment, DANS L'ORDRE (on ne saute pas au segment le plus proche)
    let acc = 0;
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1], dx = b.x - a.x, dy = b.y - a.y, L = hyp(dx, dy) || 1;
      const t = ((x - a.x) * dx + (y - a.y) * dy) / (L * L);
      if (t >= 1 && i < path.length - 2) { acc += L; continue; }
      const tc = Math.max(0, Math.min(1, t));
      return { s: acc + tc * L, lat: hyp(a.x + dx * tc - x, a.y + dy * tc - y), toCorner: (1 - tc) * L + (i + 2 < path.length ? 0 : 400) };
    }
    return { s: acc, lat: 0, toCorner: 0 };
  }
  // Contournement des adversaires : parmi 16 directions, celle qui garde le ballon (course porteur / adversaires sur
  // ~0,8 s, calcul du juge) tout en avançant vers la cible. Recalculé régulièrement : le point de passage évolue.
  function avoidWaypoint(m, br, A, v, p, T, W) {
    const Jg = PF.judge || (typeof require === 'function' ? (require('./decision.js'), PF.judge) : null); if (!Jg || !T) return null;
    const b = v.ball, opps = v.opps.filter((e) => e.seen && hyp(e.x - b.x, e.y - b.y) < W.avScan);
    if (!opps.length) { br.avDir = null; br.avCands = null; return null; }
    if (br.avPlan && m.tick < br.avPlan.until) return br.avPlan.wp;
    const me = { x: b.x, y: b.y, vx: 0, vy: 0, acc: p.acc, prof: p.prof, team: p.team, id: p.id };
    const os = opps.map((e) => ({ x: e.x, y: e.y, vx: e.vx, vy: e.vy, acc: e.q.acc, prof: e.q.prof, team: e.q.team, id: e.id }));
    const g = norm(T.x - b.x, T.y - b.y), dT = hyp(T.x - b.x, T.y - b.y), vc = W.carryV * (0.8 + 0.2 * A.vitesse);
    let best = null; const cands = [];
    for (let i = 0; i < 16; i++) {
      const an = i * Math.PI / 8, dir = { x: Math.cos(an), y: Math.sin(an) }, prog = dir.x * g.x + dir.y * g.y;
      const end = { x: b.x + dir.x * vc * W.avH, y: b.y + dir.y * vc * W.avH };
      if (Math.abs(end.x) > F.W - 15 || Math.abs(end.y) > F.H - 15) continue;
      // Deux sortes d'adversaires : ceux qui viennent au ballon (ou immobiles, qui peuvent sortir) → course du juge ;
      // ceux qui passent (vitesse ailleurs que vers le ballon) → on prolonge leur course et on garde ses distances
      let margin = 60, clear = 99;
      for (const o of os) {
        const sp = hyp(o.vx, o.vy), tb = norm(b.x - o.x, b.y - o.y), passing = sp > 0.5 && (o.vx * tb.x + o.vy * tb.y) / sp < 0.6 && hyp(o.x - b.x, o.y - b.y) > W.avChaseD;
        for (let t = 0; t <= W.avH; t += 3) {
          const x = b.x + dir.x * vc * t, y = b.y + dir.y * vc * t;
          if (passing) clear = Math.min(clear, hyp(x - o.x - o.vx * t, y - o.y - o.vy * t) - F.PR - F.BR);
          else margin = Math.min(margin, Jg.reachT(o, x, y, W.avReact) - t);
        }
      }
      const misr = nz(br.seed + i * 2.7, m.tick * 0.2) * (1 - A.anticipation) * W.readNoise;
      const P = 1 / (1 + Math.exp(-(margin + misr - W.pMargin) / W.pScale)) / (1 + Math.exp(-(clear - W.avClear) / 6));
      let sc = P * (W.avProg * prog + 1) - (1 - P) * W.avRisk;
      if (br.avDir && dir.x * br.avDir.x + dir.y * br.avDir.y > 0.95) sc += W.avHyst;
      cands.push({ dir, P, prog, sc, margin, clear });
      if (!best || sc > best.sc) best = { sc, dir, P, prog };
    }
    if (!best) return null;
    br.avDir = best.dir; br.avCands = cands; br.avT = m.tick;
    // chemin direct dégagé : on garde la cible
    const wp = best.prog > 0.97 ? null : { x: b.x + best.dir.x * Math.min(150, dT + 40), y: b.y + best.dir.y * Math.min(150, dT + 40) };
    br.avPlan = { wp, until: m.tick + Math.round(W.avEvery * (1 + (1 - A.anticipation))) };
    return wp;
  }
  function mpc(m, br, A, v, goal, W) {
    const p = br.p;
    // Réflexe anti-blocage : immobile alors que le ballon n'est plus au pied → on se replace derrière le ballon
    const gapNow = hyp(p.x - v.ball.x, p.y - v.ball.y) - p.r - F.BR;
    // « bloqué » = pas déplacé de plus de 8 px en une seconde (même s'il vibre sur place), ballon pas au pied
    const realStuck = !goal.opp0 && gapNow > 12 && hyp(v.ball.vx, v.ball.vy) < 0.3;   // ballon arrêté, loin du pied (pas en protection)
    if (!br.anc || hyp(p.x - br.anc.x, p.y - br.anc.y) > 8 || !realStuck) br.anc = { x: p.x, y: p.y, t: m.tick };
    if (m.tick - br.anc.t > 60) { br.unstick = m.tick + 45; br.anc = null; }
    if (br.unstick && m.tick < br.unstick) {
      const T = goal.path && goal.path[1] ? goal.path[1] : goal.T || v.ball, dd = norm(T.x - v.ball.x, T.y - v.ball.y);
      br.mpcPlan = null;
      // se replacer derrière le ballon… en contournant les obstacles (sinon on pousse le plot qui gêne)
      const R = p.r + F.BR, bh = { x: v.ball.x - dd.x * (R + 4), y: v.ball.y - dd.y * (R + 4) };
      const cones = (m.posts || []).filter((c) => c.cone && hyp(c.x - p.x, c.y - p.y) < 260);
      const pts = planAround([{ x: p.x, y: p.y }, bh], cones, { ...W, planClear: W.planClear + 10 });
      // collé à un plot : d'abord s'en décoller (en s'écartant de lui, tourné vers la cible)
      const glued = cones.find((c) => hyp(c.x - p.x, c.y - p.y) < c.r + p.r + 6);
      if (glued) {
        const aw = norm(p.x - glued.x, p.y - glued.y), to = norm(bh.x - p.x, bh.y - p.y), e = norm(aw.x * 0.65 + to.x * 0.35, aw.y * 0.65 + to.y * 0.35);
        return steer(br, p, p.x + e.x * 40, p.y + e.y * 40, 0);
      }
      return gapNow > 30 ? steer(br, p, pts[1].x, pts[1].y, 0.12) : realign(br, p, v.ball, dd, W);
    }
    if (br.mpcPlan && m.tick < br.mpcPlan.until) return br.mpcPlan.out;
    const obst = (m.posts || []).filter((c) => c.cone && hyp(c.x - p.x, c.y - p.y) < 260);
    // En protection, le joueur a ses propres réglages (il anticipe plus loin et réfléchit plus souvent sous pression)
    if (!goal.opp0 && W.avOn) {
      const ops = []; for (const e of v.opps) if (e.seen && hyp(e.x - p.x, e.y - p.y) < 300) {
        const tb = norm(v.ball.x - e.x, v.ball.y - e.y), sp = hyp(e.vx, e.vy);
        ops.push({ x: e.x, y: e.y, vx: e.vx, vy: e.vy, acc: e.q ? e.q.acc : 0.1, chase: sp > 0.5 && (e.vx * tb.x + e.vy * tb.y) / sp > 0.6 });
      }
      goal = { ...goal, opps0: ops.length ? ops : null };
    }
    if (goal.opp0) W = { ...W, mpcH: W.protH, mpcSplit: W.protSplit, mpcEvery: W.protEvery, mpcGap: W.protGap, mpcGapMax: W.protGapMax };
    const H = Math.max(6, Math.round(W.mpcH * (0.35 + 0.65 * A.anticipation))), k = Math.max(1, Math.round(W.mpcSplit));
    const ctrl = 0.2 + 0.8 * A.technique;
    const P0 = { x: p.x, y: p.y, vx: p.vx, vy: p.vy }, B0 = { x: v.ball.x, y: v.ball.y, vx: v.ball.vx, vy: v.ball.vy };
    let best = 0, bc = Infinity;
    // 2e touche : même direction, une des deux voisines, ou relâcher (≈ 36 enchaînements au lieu de 81)
    for (let a1 = 0; a1 < 9; a1++) for (const a2 of a1 === 0 ? [0, 1, 3, 5, 7] : [a1, 1 + (a1 % 8), 1 + ((a1 + 6) % 8), 0]) {
      let c = rollout(P0, B0, obst, p.acc, ctrl, a1, a2, k, H, goal, W);
      if (br.mpcLast === a1) c -= 0.5;                                        // légère préférence pour continuer
      if (br.mpcLast != null && br.mpcLast !== a1) {                          // changer de touche coûte selon l'angle
        const ang = (i) => (i === 0 ? null : (i - 1) * Math.PI / 4), u1 = ang(a1), u0 = ang(br.mpcLast);
        let dA = u1 == null || u0 == null ? Math.PI / 2 : Math.abs(u1 - u0); if (dA > Math.PI) dA = 2 * Math.PI - dA;
        c += W.mpcSwitch * dA;
      }
      if (c < bc) { bc = c; best = a1; }
    }
    if (Math.random() < (1 - A.technique) * 0.15) best = best === 0 ? 0 : 1 + ((best - 1 + (Math.random() < 0.5 ? 1 : 7)) % 8);   // touche ratée
    br.mpcLast = best;
    const out = { dx: DIRS[best][0], dy: DIRS[best][1] };
    br.mpcPlan = { out, until: m.tick + Math.max(1, Math.round(W.mpcEvery + (1 - A.reaction) * 4)) };
    br.target = goal.T;
    return out;
  }
  /* Arrêter le ballon : se mettre devant lui (sur sa trajectoire) et l'amortir */
  function stopBall(m, br, A, v, W) {
    const p = br.p, b = v.ball, R = p.r + F.BR, sp = hyp(b.vx, b.vy);
    if (sp < 0.15) { br.target = { x: p.x, y: p.y }; return velSteer(br, p, 0, 0); }
    const u = norm(b.vx, b.vy), fr = { x: b.x + u.x * (R + 1) + b.vx * W.stopLead, y: b.y + u.y * (R + 1) + b.vy * W.stopLead };
    br.target = fr;
    const rx = p.x - b.x, ry = p.y - b.y, ahead = rx * u.x + ry * u.y;
    if (ahead < R * 0.5 && hyp(rx, ry) < R + 30) return realign(br, p, b, { x: -u.x, y: -u.y }, W);   // contourner pour passer devant
    if (hyp(fr.x - p.x, fr.y - p.y) < 6) return velSteer(br, p, 0, 0);                          // en place : on bloque
    return steer(br, p, fr.x, fr.y, 0.15);
  }
  // Le ballon arrive-t-il vite sur moi ? (vitesse vers moi > 1,8 et à moins de 70 px)
  function amorti(p, v) {
    const dx = p.x - v.ball.x, dy = p.y - v.ball.y, d = hyp(dx, dy);
    return d < 70 && d > 5 && (v.ball.vx * dx + v.ball.vy * dy) / d > 1.8;
  }
  // Conduite « par le chemin » : ce qu'on donne à la conduite par anticipation.
  // rtExec = 0 : le tracé, repris depuis le ballon ; rtExec = 1 : comme au slalom, la porte à franchir (prochain virage du
  // tracé) et la suivante — la conduite prépare le virage d'après.
  function routeGoal(a, v, W) {
    const pts = a.path.slice(1).filter((q, i, arr) => i === arr.length - 1 || hyp(q.x - v.ball.x, q.y - v.ball.y) > 34);
    if (W.rtExec && pts.length) return { T: pts[0], N: pts[1] || null, r: W.rtGate, far: pts.length < 2 };
    return { T: a.T, r: 28, path: [{ x: v.ball.x, y: v.ball.y }, ...pts] };
  }
  function execute(m, br, A, v) {
    const p = br.p, a = br.action;
    if (!a) return ZERO;
    if (a.type === 'carryNet') return gesteConduite().out(m, br, a);   // geste appris « amener le ballon dans une direction » (js/geste-conduite.js)
    if (a.type === 'receive' && a.pose) br.rcvT = m.tick;             // contrôle posé : dernière image passée à contrôler
    const W = W_(m, p.team);
    if (a.type === 'receive' && W.otShot > 0 && (!a.planDir || a.psDir) && !a.noOT && prescanFresh(m, br) && br.prescan.best.kind === 'tir') {
      // Reprise : le tir prévu est bon et le ballon m'arrive d'un angle jouable → je frappe en une touche
      const ps = br.prescan, bv = hyp(v.ball.vx, v.ball.vy), T = ps.best.T, out = norm(T.x - v.ball.x, T.y - v.ball.y);
      const dev = bv > 0.3 ? -(v.ball.vx * out.x + v.ball.vy * out.y) / bv : 1, db = hyp(v.ball.x - p.x, v.ball.y - p.y);
      if (bv > 0.3 && ps.best.q >= W.otShot && dev > Math.cos(W.otShotAng) && db < W.otDist && !a.otTried && (a.otTried = true) && Math.random() < 0.5 + 0.5 * A.technique) {
        br.action = { type: 'shoot', aim: { x: T.x, y: T.y }, oneTouch: true, err: gauss() * (1 - A.technique) * 0.35 * v.stress, label: 'Reprise' };
        return execute(m, br, A, v);
      }
    }
    if (a.type === 'receive' && W.otOn && (!a.planDir || a.poseAuto) && !a.noOT && prescanFresh(m, br) && br.prescan.best.kind !== 'conduite' && br.prescan.best.kind !== 'tir') {
      const ps = br.prescan, bv = hyp(v.ball.vx, v.ball.vy), T = ps.best.T, out = norm(T.x - v.ball.x, T.y - v.ball.y);
      // Contrôle posé en match (poseOn) : si j'aurai au moins poseCtl images d'avance sur le premier adversaire quand le ballon m'arrivera,
      // je contrôle et je redonne proprement ; la une touche est gardée pour quand il est trop près
      let calm = false;
      if (W.poseOn > 0.5 && W.poseCtl > 0 && bv > 0.3) { let tO = 1e9; for (const o of v.opps) if (o.seen) tO = Math.min(tO, reachTime(o, p.x, p.y, o.q.acc)); calm = tO - Math.max(0, hyp(v.ball.x - p.x, v.ball.y - p.y) - p.r - F.BR) / bv >= W.poseCtl; }
      // angle entre « renvoyer d'où vient le ballon » et la passe voulue : 0° = remise au passeur (la plus simple)
      const dev = bv > 0.3 ? -(v.ball.vx * out.x + v.ball.vy * out.y) / bv : 1;
      const db = hyp(v.ball.x - p.x, v.ball.y - p.y);
      if (!calm && bv > 0.3 && ps.best.P > W.otMinP && dev > Math.cos(W.otMaxAng) && db < W.otDist && !a.otTried && (a.otTried = true) && Math.random() < 0.5 + 0.5 * A.technique) {
        br.action = { type: 'pass', mate: ps.best.mate, aim: { x: T.x, y: T.y }, oneTouch: true, fixed: true, noInstinct: true, kind: ps.best.kind, err: gauss() * (1 - A.technique) * 0.35 * v.stress, label: 'Remise en une touche → ' + ps.best.name };
        return execute(m, br, A, v);
      }
    }
    if (W.psOn && !ONBALL[a.type] && a.type !== 'carry' && a.type !== 'stop' && a.type !== 'protect' && a.type !== 'keep' && m.tick >= (br.psNext || 0)) {
      // Le plan de réception ne sert qu'à ceux qui peuvent recevoir : le ballon vient vers moi, ou mon équipe l'a et je suis
      // à portée de passe. Les autres (équipe qui défend, joueurs trop loin) ne le calculent pas — c'était la moitié du temps de calcul.
      const forMe = a.type === 'receive' || (m.ai && m.ai.pass && m.ai.pass.to === p.id);
      const tp = m.ai && m.ai.teams[p.team], can = forMe || !W.psGate || (tp && tp.phase !== 'def' && hyp(v.ball.x - p.x, v.ball.y - p.y) < W.psRange);
      br.psNext = m.tick + Math.round((forMe || !W.psGate ? W.psEvery : W.psIdle) * (1 + (1 - A.vision) * 3));
      if (m.ai && can) prescan(m, br, A, v, W);
    }
    let tx, ty, arrive = 0.06, k = false, kickD = 0;   // kickD : distance visée pour doser la frappe
    if (a.type === 'protect') {
      const o = v.opps[0];
      const goal = { protect: true, C: a.C, R: a.R, T: a.C, opp0: o ? { x: o.x, y: o.y, vx: o.vx, vy: o.vy, acc: o.q.acc } : null };
      const out = mpc(m, br, A, v, goal, W);
      return { ...out, k: false, power: 1, ctrl: (0.2 + 0.8 * A.technique) / v.stress };
    }
    if (a.type === 'carry' || a.type === 'stop' || a.type === 'dribble') {
      let o;
      // L'anticipation ne modélise pas encore les adversaires : en match on garde le geste réglé (sauf réglage mpcMatch)
      // conduite décidée vers un POINT (options chiffrées) : la conduite par anticipation travaillée dans les exercices
      if (PF.config.mpc && (a.type !== 'dribble' || PF.config.mpcMatch || (a.T && W.carryMpc))) {
        // Conduite par anticipation physique (simulation mentale des prochaines touches)
        let goal = a.type === 'stop' ? { T: { x: a.T ? a.T.x : v.ball.x, y: a.T ? a.T.y : v.ball.y }, stop: true }
          : a.type === 'carry' ? (a.path ? { T: a.T, path: a.path, r: a.r || 28 } : { T: a.T, N: a.N, r: a.r || 28 })
          : a.path && W.carryMpc ? routeGoal(a, v, W)   // conduite « par le chemin »
          : a.T ? { T: a.T, far: true, r: 28 } : { T: { x: v.ball.x + a.dir.x * 200, y: v.ball.y + a.dir.y * 200 }, far: true, r: 28 };
        // Adversaires sur le chemin : on choisit une direction de contournement (même course que le juge), puis on y conduit
        if (a.type !== 'stop' && !goal.path) {
          const wp = W.avOn && a.type === 'carry' ? avoidWaypoint(m, br, A, v, p, goal.T, W) : null;   // une conduite décidée a déjà choisi sa direction
          // conduite vers un point : on la suit comme un tracé partant du ballon (corrige les petits angles, se replace derrière)
          if (W.carryPath && a.type === 'carry') goal = { path: [{ x: v.ball.x, y: v.ball.y }, ...(wp ? [wp] : []), goal.T], T: goal.T, r: goal.r || 28 };
          else if (wp) goal = { T: wp, far: true, r: 28 };
        }
        o = mpc(m, br, A, v, goal, W);
      }
      else if (a.type === 'stop') o = stopBall(m, br, A, v, W);
      else if (a.type === 'carry') o = carry(m, br, A, v, a.T, a.N, W, false);
      else o = carry(m, br, A, v, { x: v.ball.x + a.dir.x * 200, y: v.ball.y + a.dir.y * 200 }, null, W, true);
      br.aim = a.type === 'dribble' ? { x: v.ball.x + a.dir.x * 80, y: v.ball.y + a.dir.y * 80 } : null;
      return { ...o, k: false, power: 1, ctrl: (0.2 + 0.8 * A.technique) / v.stress };
    }
    const mv = PF.gestes && PF.gestes.MOVE[a.type] ? PF.gestes.executeMove(m, br, A, v, a) : null;
    if (mv) { tx = mv.tx; ty = mv.ty; arrive = mv.arrive; br.aim = mv.push ? { x: v.ball.x + mv.push.x * 80, y: v.ball.y + mv.push.y * 80 } : null; }
    else if (a.type === 'follow' && br.plan) {
      const pl = br.plan; br.aim = null;
      if (pl.wp && !pl.wpDone && hyp(pl.wp.x - p.x, pl.wp.y - p.y) < 16) pl.wpDone = true;
      if (pl.wp && !pl.wpDone) { tx = pl.wp.x; ty = pl.wp.y; arrive = 0; }
      else { const i = intercept(v.me, v.ball, p.acc, 80); tx = i.x; ty = i.y; arrive = 0; }
    }
    else if (ONBALL[a.type]) {
      const bp = E.predictBall(v.ball.x, v.ball.y, v.ball.vx, v.ball.vy, 3);
      let aim = a.aim;
      if (a.type === 'pass' && !a.space && !a.fixed) { const e = v.mates.find((x) => x.id === a.mate); if (e) aim = { x: e.x + e.vx * 12, y: e.y + e.vy * 12 }; }   // passe dans l'espace : on garde le point visé
      if (a.type === 'dribble') aim = { x: bp.x + a.dir.x * 100, y: bp.y + a.dir.y * 100 };
      let d = norm(aim.x - bp.x, aim.y - bp.y);
      const ce = Math.cos(a.err), se = Math.sin(a.err); d = { x: d.x * ce - d.y * se, y: d.x * se + d.y * ce };
      if (a.type !== 'bank') d = wallSafe(bp, d);
      // Ballon qui roule : sa vitesse s'ajoute à la frappe → on frappe dans la direction qui, ajoutée à son mouvement,
      // donne la trajectoire voulue (kickComp = part de compensation, 0 = aucune)
      let kimp = 0;
      if ((a.type === 'pass' || a.type === 'shoot') && W.kickComp > 0) {
        // tir : même compensation de direction, à pleine puissance
        const S = a.type === 'shoot' ? p.kick : passSpeed(a.kd || hyp(aim.x - bp.x, aim.y - bp.y), p.kick, a.vEnd ?? W.passVEnd), f = 0.97 * W.kickComp;
        const c = { x: S * d.x - f * v.ball.vx, y: S * d.y - f * v.ball.vy }; kimp = hyp(c.x, c.y); d = norm(c.x, c.y);
      }
      br.kdir = d;
      br.stuck = hyp(v.ball.x - p.x, v.ball.y - p.y) < p.r + F.BR + 30 ? (br.stuck || 0) + 1 : 0;
      const R = p.r + F.BR, rx = p.x - bp.x, ry = p.y - bp.y, along = rx * d.x + ry * d.y, side = -rx * d.y + ry * d.x;
      const farB = hyp(bp.x - p.x, bp.y - p.y) > R + 28;
      const th = Math.atan2(p.y - bp.y, p.x - bp.x), phi = Math.atan2(-d.y, -d.x);   // ma position / position voulue autour du ballon
      let dth = phi - th; while (dth > Math.PI) dth -= 2 * Math.PI; while (dth < -Math.PI) dth += 2 * Math.PI;
      // Seuil pour tourner autour du ballon avant de frapper : fixe (0,45 rad), ou lié à la précision exigée si orbitPrec > 0
      let orbTh = W.orbitMax;
      if (W.orbitPrec > 0 && (a.type === 'pass' || a.type === 'shoot')) {
        const dist0 = hyp(aim.x - bp.x, aim.y - bp.y) || 1;
        orbTh = Math.max(0.05, Math.min(W.orbitMax, Math.atan((a.tw || 35) / dist0) * W.orbitPrec));
      }
      if (farB && along > -R * 0.6 && a.type !== 'dribble') {
        // Loin et mal orienté : pas de grand détour, on va d'abord au ballon (on décidera au contact)
        const i = intercept(v.me, v.ball, p.acc, 40); tx = i.x; ty = i.y; arrive = 0;
      } else if (!farB && Math.abs(dth) > orbTh) {
        // Conduite / protection : tourner AU PLUS PRÈS du ballon pour changer d'angle,
        // en passant du côté de l'adversaire (le corps reste entre lui et le ballon)
        if (!br.orbit) {
          let sign = Math.sign(dth) || 1, no = null, nd2 = 90;
          for (const o of v.opps) if (o.seen) { const dd = hyp(o.x - bp.x, o.y - bp.y); if (dd < nd2) { nd2 = dd; no = o; } }
          if (no) {
            let dpsi = Math.atan2(no.y - bp.y, no.x - bp.x) - th; while (dpsi > Math.PI) dpsi -= 2 * Math.PI; while (dpsi < -Math.PI) dpsi += 2 * Math.PI;
            if (Math.sign(dpsi) !== sign && Math.abs(dth) < 2.6) sign = Math.sign(dpsi) || sign;   // l'arc qui passe devant l'adversaire
          }
          br.orbit = sign;
        } else {
          // Le ballon a bougé : si l'autre sens devient nettement plus court, on change (pas de tour complet sur soi-même)
          const left = br.orbit === Math.sign(dth) ? Math.abs(dth) : 2 * Math.PI - Math.abs(dth);
          if (left > Math.PI + W.orbitHyst) br.orbit = -br.orbit;
        }
        const step = W.passOrbit * (0.6 + 0.4 * A.technique) * br.orbit, ang = th + step, rr = R + W.orbitGap + (1 - A.technique) * 6;
        // orbitLead : le ballon roule pendant que je tourne → je vise autour de là où il SERA (images d'avance en plus)
        const bo = W.orbitLead > 0 ? E.predictBall(v.ball.x, v.ball.y, v.ball.vx, v.ball.vy, 3 + W.orbitLead) : bp;
        tx = bo.x + Math.cos(ang) * rr; ty = bo.y + Math.sin(ang) * rr; arrive = W.orbitArrive;
      } else if (along > -R * 0.6) {                             // mauvais côté : contourner, toujours du même côté
        if (!br.side) br.side = side >= 0 ? 1 : -1;
        const sd = br.side;
        tx = bp.x - d.x * (R + 10) - d.y * sd * (R + 14); ty = bp.y - d.y * (R + 10) + d.x * sd * (R + 14); arrive = 0.12;
      } else if ((br.side = 0, br.orbit = 0, Math.abs(side) > 8 && -along > R + 4)) {   // se placer derrière le ballon
        tx = bp.x - d.x * (R + W.passBehind); ty = bp.y - d.y * (R + W.passBehind); arrive = 0.1;
      } else {                                                   // traverser le ballon
        tx = bp.x + d.x * (a.type === 'dribble' ? 20 : W.passThrough); ty = bp.y + d.y * (a.type === 'dribble' ? 20 : W.passThrough); arrive = 0;
      }
      // Frappe en une touche (reprise) : se placer sur la trajectoire du ballon, derrière lui par rapport à la cible,
      // et frapper au contact (pas de contrôle)
      if (a.oneTouch) {
        const fk = 0.97 * W.kickComp, bsp = hyp(v.ball.vx, v.ball.vy), bd = bsp > 1e-6 ? { x: v.ball.vx / bsp, y: v.ball.vy / bsp } : { x: 0, y: 0 };
        // point de frappe à l'instant t : où sera le ballon, et où me placer (derrière lui par rapport à la frappe RÉELLE,
        // compensée du ballon qui arrive ; la passe est dosée, pas frappée à fond)
        const spotAt = (t, back) => {
          const q = clampField(E.predictBall(v.ball.x, v.ball.y, v.ball.vx, v.ball.vy, t), 5), e = norm(aim.x - q.x, aim.y - q.y);
          const S = a.type === 'pass' ? passSpeed(hyp(aim.x - q.x, aim.y - q.y), p.kick, a.vEnd ?? W.passVEnd) * W.otPow : p.kick;
          const dk = Math.pow(F.BDAMP, t), dq = norm(S * e.x - fk * v.ball.vx * dk, S * e.y - fk * v.ball.vy * dk);
          return { q, dq, sp: bsp * dk, sx: q.x - dq.x * back, sy: q.y - dq.y * back };
        };
        br.otFree = false;
        if (a.type === 'pass' && W.otFree) {
          // Passe en une touche SANS adversaire sur le ballon : ne pas courir à sa rencontre (on se ferme l'angle), mais choisir
          // sur sa trajectoire le point où le geste est le plus facile — ballon ralenti et/ou mieux dans l'axe de la frappe —
          // tant qu'aucun adversaire ne peut y être avant. Attendre a un coût (otTime par image).
          const back = (F.PR + F.BR) * W.otBack; let best = null, bs = -1e9;
          for (let t = 0; t <= 120; t += 2) {
            const c = spotAt(t, back);
            let safe = true; for (const o of v.opps) if (reachTime(o, c.q.x, c.q.y, o.q.acc) < t + W.otSafe) { safe = false; break; }
            if (!safe) break;                                                    // au-delà, l'adversaire y est avant le ballon
            if (reachTime(v.me, c.sx, c.sy, p.acc) > t - W.otLead) continue;
            const sc = -c.sp * (1 + c.dq.x * bd.x + c.dq.y * bd.y) - W.otTime * t;   // difficulté = vitesse du ballon × désaxement
            if (sc > bs) { bs = sc; best = c; }
          }
          if (best) { tx = best.sx; ty = best.sy; arrive = W.otArrive; br.otFree = true; }
        }
        if (!br.otFree) {   // sous pression (ou reprise) : au plus tôt
          const back = (F.PR + F.BR) * W.oneTouchBack;
          for (let t = 0; t <= 120; t += 2) {
            const c = spotAt(t, back);
            if (reachTime(v.me, c.sx, c.sy, p.acc) <= t - W.oneTouchLead) { tx = c.sx; ty = c.sy; arrive = 0; break; }
          }
        }
        if (a.type === 'pass') {   // impulsion à donner au contact = vitesse voulue − vitesse du ballon qui arrive
          const e = norm(aim.x - v.ball.x, aim.y - v.ball.y), S = passSpeed(hyp(aim.x - v.ball.x, aim.y - v.ball.y), p.kick, a.vEnd ?? W.passVEnd) * W.otPow, fk = 0.97 * W.kickComp;
          br.kimp = hyp(S * e.x - fk * v.ball.vx, S * e.y - fk * v.ball.vy);
        }
      }
      if (a.type !== 'dribble') {
        const bx = v.ball.x - p.x, by = v.ball.y - p.y, bl = hyp(bx, by) || 1;
        // Bloqué trop longtemps : il accepte un angle moins bon (« il frappe comme il peut »)
        let base = a.type === 'clear' ? 0.7 : a.oneTouch ? (br.otFree ? W.otTol : W.oneTouchTol) : a.type === 'shoot' ? W.shotTol : W.tolPass - 0.12 * v.pressure;   // sous pression la passe part plus vite
        if (a.type === 'pass' || a.type === 'shoot') {
          // Précision exigée par la cible : demi-largeur / distance (une petite cible lointaine exige d'être bien aligné)
          const tw = a.tw || 35, dist = hyp(aim.x - bp.x, aim.y - bp.y) || 1, need = Math.cos(Math.min(0.7, Math.atan(tw / dist) * (a.type === 'shoot' ? W.shotPrecK : W.precK)));
          base = a.oneTouch ? base : Math.max(base * (v.pressure > 0.5 ? 1 : 0), need);
        }
        const tol = base - Math.min(0.9, Math.max(0, br.stuck - W.stuckT) / W.stuckS);   // bloqué longtemps : il accepte un angle moins bon
        const closing = (p.vx * bx + p.vy * by) / bl;               // vitesse vers le ballon
        // Passe instinctive : au contact, un coéquipier VU dans l'axe de mon pied, ligne libre → je joue tout de suite
        if (!k && !a.noInstinct && bl - R < F.KDIST + 2 && a.type !== 'shoot' && (v.pressure > 0.2 || br.blocked > 0.3 || a.type === 'pass')) {
          const nat = { x: bx / bl, y: by / bl }, need = 0.35 + 0.35 * A.decision;
          let bestM = null, bq = 0;
          for (const e of v.mates) {
            if (!e.seen || e.q.slot === 0) continue;
            const ea = m.ai ? m.ai.brains[e.id].action : null, lk = ea && RUNS[ea.type] ? 28 : 12;
            const L = clampField({ x: e.x + e.vx * lk, y: e.y + e.vy * lk }, 20), d = hyp(L.x - v.ball.x, L.y - v.ball.y);
            if (d < 60 || d > p.kick * 85) continue;
            const cosA = ((L.x - v.ball.x) * nat.x + (L.y - v.ball.y) * nat.y) / d;
            if (cosA < W.instinctCos) continue;
            const lane = laneClear(v.ball.x, v.ball.y, L.x, L.y, v.opps, passSpeed(d, p.kick)) * (1 - W.laneMates * (1 - mateClear(v.ball.x, v.ball.y, L.x, L.y, v, e.id)));
            const own = (L.x * v.s + F.W) / (2 * F.W) < 0.2 && v.pressure > 0.5;   // pas de passe en retrait dans sa surface sous pression
            const q = lane * (0.6 + 0.4 * cosA) + (br.rplan && br.rplan.mate === e.id && lane > 0.6 ? 0.15 : 0);
            if (lane > need && !own && q > bq) { bq = q; bestM = e; }
          }
          if (bestM) { br.rplan = null; k = true; p.intent = 'pass'; if (a.mate !== bestM.id) a.space = false; a.mate = bestM.id; kickD = hyp(bestM.x - v.ball.x, bestM.y - v.ball.y); a.label = 'Passe → ' + bestM.q.prof.name; }
        }
        // Sous pression, au contact : frapper dans la direction naturelle si elle va vers l'avant et pas vers notre but
        const nat = { x: bx / bl, y: by / bl }, ownDir = norm(-v.s * F.W - v.ball.x, -v.ball.y);
        if (!a.noReflex && bl - R < F.KDIST + 1 && v.pressure > 0.5 && nat.x * v.s > 0.25 && nat.x * ownDir.x + nat.y * ownDir.y < 0.3
            && Math.random() < (0.15 + 0.5 * A.decision) * W.reflexK) { k = true; p.intent = a.type === 'pass' ? 'clear' : a.type; }
        let fire = (bl - R < F.KDIST + 1 || (bl - R < F.KDIST + 8 && closing > 0.8)) && (bx * d.x + by * d.y) / bl > tol;
        if (fire && a.oneTouch && W.otWait && br.otFree) {
          // Une touche : frapper au MEILLEUR moment. Le ballon qui arrive de côté entre dans le rayon de frappe avant d'être dans l'axe :
          // on attend que l'axe pied→ballon soit le bon, et on frappe au plus tard juste avant qu'il se dégrade ou que le ballon me touche.
          const c0 = (bx * d.x + by * d.y) / bl, nx = bx + v.ball.vx - p.vx, ny = by + v.ball.vy - p.vy, nl = hyp(nx, ny) || 1, c1 = (nx * d.x + ny * d.y) / nl;
          fire = bl - R < F.KDIST && (c0 > W.otAlign || c1 < c0 || nl - R < 0.5);
        }
        // passe juste après un contrôle posé : attendre kickSettle images que le ballon soit stabilisé, sinon la frappe est corrigée sur
        // la vitesse qu'il avait AVANT le contrôle (ce que le joueur perçoit a une image de retard) et part de travers
        if (fire && a.type === 'pass' && !a.oneTouch && W.kickSettle > 0 && m.tick - (br.rcvT ?? -99) <= W.kickSettle) fire = false;
        if (fire) { k = true; p.intent = a.type; if (a.type === 'pass' || a.type === 'bank') { kickD = hyp(aim.x - bp.x, aim.y - bp.y); br.kimp = kimp; } }
      }
      // Approche imprécise : le joueur peu technique met plus de temps à se caler derrière le ballon
      const je = (1 - A.technique) * 14; tx += je * nz(br.seed + 31, m.tick * 2); ty += je * nz(br.seed + 37, m.tick * 2);
      br.aim = { x: bp.x + d.x * 80, y: bp.y + d.y * 80 };
    } else {
      br.aim = null; br.stuck = 0;
      if (a.type === 'chase') {
        const i = intercept(v.me, v.ball, p.acc, 60); tx = i.x; ty = i.y; arrive = 0;
        let car = null, cd = 40; for (const o of v.opps) { const d = hyp(o.x - v.ball.x, o.y - v.ball.y); if (d < cd) { cd = d; car = o; } }
        if (car) { const ax = norm(v.ball.x - car.x, v.ball.y - car.y); tx += ax.x * 20 * A.anticipation; ty += ax.y * 20 * A.anticipation; }
        const bx = v.ball.x - p.x, by = v.ball.y - p.y, bl = hyp(bx, by) || 1;
        if (a.tackle) {
          // Exercices : défenseur agressif. Il ne pousse pas contre le corps du porteur : il le CONTOURNE pour venir sur le côté
          // du ballon (là où le corps ne protège pas), puis il pique le ballon en travers pour le séparer du porteur.
          const bp2 = E.predictBall(v.ball.x, v.ball.y, v.ball.vx, v.ball.vy, 3);
          let car = null, cd2 = 90; for (const o of v.opps) { const dd = hyp(o.x - v.ball.x, o.y - v.ball.y); if (dd < cd2) { cd2 = dd; car = o; } }   // porteur (il peut garder le ballon à distance)
          if (car && bl < 140) {
            const c2b = norm(bp2.x - car.x, bp2.y - car.y);
            let n = { x: -c2b.y, y: c2b.x }; if ((p.x - bp2.x) * n.x + (p.y - bp2.y) * n.y < 0) n = { x: -n.x, y: -n.y };   // côté le plus proche de moi
            const S = { x: bp2.x + n.x * (p.r + F.BR + 2) + c2b.x * W.tackleAhead, y: bp2.y + n.y * (p.r + F.BR + 2) + c2b.y * W.tackleAhead };
            // derrière le porteur : on fait le tour par l'extérieur (point de passage écarté du porteur)
            const behind = ((p.x - car.x) * c2b.x + (p.y - car.y) * c2b.y) < 0;
            if (behind) { tx = car.x + n.x * (2 * F.PR + 14); ty = car.y + n.y * (2 * F.PR + 14); }
            else if (hyp(S.x - p.x, S.y - p.y) > 10) { tx = S.x; ty = S.y; }
            else { tx = bp2.x - n.x * W.tackleThrough; ty = bp2.y - n.y * W.tackleThrough; }   // à côté du ballon : on le traverse
            arrive = 0;
            if (!behind && bl - p.r - F.BR < F.KDIST + W.tackleReach) { k = true; p.intent = 'clear'; }
          } else if (bl - p.r - F.BR < F.KDIST + W.tackleReach) { k = true; p.intent = 'clear'; }
        } else if (bl - p.r - F.BR < F.KDIST + 1 && bx * v.s / bl > 0.3) { k = true; p.intent = 'clear'; }
      }
      else if (a.type === 'mark') { const o = v.opps.find((x) => x.id === a.mark); const s = o ? markSpot(o, v, A) : homeSpot(p, v); tx = s.x; ty = s.y; }
      else if (a.type === 'zone') { const s = zoneSpot(p, v, A); tx = s.x; ty = s.y; }
      else if (a.type === 'cover') { const s = coverSpot(v, A); tx = s.x; ty = s.y; }
      else if (a.type === 'support') { tx = a.spot.x; ty = a.spot.y; }
      else if (a.type === 'run' || a.type === 'givego') { tx = a.spot.x; ty = a.spot.y; arrive = 0.03; }
      else if (a.type === 'width') { const s2 = a.dmSpot ? a.spot : widthSpot(p, v, A); tx = s2.x; ty = s2.y; arrive = 0.05; }
      else if (a.type === 'receive') {
        // Va au point de rencontre, en freinant pour ne pas repousser le ballon
        let i = intercept(v.me, v.ball, p.acc, 90); arrive = W.recvArrive * (0.57 + 0.43 * A.technique);
        if (a.runDir) {
          // Réception dans la course (appel) : parmi les points atteignables à temps, celui qui fait le plus avancer
          // dans le sens de la course (sans trop s'écarter) — on ne casse pas sa course pour aller au-devant du ballon
          // point où le ballon passe le plus près de l'endroit où je serai en continuant ma course à pleine vitesse
          const vr = p.acc / (1 - F.PDAMP), v0 = Math.max(0, p.vx * a.runDir.x + p.vy * a.runDir.y);
          let best = null, bs = 1e9;
          for (let t = 0; t <= 180; t += 3) {
            const q = clampField(E.predictBall(v.ball.x, v.ball.y, v.ball.vx, v.ball.vy, t), 5);
            const run = Math.min(vr * t, v0 * t + 0.5 * p.acc * t * t);        // distance parcourue en continuant (accélération comprise)
            const rx = p.x + a.runDir.x * run, ry = p.y + a.runDir.y * run;
            const gap = hyp(q.x - rx, q.y - ry), sc = gap + W.strideLat * t * 0.1;
            if (reachTime(v.me, q.x, q.y, p.acc) > t + W.strideSlack) continue;
            if (sc < bs) { bs = sc; best = { t, x: q.x, y: q.y }; }
          }
          // ballon encore loin : on garde sa course (on vise un peu au-delà du point de rencontre, sans freiner)
          if (best && hyp(v.ball.x - p.x, v.ball.y - p.y) > W.strideNear) { i = { t: best.t, x: best.x + a.runDir.x * W.strideAhead, y: best.y + a.runDir.y * W.strideAhead }; arrive = 0; a.stride = true; }
          else { a.stride = false; arrive *= W.strideBrake; }   // au contact : on freine moins qu'une réception à l'arrêt
        }
        tx = i.x; ty = i.y;
        // Contrôle orienté : je reçois en étant déjà placé derrière le ballon par rapport à ma prochaine passe
        if (a.planDir && !a.psDir && !a.poseAuto) { br.rplan = { mate: null, dir: a.planDir, label: a.planLabel || 'cible', t: m.tick }; }     // cible imposée (exercice)
        else if (W.psOn && prescanFresh(m, br)) {
          const ps = br.prescan; br.rplan = { mate: ps.best.kind === 'conduite' || ps.best.kind === 'tir' ? null : ps.best.mate, dir: ps.dir, label: ps.label, t: m.tick };
          a.label = 'Réception → ' + ps.label;
          if ((ps.best.kind === 'conduite' || ps.best.kind === 'tir') && W.psOrient) { a.planDir = ps.dir; a.orient = true; a.psDir = true; }   // contrôle orienté dans la direction prévue
          else if (a.psDir) { a.planDir = null; a.orient = false; a.psDir = false; }
        }
        else if (!br.rplan || m.tick - br.rplan.t > 15) { br.rplan = planNext(p, v, A, i); br.rplan.t = m.tick; a.label = 'Réception → ' + br.rplan.label; }
        // Contrôle posé en match (poseOn) : la suite prévue est une passe → je prends le ballon orienté vers elle et je le garde au pied
        if (W.poseOn > 0.5 && (!a.planDir || a.poseAuto || a.psDir)) {
          if (br.rplan.mate != null) {
            if (!a.poseAuto) a.sideOn = null;
            if (!a.poseAuto || a.planDir.x * br.rplan.dir.x + a.planDir.y * br.rplan.dir.y < 0.9) a.os = null;
            a.planDir = br.rplan.dir; a.orient = true; a.pose = true; a.poseAuto = true; a.psDir = false;
          } else if (a.poseAuto) { a.pose = false; a.poseAuto = false; a.os = null; a.sideOn = null; if (!a.psDir) { a.planDir = null; a.orient = false; } }
        }
        const off = (F.PR + F.BR - W.recvOff) * (0.4 + 0.6 * A.technique);     // < rayon de contact : sinon le ballon ne fait que frôler
        if (!a.stride) { tx = i.x - br.rplan.dir.x * off; ty = i.y - br.rplan.dir.y * off; }
        if (a.orient && a.planDir) {
          // Préparer son contrôle orienté : le premier point de la trajectoire où l'on peut être placé DERRIÈRE le ballon
          // par rapport à la direction voulue (on laisse venir le ballon plutôt que d'aller au-devant du mauvais côté)
          const o2 = (F.PR + F.BR) * W.orientBack;
          let lance = false;
          if (W.rlOn > 0.5) {
            // Réception LANCÉE : au lieu d'arriver en avance au point de rencontre et d'y attendre le ballon à l'arrêt, je me
            // cale sur la droite qui passe par ce point dans le sens où je veux repartir, en retrait, et j'y arrive en courant
            // au moment où le ballon y est. La cible recule de (vitesse voulue × images restantes) : je la suis, donc je cours.
            const vk = p.acc / (1 - F.PDAMP) * W.rlK, at = (t) => clampField(E.predictBall(v.ball.x, v.ball.y, v.ball.vx, v.ball.vy, t), 5);
            // le rendez-vous est choisi une fois, puis tenu (sinon on le repousse sans cesse) ; on ne le refait que si le ballon a dévié
            // seulement s'il y a de la place : aucun adversaire ne peut être au point de rencontre, ni là où ira le ballon après
            // ma touche, avant moi (marge rlSafe). Sinon, réception classique (j'arrive tôt et je protège) pour toute cette réception.
            const safe = (q, t) => { for (const o of v.opps) if (reachTime(o, q.x, q.y, o.q.acc) < t + W.rlSafe || reachTime(o, q.x + a.planDir.x * W.rlAhead, q.y + a.planDir.y * W.rlAhead, o.q.acc) < t + W.rlSafe + W.rlAhead / 2.4) return false; return true; };
            let rl = a.rl;
            if (rl) { const t = rl.T - m.tick, q = t >= -W.rlLate ? at(Math.max(0, t)) : null;
              if (!q) { rl = a.rl = null; a.rlNo = true; }                      // rendez-vous manqué : je ne recule pas pour reprendre de l'élan, je vais au ballon (réception classique)
              else if (t >= 0 && hyp(q.x - rl.x, q.y - rl.y) > 10) rl = a.rl = null; else if (W.rlSafe > 0 && !safe(q, t)) { rl = a.rl = null; a.rlNo = true; } }
            if (!rl && !a.rlNo) for (let t = 0; t <= 150; t += 3) {
              const q = at(t), sx = q.x - a.planDir.x * o2, sy = q.y - a.planDir.y * o2, back = Math.min(W.rlRun, vk * t);
              const gx = sx - a.planDir.x * back - p.x, gy = sy - a.planDir.y * back - p.y, gd = hyp(gx, gy) || 1;
              // marge : fixe (rlLead) + ce qu'il faut pour tourner si le point d'élan n'est pas dans le sens où je cours déjà (rlTurn)
              const turn = W.rlTurn * (1 - Math.max(-1, Math.min(1, (v.me.vx * gx + v.me.vy * gy) / gd / (p.acc * 24))));
              if (reachTime(v.me, sx - a.planDir.x * back, sy - a.planDir.y * back, p.acc) + back / vk > t - W.rlLead - turn) continue;
              if (W.rlSafe > 0 && !safe(q, t)) { a.rlNo = true; break; }
              rl = a.rl = { T: m.tick + t, x: q.x, y: q.y }; break;
            }
            if (rl) {
              const t = rl.T - m.tick, bq = t >= 0 ? rl : at(0);                 // en retard : je vise le ballon là où il est
              let k = Math.max(-40, Math.min(W.rlMax, vk * (t - 1 / W.rlArr)));
              // jamais en arrière : si je suis en avance, j'attends sur la droite au lieu de reculer pour prendre de l'élan
              const mine = (bq.x - a.planDir.x * o2 - p.x) * a.planDir.x + (bq.y - a.planDir.y * o2 - p.y) * a.planDir.y;   // ce qu'il me reste à parcourir jusqu'au point de contact
              if (W.rlNoBack && k > mine) k = Math.max(mine, -40);
              tx = bq.x - a.planDir.x * (o2 + k); ty = bq.y - a.planDir.y * (o2 + k); arrive = W.rlArr; lance = true;
            }
          }
          // Contrôle POSÉ (a.pose : passe appuyée reçue sur place, pour redonner juste après) : je me place à côté de la trajectoire, du côté qui me met
          // derrière le ballon par rapport à ma prochaine passe. Si la passe suivante part vers l'arrière du ballon (retour, côté), je le
          // prends de face dans cette direction ; si elle part dans le sens où il roule, je le laisse venir sur mon flanc au lieu de le bloquer.
          if (a.sideOn == null) a.sideOn = !!a.pose && W.orientSideK > 0 && (v.me.vx * a.planDir.x + v.me.vy * a.planDir.y) < 0.6 * p.acc / (1 - F.PDAMP) && !a.runDir;
          if (!lance && a.sideOn) {
            const bs = hyp(v.ball.vx, v.ball.vy), R0 = (F.PR + F.BR) * W.orientSideK;
            if (bs > 0.5) {
              const w = { x: v.ball.vx / bs, y: v.ball.vy / bs }, c = a.planDir.x * w.x + a.planDir.y * w.y;
              const nd = c > -W.orientSideC ? norm(a.planDir.x - (c + W.orientSideC) * w.x, a.planDir.y - (c + W.orientSideC) * w.y) : a.planDir;   // contact voulu (joueur → ballon)
              let tc = 0, dc = 1e9, found = null;
              for (let t = 0; t <= 120; t += 2) { const q = E.predictBall(v.ball.x, v.ball.y, v.ball.vx, v.ball.vy, t), dd = hyp(q.x - p.x, q.y - p.y); if (dd < dc) { dc = dd; tc = t; } }
              for (let t = 0; t <= tc + 4; t += 2) {
                const q = clampField(E.predictBall(v.ball.x, v.ball.y, v.ball.vx, v.ball.vy, t), 5), sx = q.x - nd.x * R0, sy = q.y - nd.y * R0;
                if (reachTime(v.me, sx, sy, p.acc) <= t - W.orientLead) { found = { x: sx, y: sy }; break; }
              }
              if (found) a.os = found;
              else if (!a.os) { const q = clampField(E.predictBall(v.ball.x, v.ball.y, v.ball.vx, v.ball.vy, tc), 5); a.os = { x: q.x - nd.x * R0, y: q.y - nd.y * R0 }; }
            }
            if (a.os) { tx = a.os.x; ty = a.os.y; arrive = W.recvArrive; }
          }
          else if (!lance) for (let t = 0; t <= 120; t += 3) {
            const q = clampField(E.predictBall(v.ball.x, v.ball.y, v.ball.vx, v.ball.vy, t), 5), sx = q.x - a.planDir.x * o2, sy = q.y - a.planDir.y * o2;
            if (reachTime(v.me, sx, sy, p.acc) <= t - W.orientLead) { tx = sx; ty = sy; arrive = W.recvArrive; break; }
          }
        }
        // Contrôle orienté : au moment du contact, on accompagne le ballon dans la direction choisie (pas d'amorti complet)
        br.orientNow = false;
        if (a.orient && a.planDir) {
          const dbx = v.ball.x - p.x, dby = v.ball.y - p.y, db = hyp(dbx, dby), closing = -((v.ball.vx - p.vx) * dbx + (v.ball.vy - p.vy) * dby) / (db || 1);
          if (db < p.r + F.BR + W.orientDist && closing > -0.2) br.orientNow = true;
        }
      }
      else if (a.type === 'keep') { const s = keeperSpot(v, A, p, W); tx = s.x; ty = s.y; arrive = s.full ? 0 : 0.15; }
      else { const s = homeSpot(p, v); tx = s.x; ty = s.y; }
    }
    br.target = { x: tx, y: ty };
    const out = { ...steer(br, p, tx, ty, arrive) };
    if (Math.random() < (1 - A.technique) * 0.04 * v.stress) {   // petite maladresse de touche
      const g = Math.atan2(out.dy, out.dx) + (Math.random() < 0.5 ? 1 : -1) * Math.PI / 4;
      if (out.dx || out.dy) { out.dx = Math.round(Math.cos(g)); out.dy = Math.round(Math.sin(g)); }
    }
    out.k = k;
    // Frappe dosée : passe = force calculée pour arriver doucement (imprécise si technique faible) ; sinon plein pot
    if (k && kickD > 0) {
      const pv = br.kdir ? Math.max(0, p.vx * br.kdir.x + p.vy * br.kdir.y) : 0;   // l'élan du joueur s'ajoute à la frappe
      const ideal = Math.max(0, (br.kimp || passSpeed(a.kd || kickD, p.kick, a.vEnd ?? W.passVEnd)) - W.kickCarry * pv) / p.kick; br.kimp = 0;   // a.kd : distance « équivalente » imposée (rebond), a.vEnd : vitesse d'arrivée voulue
      out.power = Math.max(0.35, Math.min(1, ideal * (1 + gauss() * (1 - A.technique) * 0.18 * v.stress)));
    } else out.power = 1;
    // Contrôle : sans frapper, le joueur amortit les ballons qui lui arrivent dessus (qualité = technique, baisse sous stress)
    out.ctrl = k ? 0 : (0.2 + 0.8 * A.technique) / v.stress;
    if (!k && br.orientNow && a && a.planDir) { out.orient = a.planDir; out.orientQ = Math.min(1, W.orientQ * (0.3 + 0.7 * A.technique) / v.stress); out.orientS = a.rl && W.rlPush >= 0 ? 0.5 * hyp(p.vx, p.vy) + W.rlPush
      // contrôle posé : le ballon est à peine poussé (orientStill) pour rester à portée de pied ; si elle court déjà dans la direction voulue, on retrouve la poussée normale
      : a.pose && W.orientStill > 0 ? W.orientStill + (W.orientSpeed - W.orientStill) * clamp01(Math.max(0, p.vx * a.planDir.x + p.vy * a.planDir.y) / (0.8 * p.acc / (1 - F.PDAMP))) : W.orientSpeed; }
    return out;
  }

  const possession = () => PF.poss || (typeof require === 'function' ? (require('./possession.js'), PF.poss) : null);
  const gesteConduite = () => PF.gesteConduite || (typeof require === 'function' ? (require('./geste-conduite.js'), PF.gesteConduite) : null);
  const policy = () => PF.policy || (typeof require === 'function' ? (require('./policy.js'), PF.policy) : null);
  /* ---------- Boucle ---------- */
  function init(m) {
    m.ai = { teams: [{ roles: {}, phase: 'neutre' }, { roles: {}, phase: 'neutre' }],
      brains: m.players.map((p) => ({ p, action: null, next: 0, seed: p.id * 13.37 + 1, view: null, cands: [], role: '' })) };
  }
  function think(m) {
    if (!m.ai) init(m);
    if (PF.coach && m.coach) PF.coach.update(m);
    if (m.phase !== 'play') { for (const br of m.ai.brains) br.action = null; return []; }
    // m.aiTeams (exercices) : seules ces équipes sont jouées par le cerveau du match ; les autres sont scriptées par l'exercice
    const only = m.aiTeams, on = (t) => !only || only.includes(t);
    if (m.tick % 6 === 0 || !m.ai.teams[only ? only[0] : 0].roles[m.players.find((q) => on(q.team)).id]) { for (const t of [0, 1]) if (on(t) && m.players.some((q) => q.team === t) && m.players.some((q) => q.team !== t)) { useMap(W_(m, t).vmAlt > 0.5 ? 1 : 0); coordinate(m, t); } }
    const inputs = [];
    // Un ballon frappé (par n'importe qui) déclenche une nouvelle réflexion, après le temps de réaction du joueur
    for (const e of m.events) if (e.type === 'kick') {           // passe partie : on note pour qui
      const kb = m.ai.brains[e.p.id];
      if (e.p.intent === 'pass' && e.p.slot !== 0 && kb.view && kb.action && kb.action.mate != null) {
        const mate = m.players[kb.action.mate], Rp = { x: mate.x * 0.5 + (kb.action.aim ? kb.action.aim.x : mate.x) * 0.5, y: mate.y * 0.5 + (kb.action.aim ? kb.action.aim.y : mate.y) * 0.5 };
        kb.gg = { until: m.tick + 90, spot: giveGoSpot(e.p, kb.view, attrs(e.p), Rp) };
      }
      if (PF.gestes && PF.gestes.KICK[e.p.intent] && kb.action && kb.action.after) {
        kb.plan = { ...kb.action.after, t0: m.tick, label: 'Suit : ' + kb.action.label.toLowerCase() };
        kb.next = m.tick;
      }
      m.ai.pass = (e.p.intent === 'pass' || e.p.intent === 'bank') && kb.action && kb.action.mate != null ? { to: kb.action.mate, team: e.p.team, t: m.tick } : null;
    }
    if (m.ai.pass && (m.tick - m.ai.pass.t > 120 || (m.lastTouch && m.tick - m.lastTouch.lastTouchTick < 2 && m.lastTouch.id !== m.players[m.ai.pass.to].id && m.tick - m.ai.pass.t > 3))) m.ai.pass = null;
    if (m.events.some((e) => e.type === 'kick')) {   // événements du pas précédent
      for (const br of m.ai.brains) br.next = Math.min(br.next, m.tick + 1 + Math.round((1 - br.p.prof.attr.reaction / 100) * 8));
    }
    for (const br of m.ai.brains) {
      if (!on(br.p.team)) continue;
      useMap(W_(m, br.p.team).vmAlt > 0.5 ? 1 : 0);
      const A = attrs(br.p), v = perceive(m, br, A);
      const nearNow = hyp(m.ball.x - br.p.x, m.ball.y - br.p.y) < br.p.r + F.BR + 8;
      if (nearNow && !br.wasNear) br.next = Math.min(br.next, m.tick);   // au contact : on décide avec la géométrie réelle
      br.wasNear = nearNow;
      br.view = v;
      // possOn : quand son équipe a le ballon, la joueuse de champ joue avec ce qu'elle a appris au taureau et au quatre contre deux (js/possession.js)
      const pzW = W_(m, br.p.team), pzA = (pzW.possOn > 0.5 || pzW.finMatch > 0.5) && br.p.slot !== 0 && !br.force && !br.only ? possession().act(m, br, pzW) : null;
      if (br.force) br.action = br.force;                          // action imposée par un outil de mesure (outils/temps-passe-match.js)
      else if (pzA) { br.action = pzA; br.next = m.tick; }
      else if (pzW.netOn > 0.5 && br.p.slot !== 0 && !br.only && (br.pnA = policy().act(m, br, pzW))) { br.action = br.pnA; br.next = m.tick; }   // netOn : le nouveau joueur (js/policy.js), un réseau choisit le geste
      else if (m.tick >= br.next || !br.action) {
        br.action = decide(m, br, A, v);
        br.next = m.tick + 8 + Math.round((1 - A.reaction) * 10);
        if (PF.gestes && PF.gestes.MOVE[br.action.type]) { br.next = m.tick + PF.gestes.moveDuration(br.action); br.p.st.gestes++; }
      }
      inputs[br.p.id] = execute(m, br, A, v);
    }
    return inputs;
  }

  PF.ai = { think, ROLE_LABEL };
  // Lecture du but : où tirer pour que le gardien (tel que JE le perçois) ait le plus de retard sur le ballon.
  // Pour chaque point de la ligne de but : temps du ballon jusqu'à hauteur du gardien contre temps du gardien
  // pour rejoindre la trajectoire ; on évite les points trop près du poteau (risque de tir non cadré).
  function shotAim(v, from, kick, W0 = PF.aiParams) {
    const gx = v.s * F.W, k = v.opps.filter((o) => o.seen).sort((a, b) => hyp(a.x - gx, a.y) - hyp(b.x - gx, b.y))[0];
    let best = null;
    const ymax = F.GY - F.BR - F.POST - 4;                                   // le ballon ne doit pas pouvoir toucher le poteau
    for (let y = -ymax; y <= ymax; y += 4) {
      const T = { x: gx + v.s * 15, y }, u = norm(T.x - from.x, T.y - from.y);
      let margin = 99;
      if (k) {
        const along = (k.x - from.x) * u.x + (k.y - from.y) * u.y, lat = Math.abs(-(k.x - from.x) * u.y + (k.y - from.y) * u.x);
        if (along > 0) {
          const tb = travelTime(along, kick), vk = (k.q ? k.q.acc : 0.1) / (1 - F.PDAMP);
          margin = (Math.max(0, lat - F.PR - F.BR) / vk + W0.gkReact) - tb;   // > 0 : le gardien arrive trop tard
        }
      }
      const edge = F.GY - Math.abs(y);                                         // distance au poteau
      const sc = Math.min(margin, 40) - Math.max(0, W0.postSafe - edge) * W0.postK;
      if (!best || sc > best.sc) best = { sc, margin, aim: T };
    }
    return best;
  }
  const resetField = () => { for (const k in RT_BASE) delete RT_BASE[k]; };   // la taille du terrain a changé : les cartes en cache sont à refaire
  PF.aiUtil = { resetField, arrPass, shotPG, intercept, laneClear, travelTime, reachTime, shotQuality, posValue, shotAim, fieldValue, rawValue, valueMap, net01, routeMap };
  // Briques utilisées par les exercices (mêmes gestes qu'en match)
  PF.aiCore = { perceive, execute, attrs, gauss, planAround, decide, demarqueSpot, W: (m, t) => W_(m, t) };
})();
