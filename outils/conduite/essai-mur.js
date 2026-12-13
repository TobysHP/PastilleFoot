// Essai d'outil (pas un geste du jeu) : face à un bord, que vaut « frapper le ballon contre le mur puis laisser le réseau reprendre » ?
// Sur les mêmes trajets : le réseau seul, puis un pilote naïf (aller au contact, une frappe d'intensité k dans l'axe, puis le réseau).
const fs = require('fs'); global.window = global; const LAB = require('path').resolve(__dirname, '../..');
for (const f of ['engine', 'profiles', 'coach', 'valeur', 'ai', 'gestes', 'drills', 'drills2', 'drills3', 'decision', 'drills4', 'conduite-reseau']) require(LAB + '/js/' + f + '.js');
PF.engine.setField(2); const P = PF.profiles, DR = PF.drills, C = PF.conduite, N = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), H = Math.hypot;
const FW = PF.F.W, FH = PF.F.H; if (process.env.SANS_PERDU) DR.DRILLS.cond4.CT.LOST = 1e9;
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const prof = () => { const pr = { name: 'T', poste: '', attr: {} }; for (const a of P.ATTRS) pr.attr[a.k] = 50; P.setOverall(pr, 100); return pr; };
const CT = DR.DRILLS.cond4.CT, NG = +process.argv[3] || 150;
function joue(k) { const rows = [];   // k = 0 : le réseau seul
  for (let g = 15000001; g <= 15000000 + NG; g++) { Math.random = mulberry(g + 17); const d = DR.create('cond4', prof(), g * 7919, {}), m = d.m, p = m.players[0], b = m.ball; let n = 0, garde = 0, etat = 0, inc = null, vApres = null, tF = 0;
    while (!d.done && garde++ < 8 * (CT.TMAX + 5)) {
      if (d.phase === 'play') { let t;
        if (k > 0 && etat < 2) { const dx = b.x - p.x, dy = b.y - p.y, L = H(dx, dy) || 1, ux = dx / L, uy = dy / L, fr = etat === 0 && L - 25 <= 3.5 ? k : 0;
          t = [Math.max(-uy, 0), Math.max(uy, 0), Math.max(-ux, 0), Math.max(ux, 0), fr];
          if (fr) { etat = 1; const nx = Math.abs(b.x) > FW - 45 && FW - Math.abs(b.x) < FH - Math.abs(b.y) ? Math.sign(b.x) : 0, ny = nx ? 0 : Math.sign(b.y); inc = Math.acos(Math.min(1, Math.abs(ux * nx + uy * ny))) * 180 / Math.PI; }
          else if (etat === 1) { etat = 2; vApres = H(b.vx, b.vy); t = C.touchesAvec(N.theta, N.tailles, m, p, d.B, null); }
          if (++tF > 60) etat = 2; }
        else t = C.touchesAvec(N.theta, N.tailles, m, p, d.B, null);
        d.impose = t; } else { d.impose = CT.ZERO; }
      DR.tick(d); if (d.results.length > n) { rows.push({ ...d.results[n++], inc, vApres }); etat = 0; inc = null; vApres = null; tF = 0; } } }
  return rows; }
const res = {}; for (const k of [0, 0.5, 0.75, 1]) res[k] = joue(k);
const base = res[0], moy = (a, f) => a.length ? a.reduce((s, x) => s + f(x), 0) / a.length : NaN;
console.log('terrain', FW, FH, '·', base.length, 'trajets');
for (const fam of ['mur', 'coin']) { console.log(fam === 'mur' ? '— face à un bord' : '— dans un coin');
  for (const k of [0, 0.5, 0.75, 1]) { const c = res[k].filter((r) => r.fam === fam), o = c.filter((r) => r.ok); console.log(`   ${k ? 'frappe à ' + 100 * k + ' % puis réseau' : 'réseau seul              '} : ${o.length} arrivées sur ${c.length} · ${c.filter((r) => r.lost).length} perdus · ${moy(o, (r) => r.t).toFixed(0)} images` + (k ? ` · ballon à ${moy(c.filter((r) => r.vApres), (r) => r.vApres).toFixed(1)} px/image après la frappe` : '')); }
  // trajet par trajet : la frappe à 100 % gagne-t-elle, selon l'angle d'attaque du mur ?
  for (const k of [0.5, 1]) for (const [a, z] of [[0, 10], [10, 20], [20, 90]]) { const idx = res[k].map((r, i) => i).filter((i) => res[k][i].fam === fam && res[k][i].inc !== null && res[k][i].inc >= a && res[k][i].inc < z), both = idx.filter((i) => res[k][i].ok && base[i].ok);
    if (idx.length) console.log(`      frappe ${100 * k} %, axe à ${a}–${z}° de la perpendiculaire : ${idx.length} trajets · arrivées ${idx.filter((i) => res[k][i].ok).length} (réseau seul ${idx.filter((i) => base[i].ok).length}) · ${moy(both, (i) => res[k][i].t).toFixed(0)} images contre ${moy(both, (i) => base[i].t).toFixed(0)} · plus rapide dans ${both.filter((i) => res[k][i].t < base[i].t).length} cas sur ${both.length}`); } }
