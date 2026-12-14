// Pastille Foot · la passe par le mur au palier 6 de la passe (face au mur, partenaire dans le dos).
//   node outils/conduite/passe-mur.js choix poids-passe.json sortie.json [passages=60] [graine0=60000000]
// Pour chaque situation de « passe6 » : le temps du réseau seul, puis, pour chaque frappe essayée (axe à PHI degrés de la perpendiculaire au mur, du côté de la
// partenaire ; force K), le pilote de imite.js se place et frappe, puis le réseau de passe reprend. On garde la meilleure frappe si elle gagne au moins 5 images.
const fs = require('fs'), I = require('./imite.js'); require('../../js/passe-reseau.js');
const { joue, pilote, lit, H, F, RAD } = I, PHIS = [0, 10, 20, 30, 40, 50, 60, 70], KS = [0.6, 0.8, 1];
const N0 = lit(process.argv[3]), NG = +process.argv[5] || 60, S0 = +process.argv[6] || 60000000, graines = []; for (let g = S0 + 1; g <= S0 + NG; g++) graines.push(g);
const net = (c) => PF.passe.touchesAvec(N0.theta, N0.tailles, c.m, c.p, c.d.part, null);
const cote = {}, dist = {}, base = joue('passe6', graines, net, (c) => { if (c.img === 0) { const b = c.b, q = c.d.part, horiz = F.W - Math.abs(b.x) < F.H - Math.abs(b.y), nx = horiz ? Math.sign(b.x) : 0, ny = horiz ? 0 : Math.sign(b.y);
  cote[c.g + ':' + c.i] = ((q.x - b.x) * -ny + (q.y - b.y) * nx) < 0 ? -1 : 1; dist[c.g + ':' + c.i] = Math.round(H(q.x - b.x, q.y - b.y)); } });
const seul = {}, best = {}; for (const r of base) { seul[r.cle] = r.ok ? r.t : 600; best[r.cle] = { t: seul[r.cle], e: null }; }
for (const phi of PHIS) for (const k of KS) { const S = {};
  const rows = joue('passe6', graines, (c) => (!c.frappe && c.img < 90 ? pilote(c.p, c.b, cote[c.g + ':' + c.i] * phi * RAD, k) : net(c)), (c) => { const s = S[c.g + ':' + c.i] || (S[c.g + ':' + c.i] = { mur: false, re: false, tm: -1 });
    if (c.frappe && !s.mur && (Math.abs(c.b.y) >= F.H - 10.01 || Math.abs(c.b.x) >= F.W - 10.01)) { s.mur = true; s.tm = c.img; } if (s.mur && c.img > s.tm + 2 && H(c.b.x - c.p.x, c.b.y - c.p.y) <= 25.7) s.re = true; });
  for (const r of rows) if (r.ok && r.t < best[r.cle].t) best[r.cle] = { t: r.t, e: { phi: cote[r.cle] * phi, k, direct: !(S[r.cle] || {}).re } }; }
const cles = Object.keys(seul), m = (a, f) => (a.reduce((s, x) => s + f(x), 0) / (a.length || 1)).toFixed(0), choix = {};
for (const c of cles) if (best[c].e && seul[c] - best[c].t >= 5) choix[c] = { ...best[c].e, t: best[c].t, seul: seul[c] };
const G = Object.keys(choix); console.log(`${cles.length} situations · réseau seul ${m(cles, (c) => seul[c])} images · meilleure frappe contre le mur puis le réseau ${m(cles, (c) => best[c].t)} images`);
console.log(`frappe retenue (gain d'au moins 5 images) : ${G.length} situations · ${m(G, (c) => seul[c])} → ${m(G, (c) => choix[c].t)} images · dont passe reçue sans qu'elle retouche le ballon : ${G.filter((c) => choix[c].direct).length}`);
for (const [a, b] of [[0, 200], [200, 320], [320, 999]]) { const X = cles.filter((c) => dist[c] >= a && dist[c] < b), Y = X.filter((c) => choix[c]); console.log(`  partenaire à ${a}–${b} px : ${X.length} situations · seul ${m(X, (c) => seul[c])} · meilleur ${m(X, (c) => best[c].t)} · frappe retenue ${Y.length}, dont sans retouche ${Y.filter((c) => choix[c].direct).length}`); }
const hist = {}; for (const c of G) { const k = Math.abs(choix[c].phi) + '° à ' + Math.round(choix[c].k * 100) + ' %'; hist[k] = (hist[k] || 0) + 1; } console.log('frappes les plus fréquentes :', Object.entries(hist).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => `${k} (${n})`).join(', '));
fs.writeFileSync(process.argv[4], JSON.stringify({ meta: { source: process.argv[3], passages: NG, graine0: S0 }, choix }));
