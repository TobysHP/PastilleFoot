// Pastille Foot · TAS : le meilleur temps trouvé par recherche, situation par situation (demande de Pierre, 15 décembre, 7 h 43).
//   node outils/conduite/tas.js exercice poids.json sortie.json [graines=3] [essais=1500] [graine0=70000000]
// Pour chaque situation de l'exercice : on part du jeu du réseau, enregistré image par image, puis on essaie des modifications (changer la direction ou la frappe
// sur quelques images, supprimer des images, laisser le réseau finir ou rejouer la suite à l'identique) et on garde chaque essai qui arrive plus vite.
// Ce n'est pas une preuve d'optimalité : c'est le meilleur temps TROUVÉ, donc une borne haute de la limite. La borne basse est le repère sans contrainte
// (course tout droit sans ballon pour la conduite, vol du ballon seul pour la passe).
const fs = require('fs'), I = require('./imite.js'); require('../../js/passe-reseau.js');
const { joue, lit, vers, C, H } = I, exo = process.argv[2], N = lit(process.argv[3]), out = process.argv[4], NG = +process.argv[5] || 3, NE = +process.argv[6] || 1500, S0 = +process.argv[7] || 70000000, PASSE = exo.startsWith('passe');
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const net = (c) => { const L = c.d.L.sits[c.i] || {}, def = L.def ? c.d.adv : null; return PASSE ? PF.passe.touchesAvec(N.theta, N.tailles, c.m, c.p, c.d.part, def) : C.touchesAvec(N.theta, N.tailles, c.m, c.p, c.d.B, def); };
const res = [];
for (let g = S0 + 1; g <= S0 + NG; g++) { const R = mulberry(g * 7 + 3), best = {}, ref = {};
  // le jeu du réseau, enregistré
  { const rec = {}; const rows = joue(exo, [g], net, (c, t) => { (rec[c.i] || (rec[c.i] = [])).push(Array.from(t)); if (c.img === 0) { const L = c.d.L.sits[c.i]; ref[c.i] = PASSE ? L.vol : L.ref / 2.75; } });
    for (const r of rows) { const i = +r.cle.split(':')[1]; best[i] = { t: r.ok ? r.t : 9999, seq: rec[i], t0: r.ok ? r.t : null }; } }
  for (let e = 0; e < NE; e++) { const M = {}, rec = {};
    for (const i of Object.keys(best)) { const b = best[i], T = Math.min(b.seq.length, b.t < 9999 ? b.t : b.seq.length), a = Math.floor(R() * T), Lw = 2 + Math.floor(R() * (R() < 0.5 ? 8 : 40)), type = R();
      let seq = b.seq.slice(0, a), fin = a;
      if (type < 0.45) { const ph = R() * 2 * Math.PI, k = R() < 0.25 ? 0.3 + R() * 0.7 : 1, w = vers(Math.cos(ph) * k, Math.sin(ph) * k, 0); for (let j = 0; j < Lw; j++) seq.push(w); fin = a + Lw; }        // une direction tenue
      else if (type < 0.6) { const src = b.seq[a] || [0, 0, 0, 0, 0], k = R() < 0.5 ? 1 : 0.2 + R() * 0.8, n = 1 + Math.floor(R() * 3); for (let j = 0; j < n; j++) seq.push([src[0], src[1], src[2], src[3], k]); seq.push([src[0], src[1], src[2], src[3], 0]); fin = a + n + 1; }   // une frappe
      else if (type < 0.7) { for (let j = 0; j < Lw && a + j < b.seq.length; j++) { const s = b.seq[a + j]; seq.push([s[0], s[1], s[2], s[3], 0]); } fin = a + Lw; }   // frappe retirée
      else if (type < 0.85) { fin = a; M[i] = { seq, saut: Lw }; }                                                                                              // images supprimées
      else { const src = b.seq[a] || [0, 0, 0, 0, 0]; for (let j = 0; j < Lw; j++) seq.push(src); fin = a + Lw; }                                                // une image tenue
      if (!M[i]) M[i] = { seq, saut: 0 }; M[i].fin = fin; M[i].a = a; M[i].reseau = R() < 0.6; M[i].base = b.seq; M[i].dec = (M[i].saut ? a + M[i].saut : fin) - seq.length; }
    const rows = joue(exo, [g], (c) => { const m = M[c.i]; if (c.img < m.seq.length) return m.seq[c.img]; if (m.reseau) return net(c); const s = m.base[c.img + m.dec]; return s || net(c); }, (c, t) => { (rec[c.i] || (rec[c.i] = [])).push(Array.from(t)); });
    for (const r of rows) { const i = +r.cle.split(':')[1]; if (r.ok && r.t < best[i].t) { best[i].t = r.t; best[i].seq = rec[i]; } } }
  for (const i of Object.keys(best)) res.push({ cle: g + ':' + i, reseau: best[i].t0, tas: best[i].t < 9999 ? best[i].t : null, plancher: ref[i], seq: process.env.SEQ && best[i].t < 9999 ? best[i].seq.slice(0, best[i].t + 2).map((t) => t.map((x) => +x.toFixed(3))) : undefined });   // SEQ=1 : garde aussi les touches image par image, pour les rejouer dans le labo
  fs.writeFileSync(out, JSON.stringify({ exo, source: process.argv[3], essais: NE, res }));
}
const ok = res.filter((r) => r.reseau && r.tas), m = (a, f) => (a.reduce((s, x) => s + f(x), 0) / (a.length || 1));
console.log(`${exo} · ${res.length} situations · réseau ${m(ok, (r) => r.reseau).toFixed(0)} images · meilleur trouvé ${m(ok, (r) => r.tas).toFixed(0)} · plancher sans contrainte ${m(ok, (r) => r.plancher).toFixed(0)} · le réseau met ${(m(ok, (r) => r.reseau) / m(ok, (r) => r.tas)).toFixed(2)} fois le meilleur trouvé · situations que le réseau manquait et que la recherche réussit : ${res.filter((r) => !r.reseau && r.tas).length} sur ${res.filter((r) => !r.reseau).length}`);
