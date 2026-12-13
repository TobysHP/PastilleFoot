// Essai d'outil (pas un geste du jeu) : face à un bord, combien de temps gagne « frapper le ballon contre le mur, puis aller le reprendre » ?
// Pour chaque situation de cond4 face à un bord, on essaie une grille de frappes visées : elle se place pour que l'axe elle → ballon fasse l'angle PHI
// avec la perpendiculaire au mur, frappe à l'intensité K, puis le réseau de conduite reprend la main. On garde, situation par situation, la meilleure
// frappe, et on la compare au réseau seul sur la même situation. C'est une borne basse du potentiel : le réseau n'a jamais appris à reprendre un tel ballon.
//   node essai-mur-vise.js poids.json [passages=64]
const fs = require('fs'); global.window = global; const LAB = require('path').resolve(__dirname, '../..');
for (const f of ['engine', 'profiles', 'coach', 'valeur', 'ai', 'gestes', 'drills', 'drills2', 'drills3', 'decision', 'drills4', 'conduite-reseau']) require(LAB + '/js/' + f + '.js');
PF.engine.setField(2); const P = PF.profiles, DR = PF.drills, C = PF.conduite, N = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), H = Math.hypot, FW = PF.F.W, FH = PF.F.H;
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const prof = () => { const pr = { name: 'T', poste: '', attr: {} }; for (const a of P.ATTRS) pr.attr[a.k] = 50; P.setOverall(pr, 100); return pr; };
const CT = DR.DRILLS.cond4.CT, NG = +process.argv[3] || 64, RAD = Math.PI / 180;
const vers = (ux, uy, fr) => [Math.max(-uy, 0), Math.max(uy, 0), Math.max(-ux, 0), Math.max(ux, 0), fr || 0];
function joue(phi, k, attente) { const rows = [];   // k = 0 : le réseau seul ; attente définie : témoin sans frappe (même placement, puis elle attend « attente » images, puis le réseau)
  for (let g = 16000001; g <= 16000000 + NG; g++) { Math.random = mulberry(g + 17); const d = DR.create('cond4', prof(), g * 7919, {}), m = d.m, p = m.players[0], b = m.ball; let n = 0, garde = 0, etat = 0, tF = 0, tK = null, vK = null, att = 0;
    while (!d.done && garde++ < 8 * (CT.TMAX + 5)) {
      if (d.phase === 'play') { let t = null;
        if (etat === 3) { if (att-- > 0) t = CT.ZERO.slice(); else etat = 2; }
        if ((k > 0 || attente !== undefined) && etat === 0) { tF++;
          const horiz = FW - Math.abs(b.x) < FH - Math.abs(b.y), nx = horiz ? Math.sign(b.x) : 0, ny = horiz ? 0 : Math.sign(b.y), tx = -ny, ty = nx;   // n : vers le mur ; t : le long du mur
          const ux = Math.cos(phi) * nx + Math.sin(phi) * tx, uy = Math.cos(phi) * ny + Math.sin(phi) * ty;                                     // l'axe de frappe voulu
          const aT = Math.atan2(-uy, -ux), aC = Math.atan2(p.y - b.y, p.x - b.x); let da = Math.atan2(Math.sin(aT - aC), Math.cos(aT - aC));
          const L = H(p.x - b.x, p.y - b.y), pret = Math.abs(da) < 0.06 && L - 25 <= 3.8;
          if (pret && attente !== undefined) { etat = 3; att = attente; tK = tF; t = CT.ZERO.slice(); }
          else if (pret) { const ax = (b.x - p.x) / L, ay = (b.y - p.y) / L; t = vers(ax, ay, k); etat = 1; tK = tF; }
          else { da = Math.max(-0.45, Math.min(0.45, da)); const R = Math.abs(da) < 0.06 ? 26 : 28.5, gx = b.x + R * Math.cos(aC + da), gy = b.y + R * Math.sin(aC + da), l = H(gx - p.x, gy - p.y) || 1; t = vers((gx - p.x) / l, (gy - p.y) / l, 0); }
          if (tF > 90) etat = 2; }
        if (!t) { if (etat === 1) { etat = 2; vK = H(b.vx, b.vy); } t = C.touchesAvec(N.theta, N.tailles, m, p, d.B, null); }
        d.impose = t; } else d.impose = CT.ZERO;
      DR.tick(d); if (d.results.length > n) { rows.push({ ...d.results[n++], tK, vK }); etat = 0; tF = 0; tK = null; vK = null; att = 0; } } }
  return rows; }
const base = joue(0, 0), PHIS = [-60, -45, -30, -15, 0, 15, 30, 45, 60], KS = [0.4, 0.6, 0.8, 1], essais = [];
for (const ph of PHIS) for (const k of KS) { const r = joue(ph * RAD, k); r.forEach((x, i) => { if (x.fam !== base[i].fam || x.D !== base[i].D || x.ang !== base[i].ang) throw new Error('situations différentes'); }); essais.push({ ph, k, r }); }
const murs = base.map((r, i) => i).filter((i) => base[i].fam === 'mur' && base[i].ok), moy = (a, f) => a.length ? a.reduce((s, x) => s + f(x), 0) / a.length : NaN;
const meilleur = murs.map((i) => { let best = { t: base[i].t, e: null }; for (const e of essais) { const x = e.r[i]; if (x.ok && x.tK !== null && x.t < best.t) best = { t: x.t, e }; } return best; });
console.log(`${base.filter((r) => r.fam === 'mur').length} situations face à un bord (${murs.length} où le réseau seul arrive) · ${PHIS.length * KS.length} frappes essayées par situation`);
console.log(`réseau seul : ${moy(murs, (i) => base[i].t).toFixed(0)} images · meilleure frappe visée puis réseau : ${moy(meilleur, (x) => x.t).toFixed(0)} images · le mur gagne dans ${meilleur.filter((x) => x.e).length} situations sur ${murs.length}`);
const gagn = murs.map((i, j) => ({ i, j })).filter(({ j }) => meilleur[j].e); console.log(`   quand le mur gagne : ${moy(gagn, ({ i }) => base[i].t).toFixed(0)} → ${moy(gagn, ({ j }) => meilleur[j].t).toFixed(0)} images`);
for (const D of [150, 250, 400]) { const s = murs.map((i, j) => ({ i, j })).filter(({ i }) => base[i].D === D); console.log(`   B à ${D} px : ${s.length} situations · ${moy(s, ({ i }) => base[i].t).toFixed(0)} → ${moy(s, ({ j }) => meilleur[j].t).toFixed(0)} images · course sans ballon ${(D / 2.75).toFixed(0)} · le mur gagne ${s.filter(({ j }) => meilleur[j].e).length} fois`); }
for (const [lab, f] of [['à l\'arrêt', (r) => !r.v0], ['lancée', (r) => r.v0]]) { const s = murs.map((i, j) => ({ i, j })).filter(({ i }) => f(base[i])); console.log(`   ${lab} : ${s.length} situations · ${moy(s, ({ i }) => base[i].t).toFixed(0)} → ${moy(s, ({ j }) => meilleur[j].t).toFixed(0)} images`); }
// une seule frappe pour toutes les situations : laquelle fait le mieux, sans choisir situation par situation ?
const fixes = essais.map((e) => ({ e, ok: murs.filter((i) => e.r[i].ok).length, frappe: murs.filter((i) => e.r[i].tK !== null).length, t: moy(murs.filter((i) => e.r[i].ok), (i) => e.r[i].t) })).sort((a, b) => a.t - b.t);
console.log('meilleures frappes uniques (la même pour toutes les situations) :'); for (const f of fixes.slice(0, 4)) console.log(`   axe ${f.e.ph}°, frappe ${100 * f.e.k} % : ${f.ok} arrivées sur ${murs.length}, ${f.t.toFixed(0)} images (frappe réussie ${f.frappe} fois)`);
const cpt = {}; for (const x of meilleur) if (x.e) { const c = `${Math.abs(x.e.ph)}° · ${100 * x.e.k} %`; cpt[c] = (cpt[c] || 0) + 1; } console.log('frappes gagnantes les plus fréquentes (angle de l\'axe · intensité) :', Object.entries(cpt).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([c, n]) => `${c} : ${n}`).join(' ; '));

// Témoin : autant d'essais par situation, même placement, mais sans frappe (elle attend 0, 6, 12 ou 18 images puis le réseau reprend).
// Il dit quelle part du gain vient seulement du fait de choisir le meilleur de 36 essais.
const temoins = []; for (const ph of PHIS) for (const w of [0, 6, 12, 18]) temoins.push(joue(ph * RAD, 0, w));
const mT = murs.map((i) => { let b = base[i].t; for (const r of temoins) if (r[i].ok && r[i].t < b) b = r[i].t; return b; });
console.log(`témoin sans frappe (meilleur de ${temoins.length} placements) : ${moy(mT, (x) => x).toFixed(0)} images · la frappe contre le mur fait mieux que le témoin dans ${meilleur.filter((x, j) => x.t < mT[j]).length} situations sur ${murs.length}, moins bien dans ${meilleur.filter((x, j) => x.t > mT[j]).length}`);
for (const D of [150, 250, 400]) { const s = murs.map((i, j) => ({ i, j })).filter(({ i }) => base[i].D === D); console.log(`   B à ${D} px : réseau seul ${moy(s, ({ i }) => base[i].t).toFixed(0)} · témoin ${moy(s, ({ j }) => mT[j]).toFixed(0)} · frappe contre le mur ${moy(s, ({ j }) => meilleur[j].t).toFixed(0)}`); }
