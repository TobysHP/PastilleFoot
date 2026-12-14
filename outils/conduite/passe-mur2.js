// Pastille Foot · la passe en deux temps par le mur (idée de Pierre, 14 décembre, 16 h 03) : frapper le mur, se décaler, et refrapper le ballon qui revient,
// en une touche, vers la partenaire : la deuxième frappe s'ajoute à la vitesse du ballon.
//   node outils/conduite/passe-mur2.js poids-passe.json sortie.json [passages=40] [graine0=60000000]
// Pour chaque situation de « passe6 » : réseau seul ; mur puis réseau (comme passe-mur.js) ; mur puis « deux temps » : après la première frappe, elle va se placer
// derrière le ballon par rapport à la partenaire (là où il sera dans AV images) et refrappe à fond dès qu'elle est au contact et alignée à moins de TOL degrés.
// Si le ballon n'a pas été refrappé au bout de 150 images, le réseau reprend.
const fs = require('fs'), I = require('./imite.js'); require('../../js/passe-reseau.js');
const { joue, pilote, lit, H, F, RAD, vers } = I, PHIS = [0, 10, 20, 30, 40, 50, 60], KS = [0.4, 0.6, 0.8, 1], AVS = [4, 8], TOL = 14 * RAD;
const N0 = lit(process.argv[2]), NG = +process.argv[4] || 40, S0 = +process.argv[5] || 60000000, graines = []; for (let g = S0 + 1; g <= S0 + NG; g++) graines.push(g);
const net = (c) => PF.passe.touchesAvec(N0.theta, N0.tailles, c.m, c.p, c.d.part, null), cle = (c) => c.g + ':' + c.i;
const cote = {}, dist = {}, base = joue('passe6', graines, net, (c) => { if (c.img === 0) { const b = c.b, q = c.d.part, horiz = F.W - Math.abs(b.x) < F.H - Math.abs(b.y), nx = horiz ? Math.sign(b.x) : 0, ny = horiz ? 0 : Math.sign(b.y);
  cote[cle(c)] = ((q.x - b.x) * -ny + (q.y - b.y) * nx) < 0 ? -1 : 1; dist[cle(c)] = Math.round(H(q.x - b.x, q.y - b.y)); } });
const seul = {}; for (const r of base) seul[r.cle] = r.ok ? r.t : 600;
const deux = (av, E) => (c) => { const e = E[cle(c)] || (E[cle(c)] = { n: 0, lock: false, t2: -1, v2: 0 }), p = c.p, b = c.b, q = c.d.part;
  if (p.lock && !e.lock) { e.n++; if (e.n === 2) { e.t2 = c.img; } } e.lock = !!p.lock; if (e.n >= 2 && !e.v2) e.v2 = H(b.vx, b.vy);
  if (e.n >= 2 || c.img - c.tFrappe > 150) return net(c);
  const fx = b.x + b.vx * av, fy = b.y + b.vy * av, l = H(q.x - fx, q.y - fy) || 1, ux = (q.x - fx) / l, uy = (q.y - fy) / l, gx = fx - ux * 25.2, gy = fy - uy * 25.2, d = H(gx - p.x, gy - p.y);
  const lb = H(b.x - p.x, b.y - p.y) || 1, al = Math.acos(Math.max(-1, Math.min(1, ((b.x - p.x) * (q.x - b.x) + (b.y - p.y) * (q.y - b.y)) / (lb * (H(q.x - b.x, q.y - b.y) || 1)))));
  if (lb <= 29.5 && al <= TOL && !p.lock) return vers((b.x - p.x) / lb, (b.y - p.y) / lb, 1);
  return d < 1 ? vers(0, 0, 0) : vers((gx - p.x) / d, (gy - p.y) / d, 0); };
const bestR = {}, best2 = {}; for (const k of Object.keys(seul)) { bestR[k] = { t: seul[k] }; best2[k] = { t: seul[k] }; }
for (const phi of PHIS) for (const k of KS) {
  for (const r of joue('passe6', graines, (c) => (!c.frappe && c.img < 90 ? pilote(c.p, c.b, cote[cle(c)] * phi * RAD, k) : net(c)))) if (r.ok && r.t < bestR[r.cle].t) bestR[r.cle] = { t: r.t, phi, k };
  for (const av of AVS) { const E = {}; for (const r of joue('passe6', graines, (c) => (!c.frappe && c.img < 90 ? pilote(c.p, c.b, cote[cle(c)] * phi * RAD, k) : deux(av, E)(c)))) { const e = E[r.cle];
    if (r.ok && e && e.n === 2 && r.t < best2[r.cle].t) best2[r.cle] = { t: r.t, phi: cote[r.cle] * phi, k, av, t2: e.t2, v2: e.v2 }; } } }
const cles = Object.keys(seul), m = (a, f) => (a.reduce((s, x) => s + f(x), 0) / (a.length || 1)).toFixed(0), m1 = (a, f) => (a.reduce((s, x) => s + f(x), 0) / (a.length || 1)).toFixed(1);
const G2 = cles.filter((c) => best2[c].phi !== undefined && seul[c] - best2[c].t >= 5), tout = (c) => Math.min(seul[c], bestR[c].t, best2[c].t);
console.log(`${cles.length} situations · réseau seul ${m(cles, (c) => seul[c])} · mur puis réseau ${m(cles, (c) => bestR[c].t)} · mur puis deux temps ${m(cles, (c) => best2[c].t)} · le meilleur des trois ${m(cles, tout)} images`);
console.log(`deux temps retenu (deux frappes exactement, gain d'au moins 5 images sur le réseau seul) : ${G2.length} situations · ${m(G2, (c) => seul[c])} → ${m(G2, (c) => best2[c].t)} images · ballon à ${m1(G2, (c) => best2[c].v2)} px par image après la deuxième frappe · deuxième frappe à l'image ${m(G2, (c) => best2[c].t2)}`);
console.log(`  où le deux temps bat aussi « mur puis réseau » : ${G2.filter((c) => best2[c].t < bestR[c].t).length}`);
for (const [a, b] of [[0, 200], [200, 320], [320, 999]]) { const X = cles.filter((c) => dist[c] >= a && dist[c] < b), Y = X.filter((c) => G2.includes(c)); console.log(`  partenaire à ${a}–${b} px : ${X.length} situations · seul ${m(X, (c) => seul[c])} · mur puis réseau ${m(X, (c) => bestR[c].t)} · deux temps ${m(X, (c) => best2[c].t)} · deux temps retenu ${Y.length} (${m(Y, (c) => seul[c])} → ${m(Y, (c) => best2[c].t)})`); }
const hist = {}; for (const c of G2) { const k = Math.abs(best2[c].phi) + '° à ' + Math.round(best2[c].k * 100) + ' %'; hist[k] = (hist[k] || 0) + 1; } console.log('premières frappes les plus fréquentes :', Object.entries(hist).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => `${k} (${n})`).join(', '));
const choix = {}; for (const c of G2) choix[c] = { ...best2[c], seul: seul[c] }; fs.writeFileSync(process.argv[3], JSON.stringify({ meta: { source: process.argv[2], passages: NG, graine0: S0 }, choix }));
