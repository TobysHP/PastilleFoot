/* Le joueur du match en possession : ce qu'il a appris au taureau et au quatre contre deux, avec le sens du jeu en plus.
   Interrupteur : possOn (js/ai.js). Quand son équipe a le ballon, le cerveau du match demande ici ce que fait chaque joueuse de champ :
     - la PORTEUSE tire si la chance de marquer est bonne, avance balle au pied si l'espace est libre devant, sinon donne la passe qui a le
       temps de partir et d'arriver (modèle d'interception mesuré), sinon conduit vers l'espace ou protège ;
     - la RECEVEUSE joue en une touche si le défenseur est sur elle, prend un contrôle orienté vers l'avant si l'espace est libre, sinon un
       contrôle posé vers sa prochaine passe ;
     - LES AUTRES s'organisent autour de la porteuse (un soutien de chaque côté, une joueuse devant, une derrière) et affinent leur place
       par la valeur dynamique.
   Quand l'équipe n'a pas le ballon (ou pour la gardienne), cette page ne dit rien : le cerveau du match décide comme avant.
   Les réglages viennent du quatre contre deux (js/drills2.js, KA) ; chacun se règle par pz_<nom> dans les réglages du cerveau. */
(function () {
  const PF = window.PF, F = PF.F;
  const hyp = Math.hypot, norm = (x, y) => { const l = hyp(x, y) || 1; return { x: x / l, y: y / l }; };
  const R = F.PR + F.BR, cl = (a, lo, hi) => Math.max(lo, Math.min(hi, a));
  const K0 = {
    // appris au quatre contre deux (recherche « 4c2-forme-1 ») ; go et goH relevés à la main sur l'échelle (au quatre contre deux : 0.417 et 0.285)
    margin: 70, safe: 17, apart: 150, stay: 0.168, walk: 419, vEnd: 5.39, vOT: 3.49, ctl: 12.8, go: 0.6, goP: 0.285, goH: 0.5, val: 0.486,
    carryT: 88.3, carryD: 79.8, carryP: 0.179, ctlT: 5.3, minD: 116, pressT: 33.8, holdT: 17.8, spotT: 4.57, dK: 0.125, leadT: 20.2, planAway: 0.416,
    aS: 52.7, shR: 85, step: 40,
    // propres au match : le terrain est grand et il y a un but
    dS: 200, dF: 320, dB: 180, aB: 125,   // distances des soutiens de côté, de la joueuse devant, de celle derrière · à trois, angle du soutien en retrait (degrés par rapport au sens du jeu)
    edge: 50,                             // une passe qui arrive à moins de edge px d'une ligne vaut moins (on ne peut pas passer derrière le ballon)
    dirW: 0.7, prog: 0.5, progS: 0.3,     // poids du sens du jeu dans l'organisation · bonus d'une passe qui fait avancer · bonus d'une place plus haute
    runM: 0, runD: 80, runA: 8,           // avance qu'il faut (images) pour partir balle au pied · longueur du pas regardé · coût d'un écart d'angle
    fwdCtl: 1,                            // contrôle orienté vers l'avant quand l'espace est libre
    shootQ: 0.22, shootQP: 0.1,           // chance de marquer à partir de laquelle elle tire · la même quand elle est pressée et sans passe
    own: 60, ownT: 4,                     // « on a le ballon » : il est à moins de own px d'une des nôtres, qui y est avant tout adversaire (ownT : tolérance une fois en possession)
  };
  const KAP = { c0: -1.2731, m: 0.2008, t: 3.2521, v0: 5.9 };
  let KC = K0;
  const settings = (W) => { let o = null; for (const k in K0) { const v = W['pz_' + k]; if (v != null) (o = o || { ...K0 })[k] = v; } return o || K0; };
  const U = () => PF.aiUtil;
  // --- les mêmes calculs qu'au quatre contre deux ---
  const kaPass = (ax, ay, bx, by, D, rec, vk) => {
    const u = U(), dx = bx - ax, dy = by - ay, L = hyp(dx, dy); if (L < 1) return { p: 1, x: bx, y: by, tr: 0, M: 0 }; const ux = dx / L, uy = dy / L, v0 = vk || KAP.v0;
    let sr = L;
    if (rec) for (let s = 40; s <= L; s += 20) { const t = u.travelTime(s, v0); if (t === Infinity) break; if (u.reachTime(rec, ax + ux * s, ay + uy * s, rec.acc) <= t) { sr = s; break; } }
    let mg = 1e9;
    for (const o of D) for (let s = 0; s <= sr - 10; s += 20) { const t = u.travelTime(s, v0); if (t === Infinity) break; const g = u.reachTime(o, ax + ux * s, ay + uy * s, o.acc) - t; if (g < mg) mg = g; }
    const se = Math.min(sr, 589), tr = u.travelTime(se, v0), x = ax + ux * se, y = ay + uy * se;
    let M = 1e9; for (const o of D) M = Math.min(M, u.reachTime(o, x, y, o.acc) - tr);
    return { p: 1 / (1 + Math.exp(-(KAP.c0 + KAP.m * cl(mg, -20, 25) + KAP.t * Math.min(tr, 100) / 100))), x, y, tr, M };
  };
  const kaArr = (ax, ay, bx, by, D, rec, vk) => kaPass(ax, ay, bx, by, D, rec, vk).p;
  const otSpeed = (bv, cosDev, kick) => { const along = -bv * cosDev, perp2 = bv * bv * (1 - cosDev * cosDev); return perp2 >= kick * kick ? 0 : along + Math.sqrt(kick * kick - perp2); };
  const kaReach = (D, x, y) => { let t = 1e9; for (const o of D) t = Math.min(t, U().reachTime(o, x, y, o.acc)); return t; };
  const kaNear = (D, x, y) => { let t = 1e9; for (const o of D) t = Math.min(t, hyp(o.x - x, o.y - y)); return t; };
  const kaValue = (c, src, nexts, D, rec) => {
    const W = PF.aiParams, R0 = rec || { x: c.x, y: c.y, vx: 0, vy: 0, acc: D[0].acc };
    const ps = kaPass(src.x, src.y, c.x, c.y, D, R0), u1 = norm(src.x - ps.x, src.y - ps.y); let best = 0;
    for (const O of nexts) { const u2 = norm(O.x - ps.x, O.y - ps.y), tex = PF.execT(u1.x * u2.x + u1.y * u2.y, 1.5);
      best = Math.max(best, (0.6 + 0.4 * kaArr(ps.x, ps.y, O.x, O.y, D, { x: O.x, y: O.y, vx: 0, vy: 0, acc: D[0].acc })) / (1 + Math.exp(-(ps.M - W.txP * tex - W.txLat - KC.ctlT) / W.txScale))); }
    return ps.p * best;
  };
  const perms = (n) => { const out = [], a = Array.from({ length: n }, (_, i) => i); const rec = (k) => { if (k === n) { out.push(a.slice()); return; } for (let i = k; i < n; i++) { [a[k], a[i]] = [a[i], a[k]]; rec(k + 1); [a[k], a[i]] = [a[i], a[k]]; } }; rec(0); return out; };
  const PERMS = {};

  // Ce que fait chaque joueuse de champ de l'équipe t à cette image ; { } si l'équipe n'a pas le ballon.
  function plan(m, t, S, W) {
    KC = settings(W); S.tick = m.tick; S.acts = {};
    if (m.kickoff || m.phase !== 'play') { S.on = false; return; }
    const u = U(), b = m.ball, s = t === 0 ? 1 : -1, brs = m.ai.brains;
    const A = m.players.filter((q) => q.team === t && q.slot !== 0), D = m.players.filter((q) => q.team !== t);
    if (A.length < 2 || !D.length) { S.on = false; return; }
    const bv = hyp(b.vx, b.vy); let tp = 1e9; for (const o of D) tp = Math.min(tp, u.intercept(o, b, o.acc, 120).t);
    let near = null, nd = 1e9; for (const q of A) { const dd = hyp(q.x - b.x, q.y - b.y); if (dd < nd) { nd = dd; near = q; } }
    const ps = m.ai.pass && m.ai.pass.team === t ? m.ai.pass : null; let rcv = null;
    if (ps) { const rc = m.players[ps.to]; if (rc.slot !== 0 && !(m.lastTouch === rc && rc.lastTouchTick > ps.t)) rcv = rc; }
    const tA = u.intercept(near, b, near.acc, 120).t;
    const has = !!rcv || (nd < KC.own && tA <= tp + (S.on ? KC.ownT : 0));
    if (!has) { if (S.on) for (const q of A) brs[q.id].next = m.tick; S.on = false; S.spots = {}; S.shA = null; return; }
    S.on = true;
    const hx = F.W, hy = F.H, inside = (p, mg = 30) => Math.abs(p.x) < hx - mg && Math.abs(p.y) < hy - mg;
    const where = (e) => ({ x: e.x + e.vx * KC.leadT, y: e.y + e.vy * KC.leadT });
    const holder = rcv || near, off = A.filter((x) => x !== holder);
    // --- ORGANISATION autour de la porteuse, tournée vers le but adverse ---
    const cn = hyp(holder.x, holder.y), nc = cn > 30 ? { x: -holder.x / cn, y: -holder.y / cn } : { x: s, y: 0 };
    const n0 = norm(KC.dirW * s + (1 - KC.dirW) * nc.x, (1 - KC.dirW) * nc.y);
    const rot = (v, a) => ({ x: v.x * Math.cos(a) - v.y * Math.sin(a), y: v.x * Math.sin(a) + v.y * Math.cos(a) }), aS = KC.aS * Math.PI / 180, mgn = KC.margin;
    const cf = (p) => ({ x: cl(p.x, -hx + mgn, hx - mgn), y: cl(p.y, -hy + mgn, hy - mgn) });
    // Rôles selon le nombre de partenaires : 1 = un soutien devant, côté ouvert ; 2 = lui, plus un soutien en retrait de l'autre côté ;
    // 3 = un soutien de chaque côté et un en retrait ; 4 = les mêmes et une joueuse devant, en profondeur.
    const L1 = rot(n0, aS), R1 = rot(n0, -aS), at = (v, d) => cf({ x: holder.x + v.x * d, y: holder.y + v.y * d }), back = { x: -n0.x, y: -n0.y };
    const sg = (holder.y > 0 ? -1 : 1) * s, aB = KC.aB * Math.PI / 180, nO = off.length;   // côté ouvert : vers l'intérieur du terrain
    const TT = nO <= 1 ? [at(rot(n0, sg * aS), KC.dS)] : nO === 2 ? [at(rot(n0, sg * aS), KC.dS), at(rot(n0, -sg * aB), KC.dB)]
      : nO === 3 ? [at(L1, KC.dS), at(R1, KC.dS), at(back, KC.dB)] : [at(L1, KC.dS), at(R1, KC.dS), at(back, KC.dB), at(n0, KC.dF)];
    while (TT.length < nO) TT.push(at(rot(n0, Math.PI * (0.75 + 0.5 * (TT.length - 4))), KC.dS));
    const roleT = {};
    { const n = off.length, PM = PERMS[n] || (PERMS[n] = perms(n)); let bestP = PM[0], bestC = 1e9;
      for (const pm of PM) { let c = 0; for (let k = 0; k < n; k++) c += hyp(off[k].x - TT[pm[k]].x, off[k].y - TT[pm[k]].y); if (S.shA && S.shA.h === holder.id && pm.every((v, k) => S.shA.ids[k] === off[k].id && S.shA.pm[k] === v)) c -= 60; if (c < bestC) { bestC = c; bestP = pm; } }
      S.shA = { h: holder.id, ids: off.map((x) => x.id), pm: bestP }; off.forEach((x, k) => { roleT[x.id] = TT[bestP[k]]; }); }
    const errOf = (q) => (PF.aiCore ? PF.aiCore.gauss() : 0) * (1 - q.prof.attr.technique / 100) * 0.35;
    for (const q of A) {
      const br = brs[q.id], mates = A.filter((x) => x !== q), cur = br.action && br.action.pz ? br.action : null, pz = br.pz || (br.pz = { hold: 0, cs: null });
      let act;
      if (rcv === q) {
        // --- RECEVEUSE ---
        const back = bv > 0.3 ? { x: -b.vx / bv, y: -b.vy / bv } : norm(b.x - q.x, b.y - q.y);
        let best = null, bs = 0, pl = mates[0], pv = -1;
        for (const e of mates) {
          const L = where(e), dir = norm(L.x - q.x, L.y - q.y), dev = Math.acos(cl(back.x * dir.x + back.y * dir.y, -1, 1)) * 180 / Math.PI;
          const far = Math.min(1, kaNear(D, L.x, L.y) / 170), ok = inside(L, KC.edge) ? 1 : 0.3;
          const vo = Math.min(q.kick, otSpeed(bv, back.x * dir.x + back.y * dir.y, q.kick)), need = Math.min(q.kick, 2 + 0.01 * hyp(L.x - q.x, L.y - q.y));
          const s1 = (vo < need ? 0 : kaArr(q.x, q.y, L.x, L.y, D, e, vo)) * (0.45 + 0.55 * far) * ok * (dev < 35 ? 0.97 : dev < 95 ? 0.9 : dev < 135 ? 0.75 : 0);
          if (s1 > bs) { bs = s1; best = { e, L, dev }; }
          const s2 = kaValue(L, q, A.filter((x) => x !== e).map(where), D, e) * ok * (1 + KC.prog * cl((L.x - q.x) * s / 300, -1, 1)); if (s2 > pv) { pv = s2; pl = e; }
        }
        const tBall = bv > 0.3 ? Math.max(0, hyp(b.x - q.x, b.y - q.y) - R) / bv : 0, safe = tp > tBall + KC.safe;
        const M = kaReach(D, q.x, q.y) - tBall, calm = KC.ctl > 0 && M >= KC.ctl;
        if (best && bs >= 0.5 && safe && !calm) act = cur && cur.oneTouch && cur.mate === best.e.id ? cur : { type: 'pass', mate: best.e.id, aim: best.L, oneTouch: true, noInstinct: true, noReflex: true, tw: 28, vEnd: KC.vOT, err: errOf(q), label: (best.dev < 35 ? 'Remise' : 'Déviation') + ' en une touche → ' + best.e.prof.name };
        else if (cur && cur.oneTouch && hyp(b.x - q.x, b.y - q.y) <= 70) act = cur;
        else {
          // de l'espace devant, là où elle va rejoindre le ballon ? Contrôle orienté vers l'avant (elle repart avec), sinon contrôle posé vers sa prochaine passe
          const ip = u.intercept(q, b, q.acc, 120), fx = cl(ip.x + s * KC.runD, -hx + 20, hx - 20), free = kaReach(D, fx, ip.y) - ip.t - KC.runD / 2.3;
          if (KC.fwdCtl > 0 && free >= KC.runM && M >= KC.ctl) act = { type: 'receive', orient: true, planDir: { x: s, y: 0 }, planLabel: 'l’espace devant', noOT: true, label: 'Contrôle orienté vers l’avant' };
          else {
            let pd = norm(where(pl).x - q.x, where(pl).y - q.y);
            if (KC.planAway > 0) { let no = D[0]; for (const o of D) if (hyp(o.x - q.x, o.y - q.y) < hyp(no.x - q.x, no.y - q.y)) no = o; const aw = norm(q.x - no.x, q.y - no.y); pd = norm((1 - KC.planAway) * pd.x + KC.planAway * aw.x, (1 - KC.planAway) * pd.y + KC.planAway * aw.y); }
            act = { type: 'receive', orient: true, pose: true, planDir: pd, planLabel: pl.prof.name, noOT: true, label: 'Contrôle posé → ' + pl.prof.name };
          }
        }
      } else if (q === near && !rcv) {
        // --- PORTEUSE ---
        const bl = hyp(b.x - q.x, b.y - q.y) || 1, ax = { x: (b.x - q.x) / bl, y: (b.y - q.y) / bl }, Wp = PF.aiParams;
        // 1. le tir, si la chance de marquer est bonne
        const v = br.view, sh = v && u.shotPG ? u.shotPG(b, v, q, ax, bv, W) : null;
        let best = null, bs = 0;
        for (const e of mates) {
          const L = where(e), dist = hyp(L.x - b.x, L.y - b.y); if (dist < 80) continue;
          const dir = norm(L.x - b.x, L.y - b.y), tex = PF.execT(ax.x * dir.x + ax.y * dir.y, bv), part = 1 / (1 + Math.exp(-(tp - Wp.txP * tex - Wp.txLat) / Wp.txScale));
          const sOld = KC.val < 1 ? kaArr(b.x, b.y, L.x, L.y, D, e) * (0.45 + 0.55 * Math.min(1, kaNear(D, L.x, L.y) / 170)) : 0, sNew = KC.val > 0 ? kaValue(L, b, A.filter((x) => x !== e).map(where), D, e) : 0;
          const sc = part * ((1 - KC.val) * sOld + KC.val * sNew) * (inside(L, KC.edge) ? 1 : 0.3) * (1 + KC.prog * cl((L.x - b.x) * s / 300, -1, 1));
          if (sc > bs) { bs = sc; best = { e, L, tex }; }
        }
        pz.hold++;
        const go = best && (bs >= KC.go || (tp < KC.pressT && bs >= KC.goP) || (pz.hold > KC.holdT && bs >= KC.goH));
        if (sh && (sh.q >= KC.shootQ || (sh.q >= KC.shootQP && !go && tp < KC.pressT))) act = cur && cur.type === 'shoot' ? cur : { type: 'shoot', aim: sh.aim, err: errOf(q), label: 'Tir' };
        else {
          // 2. de l'espace devant : elle avance balle au pied (sauf si une bonne passe fait gagner plus de terrain)
          let run = null, rv = -1e9;
          for (const an of [0, 0.45, -0.45, 0.9, -0.9]) { const c = { x: b.x + s * Math.cos(an) * KC.runD, y: b.y + Math.sin(an) * KC.runD }; if (!inside(c, 20)) continue; const fr = kaReach(D, c.x, c.y) - KC.runD / 2.3, sc = fr - KC.runA * Math.abs(an) / 0.45; if (fr >= KC.runM && sc > rv) { rv = sc; run = c; } }
          if (run && !(best && bs >= KC.go && (best.L.x - b.x) * s > KC.runD)) { pz.hold = 0; pz.cs = null; act = { type: 'carry', T: run, path: [{ x: b.x, y: b.y }, run], label: 'Avance balle au pied' }; }
          else if (go) act = cur && cur.type === 'pass' && !cur.oneTouch && cur.mate === best.e.id ? cur : { type: 'pass', mate: best.e.id, aim: best.L, noInstinct: true, noReflex: true, tw: 28, vEnd: KC.vEnd, err: errOf(q), label: 'Passe → ' + best.e.prof.name };
          else if (tp < KC.carryT) {
            // 3. pas de solution et le presseur arrive : elle conduit vers l'endroit qui lui donne le plus de temps et la meilleure passe
            if (!pz.cs || m.tick >= pz.cs.until) {
              let bv2 = -1e9, bp = null;
              for (let k = 0; k < 12; k++) { const an = k * Math.PI / 6, c = { x: b.x + Math.cos(an) * KC.carryD, y: b.y + Math.sin(an) * KC.carryD }; if (!inside(c, 35)) continue;
                let pv = 0; for (const e of mates) { const L = where(e); if (hyp(L.x - c.x, L.y - c.y) >= 80) pv = Math.max(pv, kaArr(c.x, c.y, L.x, L.y, D, e)); }
                const val = Math.min(1, (kaReach(D, c.x, c.y) - KC.carryD / 2.4) / 60) + KC.carryP * pv; if (val > bv2) { bv2 = val; bp = c; } }
              pz.cs = bp ? { x: bp.x, y: bp.y, until: m.tick + 15 } : null;
            }
            act = pz.cs ? { type: 'carry', T: pz.cs, path: [{ x: b.x, y: b.y }, { x: pz.cs.x, y: pz.cs.y }], label: 'Conduit vers l’espace' } : { type: 'protect', noReflex: true, C: { x: b.x, y: b.y }, R: 110, label: 'Protège le ballon' };
          }
          else act = { type: 'protect', noReflex: true, C: { x: b.x, y: b.y }, R: 110, label: 'Attend une solution' };
        }
      } else {
        // --- SANS BALLON : la meilleure place près de son rôle ---
        const src = rcv && rcv !== q ? rcv : b, srcP = holder, old = S.spots[q.id], others = mates.filter((x) => x !== srcP).map((x) => S.spots[x.id] || x), sT = Math.max(2, Math.round(KC.spotT)), rt = roleT[q.id];
        if (!old || m.tick % sT === q.id % sT) {
          let bsc = -1e9, bp = old || { x: q.x, y: q.y };
          const nG = Math.max(1, Math.floor(KC.shR / KC.step));
          for (let ix = -nG; ix <= nG; ix++) for (let iy = -nG; iy <= nG; iy++) {
            const gx = rt.x + ix * KC.step, gy = rt.y + iy * KC.step;
            if (hyp(gx - rt.x, gy - rt.y) > KC.shR || !inside({ x: gx, y: gy }, KC.margin - 1) || hyp(gx - src.x, gy - src.y) < KC.minD) continue;
            let sc = kaValue({ x: gx, y: gy }, src, others, D) + (old && hyp(gx - old.x, gy - old.y) < 60 ? KC.stay : 0) - hyp(gx - q.x, gy - q.y) / KC.walk + KC.dK * Math.min(1, kaNear(D, gx, gy) / 170) + KC.progS * (gx - src.x) * s / 400;
            for (const O of others) if (hyp(gx - O.x, gy - O.y) < KC.apart) sc -= 0.6;
            if (sc > bsc) { bsc = sc; bp = { x: gx, y: gy }; }
          }
          if (bsc === -1e9) bp = { x: rt.x, y: rt.y };
          S.spots[q.id] = bp;
        }
        pz.hold = 0; act = { type: 'support', spot: S.spots[q.id], label: 'Se place pour la suite' };
      }
      act.pz = true; S.acts[q.id] = act;
    }
  }
  // Point d'entrée appelé par le cerveau du match : l'action de cette joueuse, ou null (le cerveau décide comme avant).
  function act(m, br, W) {
    const t = br.p.team, P = m.ai.poss || (m.ai.poss = [{ spots: {} }, { spots: {} }]), S = P[t];
    if (S.tick !== m.tick) plan(m, t, S, W);
    return S.acts[br.p.id] || null;
  }
  PF.poss = { act, K: K0, kaPass, kaValue };
})();
