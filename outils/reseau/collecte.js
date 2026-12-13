// Collecte des exemples : on fait jouer des situations ; à chaque décision on copie le jeu et on essaie plusieurs gestes dans la copie.
//   tir      -> mené au bout : but ou non (exemple définitif), plus les aides (images avant la frappe, fin de l'action) ;
//   conduite -> HOLD images, puis on note la situation d'arrivée (sa valeur sera celle du meilleur geste suivant, calculée à l'entraînement).
// La joueuse suit le réseau donné (POIDS=fichier.json) avec une part de hasard EPS, ou joue au hasard s'il n'y en a pas.
// Usage : ETAPE=1 N=2000 S0=0 [POIDS=poids.json EPS=0.3] OUT=fichier.jsonl node collecte.js
const fs = require('fs'), E = require('./env.js'), { PF, F, PO } = E, H = Math.hypot;
const ETAPE = +process.env.ETAPE || 1, N = +process.env.N || 500, S0 = +process.env.S0 || 0, OUT = process.env.OUT || '/tmp/collecte.jsonl', EPS = process.env.EPS != null ? +process.env.EPS : 0.3;
const NC = +process.env.NC || 4, NT = +process.env.NT || 2, MAXD = +process.env.MAXD || 70;
const NET = process.env.POIDS ? JSON.parse(fs.readFileSync(process.env.POIDS, 'utf8')) : null;
if (NET) PO.setND(NET.carry.b.length); else if (process.env.ND) PO.setND(+process.env.ND);   // ND=16 : seize directions de conduite au lieu de huit
const out = []; let nT = 0, nC = 0, buts = 0, eps = 0; const t0 = Date.now();
for (let s = S0 + 1; s <= S0 + N; s++) {
  const ep = E.episode(ETAPE, s); let d = ep.d; const R = E.mulberry(s * 977 + 5); let dir = -1, keep = 0, fini = null;
  for (let t = 0; t < MAXD && !fini; t++) {
    const m = d.m, q = E.joueuse(d, ep.aid), o = PO.obs(m, q, 1), ro = E.rd(o), b = m.ball, dg = H(F.W - b.x, b.y);
    // le geste qu'elle va vraiment jouer
    let a; const g = NET ? PO.best(NET, o) : null;
    if (g && R() >= EPS) { a = g.a; keep = 0; }
    else if (keep > 0 && dir >= 0) { a = PO.NS + dir; keep--; }
    else if (R() < (dg < 280 ? 0.15 : 0.04)) a = Math.floor(R() * PO.NS);
    else { const w = Array.from({ length: PO.ND }, (_, k) => 0.3 + 1.35 * (1 + Math.cos(k * 2 * Math.PI / PO.ND))), sw = w.reduce((x, y) => x + y, 0); let u = R() * sw; dir = 0; while (u > w[dir]) { u -= w[dir]; dir++; } keep = Math.floor(R() * 5); a = PO.NS + dir; }
    // les gestes essayés dans des copies : le geste joué, NC conduites et NT tirs au hasard, et le tir préféré du réseau
    const C = new Set([a]); while (C.size < 1 + NC) C.add(PO.NS + Math.floor(R() * PO.ND)); for (let i = 0; i < (dg < 320 ? 2 * NT : NT); i++) C.add(Math.floor(R() * PO.NS));   // près du but, deux fois plus de tirs essayés
    if (g) { let bi = 0; for (let i = 1; i < PO.NS; i++) if (g.f.shot[i] > g.f.shot[bi]) bi = i; C.add(bi); }
    let suite = null;
    for (const c of C) { Math.random = E.mulberry(s * 131 + t * 17 + c); const mc = E.copie(d), qc = E.joueuse(mc, ep.aid);
      if (c < PO.NS) { const r = E.tir(mc, qc, c); nT++; out.push(JSON.stringify({ g: ETAPE, ep: s, t, o: ro, a: c, r: r.but, d: 1, x: { tk: r.tk, fin: r.fin, n: r.n } })); if (c === a) fini = r.but ? 'but' : r.fin; }
      else { const r = E.conduite(mc, qc, c); nC++; const l = { g: ETAPE, ep: s, t, o: ro, a: c, r: r.but, d: r.fin ? 1 : 0 }; if (!r.fin) l.o2 = E.rd(PO.obs(mc.m, qc, 1)); out.push(JSON.stringify(l)); if (c === a) { if (r.fin) fini = r.but ? 'but' : r.out; else suite = mc; } } }
    if (suite) d = suite;
  }
  eps++; if (fini === 'but') buts++;
}
fs.writeFileSync(OUT, out.join('\n') + '\n');
console.log(`étape ${ETAPE} · ${eps} situations (${buts} buts en jouant${NET ? ', réseau + ' + Math.round(EPS * 100) + ' % de hasard' : ' au hasard'}) · ${nT} tirs et ${nC} conduites essayés · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
