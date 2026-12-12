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
    wProg: 0.5, wFree: 0.25, wShot: 0.8, wTex: 0.35, passMax: 1.4,   // valeur d'une passe : terrain gagné · temps libre de la receveuse · chance de marquer de là où elle recevra · coût du temps qu'il faut pour se placer et la frapper (par seconde) · elle renonce si se placer prend passMax fois plus que prévu
    runM: 12, runD: 80, runA: 6,            // avance qu'il faut (images) pour avancer balle au pied · longueur du pas regardé · coût d'un écart d'angle
    run2D: 200, run2M: 0, pMin: 0.6, runS: 10, cV: 1.8, sideK: 0.15,   // cV : vitesse d'une conduite (px par image ; une joueuse sans ballon court à 2,75) · sideK : avantage au côté déjà choisi        // « elle est partie » : encore en avance sur tout défenseur run2D px plus loin · une passe sous pression doit arriver avec au moins cette chance
    goP: 0.3, engT: 75,                     // pressée, elle donne si la passe vaut au moins ça · un défenseur « vient sur elle » quand il peut être sur le ballon en moins de engT images
    own: 60, ownT: 4,                       // « on a le ballon » : il est à moins de own px d'une des nôtres, qui y est avant tout adversaire (ownT : tolérance une fois en possession)
    stride: 1.2,                            // vitesse vers l'avant à partir de laquelle la receveuse prend le ballon dans sa course
  };
  const KAP = { c0: -1.2731, m: 0.2008, t: 3.2521, v0: 5.9 };
  let KC = K0;
  const settings = (W) => { let o = null; for (const k in K0) { const v = W['pz_' + k]; if (v != null) (o = o || { ...K0 })[k] = v; } return o || K0; };
  const U = () => PF.aiUtil;
  // --- les mêmes calculs qu'au quatre contre deux ---
  // kaPass : la passe de A vers B. p = chance d'arriver ; (x, y) = où la receveuse rejoint le ballon ; tr = quand ; M = son avance là-bas sur le défenseur le plus proche (images)
  const kaPass = (ax, ay, bx, by, D, rec, vk) => {
    const u = U(), dx = bx - ax, dy = by - ay, L = hyp(dx, dy); if (L < 1) return { p: 1, x: bx, y: by, tr: 0, M: 0 }; const ux = dx / L, uy = dy / L, v0 = vk || KAP.v0;
    let sr = L;
    if (rec) for (let s = 40; s <= L; s += 20) { const t = u.travelTime(s, v0); if (t === Infinity) break; if (u.reachTime(rec, ax + ux * s, ay + uy * s, rec.acc) <= t) { sr = s; break; } }
    let mg = 1e9;
    for (const o of D) for (let s = 0; s <= sr - 10; s += 20) { const t = u.travelTime(s, v0); if (t === Infinity) break; const g = u.reachTime(o, ax + ux * s, ay + uy * s, o.acc) - t; if (g < mg) mg = g; }
    const se = Math.min(sr, 589), tr = u.travelTime(se, v0), x = ax + ux * se, y = ay + uy * se;
    let M = 1e9; for (const o of D) M = Math.min(M, u.reachTime(o, x, y, o.acc) - tr);
    return { p: sig(KAP.c0 + KAP.m * cl(mg, -20, 25) + KAP.t * Math.min(tr, 100) / 100), x, y, tr, M };
  };
  const kaArr = (ax, ay, bx, by, D, rec, vk) => kaPass(ax, ay, bx, by, D, rec, vk).p;
  const otSpeed = (bv, cosDev, kick) => { const along = -bv * cosDev, perp2 = bv * bv * (1 - cosDev * cosDev); return perp2 >= kick * kick ? 0 : along + Math.sqrt(kick * kick - perp2); };
  const kaReach = (D, x, y) => { let t = 1e9; for (const o of D) t = Math.min(t, U().reachTime(o, x, y, o.acc)); return t; };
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
  const perms = (n) => { const out = [], a = Array.from({ length: n }, (_, i) => i); const rec = (k) => { if (k === n) { out.push(a.slice()); return; } for (let i = k; i < n; i++) { [a[k], a[i]] = [a[i], a[k]]; rec(k + 1); [a[k], a[i]] = [a[i], a[k]]; } }; rec(0); return out; };
  const PERMS = {};

  // Ce que fait chaque joueuse de champ de l'équipe t à cette image ; rien si l'équipe n'a pas le ballon.
  function plan(m, t, S, W) {
    KC = settings(W); S.tick = m.tick; S.acts = {};
    if (m.kickoff || m.phase !== 'play') { S.on = false; return; }
    const u = U(), b = m.ball, s = t === 0 ? 1 : -1, brs = m.ai.brains, Wp = PF.aiParams;
    const A = m.players.filter((q) => q.team === t && q.slot !== 0), D = m.players.filter((q) => q.team !== t);
    if (A.length < 2 || !D.length) { S.on = false; return; }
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
    { const sc = (sd) => { const T = at(sd * s * KC.aA, KC.dA); return kaArr(holder.x, holder.y, T.x, T.y, D, { x: T.x, y: T.y, vx: 0, vy: 0, acc: holder.acc }) + 0.25 * Math.min(1, hyp(T.x - holder.x, T.y - holder.y) / KC.dA) + (S.side === sd && S.sideH === holder.id ? KC.sideK : 0); };
      if (S.sideH !== holder.id || m.tick % 6 === 0) { S.side = sc(1) >= sc(-1) ? 1 : -1; S.sideH = holder.id; } }
    const sg = S.side * s;
    const ROLES = [at(sg * KC.aA, KC.dA), at(-sg * KC.aP, KC.dP), at(sg * KC.aS, KC.dS), at(-sg * KC.aL, KC.dL)];
    const nO = off.length, TT = ROLES.slice(0, nO); while (TT.length < nO) TT.push(at(180, KC.dS + 60 * (TT.length - 3)));
    const roleT = {};
    { const PM = PERMS[nO] || (PERMS[nO] = perms(nO)); let bestP = PM[0], bestC = 1e9;
      for (const pm of PM) { let c = 0; for (let k = 0; k < nO; k++) c += hyp(off[k].x - TT[pm[k]].x, off[k].y - TT[pm[k]].y); if (S.shA && S.shA.h === holder.id && pm.every((v, k) => S.shA.ids[k] === off[k].id && S.shA.pm[k] === v)) c -= 60; if (c < bestC) { bestC = c; bestP = pm; } }
      S.shA = { h: holder.id, ids: off.map((x) => x.id), pm: bestP }; off.forEach((x, k) => { roleT[x.id] = TT[bestP[k]]; }); }
    const errOf = (q) => (PF.aiCore ? PF.aiCore.gauss() : 0) * (1 - q.prof.attr.technique / 100) * 0.35;
    const shotAt = (pt, q, v, tex, tpx) => (v && u.shotPG && hyp(goal.x - pt.x, goal.y - pt.y) < 420 ? u.shotPG(pt, v, q, null, 0, W, tex, tpx).q : 0);
    for (const q of A) {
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
        if (best && bs >= 0.5 && safe && !calm) act = cur && cur.oneTouch && cur.mate === best.e.id ? cur : { type: 'pass', mate: best.e.id, aim: best.L, oneTouch: true, noInstinct: true, noReflex: true, tw: 28, vEnd: KC.vOT, err: errOf(q), label: (best.dev < 35 ? 'Remise' : 'Déviation') + ' en une touche → ' + best.e.prof.name };
        else if (cur && cur.oneTouch && hyp(b.x - q.x, b.y - q.y) <= 70) act = cur;
        else {
          let fd = null, fv = -1e9;
          for (const an of [0, 0.45, -0.45, 0.9, -0.9]) { const d0 = rot(f0, an), c = { x: ip.x + d0.x * KC.runD, y: ip.y + d0.y * KC.runD }; if (!inside(c, 20)) continue; const fr = kaReach(D, c.x, c.y) - ip.t - KC.runD / KC.cV, sc = fr - KC.runA * Math.abs(an) / 0.45; if (fr >= KC.runM && sc > fv) { fv = sc; fd = d0; } }
          const vf = q.vx * f0.x + q.vy * f0.y, dI = hyp(ip.x - q.x, ip.y - q.y);
          if (dI > 45 && ip.t > 18) {
            // le ballon passe loin d'elle (passe dans l'espace) : elle court à sa rencontre et le prend dans sa course
            const rd = norm(ip.x - q.x, ip.y - q.y); act = cur && cur.type === 'receive' && cur.runDir && cur.go ? Object.assign(cur, { planDir: fd || f0 }) : { type: 'receive', runDir: rd, go: true, planDir: fd || f0, planLabel: 'l’espace devant', noOT: true, label: 'Va chercher la passe dans sa course' };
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
        const sh = v && u.shotPG ? u.shotPG(b, v, q, ax, bv, W) : null;
        // les passes : à chaque partenaire, au pied (là où elle sera) ou plus loin dans sa course ; chacune jugée là où elle REJOINDRA le ballon
        let best = null, bs = 0;
        for (const e of mates) {
          const ef = fwdAt(e), run = Math.max(0, e.vx * ef.x + e.vy * ef.y), L0 = where(e), cands = [L0];
          for (const ld of [KC.lead2, KC.lead3]) if (ld > 0) cands.push({ x: L0.x + ef.x * ld, y: L0.y + ef.y * ld });
          for (let k = 0; k < cands.length; k++) {
            const L = cands[k], dist = hyp(L.x - b.x, L.y - b.y); if (dist < 80 || !inside(L, 20) || (k > 0 && run < 0.8)) continue;
            // dans l'espace : passe dosée pour que le ballon arrive doucement au point visé, où la partenaire doit être AVANT lui (le ballon vient à elle, elle ne court pas derrière)
            const v0 = k > 0 ? Math.min(q.kick, KC.vSp + 0.01 * dist) : 0; if (k > 0 && u.reachTime(e, L.x, L.y, e.acc) > u.travelTime(dist, v0) - KC.spLead) continue;
            const pp = kaPass(b.x, b.y, L.x, L.y, D, e, v0 || undefined), gain = (pp.x - b.x) * s, dir = norm(L.x - b.x, L.y - b.y), tex = PF.execT(ax.x * dir.x + ax.y * dir.y, bv), part = sig((tp - Wp.txP * tex - Wp.txLat) / Wp.txScale);
            const val = pp.p * (0.35 + KC.wProg * cl(gain / 300, -0.6, 1) + KC.wFree * sig((pp.M - KC.ctlT) / Wp.txScale) + KC.wShot * shotAt(pp, e, v, 12, Math.max(0, pp.M)) - KC.wTex * tex / 60) * (inside(pp, KC.edge) ? 1 : 0.5);
            const sc = part * val;
            if (sc > bs) { bs = sc; best = { e, L, pp, gain, val, part, k, tex }; }
          }
        }
        pz.hold++;
        // une passe qu'elle n'arrive pas à frapper (elle tourne autour du ballon bien plus longtemps que prévu) : elle y renonce un moment
        if (cur && cur.type === 'pass' && !cur.oneTouch) { pz.pT = (pz.pT || 0) + 1; if (pz.pT > KC.passMax * (cur.tex0 || 30) + 12) { pz.noPass = m.tick + 45; pz.pT = 0; } } else pz.pT = 0;
        if (pz.noPass && m.tick < pz.noPass) { best = null; bs = 0; }
        if (PF.poss.trace) PF.poss.trace({ t: m.tick, q, best, bs, sh, tp, D });
        // 1. le tir
        if (sh && (sh.q >= KC.shootQ || (sh.q >= KC.shootQP && (tp < KC.pressT || dG < KC.shootD)))
          && !(best && best.pp.p * shotAt(best.pp, best.e, v, 12, Math.max(0, best.pp.M)) * best.part > sh.q + 0.1)) act = cur && cur.type === 'shoot' ? cur : { type: 'shoot', aim: sh.aim, err: errOf(q), label: 'Tir' };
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
          else if (tp < KC.carryT) {
            // 5. pas de solution : elle conduit vers l'endroit qui lui donne le plus de temps et la meilleure passe
            if (!pz.cs || m.tick >= pz.cs.until) {
              let bv2 = -1e9, bp = null;
              for (let k = 0; k < 12; k++) { const an = k * Math.PI / 6, c = { x: b.x + Math.cos(an) * KC.carryD, y: b.y + Math.sin(an) * KC.carryD }; if (!inside(c, 35)) continue;
                let pv = 0; for (const e of mates) { const L = where(e); if (hyp(L.x - c.x, L.y - c.y) >= 80) pv = Math.max(pv, kaArr(c.x, c.y, L.x, L.y, D, e)); }
                const val = Math.min(1, (kaReach(D, c.x, c.y) - KC.carryD / 2.4) / 60) + KC.carryP * pv + 0.1 * Math.cos(an) * s; if (val > bv2) { bv2 = val; bp = c; } }
              pz.cs = bp ? { x: bp.x, y: bp.y, until: m.tick + 15 } : null;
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
