// Pastille Foot · imitation pour la passe face au mur (palier 6) : montrer au réseau de passe les exemples calculés (demande de Pierre, 14 décembre, 16 h 07).
//   node outils/conduite/imite-passe.js choix   poids-passe.json choix.json [passages=40] [graine0=60000000]
//       pour chaque situation de « passe6 » : réseau seul, « mur puis le réseau reprend », « mur puis deux temps » (frapper le mur, se placer derrière le ballon
//       par rapport à la partenaire, refrapper à fond en une touche). On garde la plus rapide si elle gagne au moins 5 images sur le réseau seul.
//   node outils/conduite/imite-passe.js apprend poids-passe.json choix.json sortie.json [tours=3]
//       l'élève imite les exemples (palier 6) et son propre jeu d'origine (paliers 1 à 6, pour ne rien oublier), puis rejoue lui-même et l'exemple lui dit
//       à chaque image ce qu'il aurait fait à sa place. Réglages : POIDS_FRAPPE (50), POIDS_MUR (3), POIDS_ANCRE (2), EPOQUES (4), PAS (0.001), ANCRE (25 graines).
const fs = require('fs'), path = require('path'), I = require('./imite.js'); require('../../js/passe-reseau.js');
const { joue, pilote, lit, H, F, RAD, vers } = I, Pn = PF.passe, cle = (c) => c.g + ':' + c.i, TOL = 14 * RAD, mode = process.argv[2];
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const reseau = (N) => (c) => Pn.touchesAvec(N.theta, N.tailles, c.m, c.p, c.d.part, null);
// le deuxième temps : aller derrière le ballon par rapport à la partenaire (là où il sera dans av images), refrapper à fond dès qu'on est au contact et aligné
function second(c, av) { const p = c.p, b = c.b, q = c.d.part, fx = b.x + b.vx * av, fy = b.y + b.vy * av, l = H(q.x - fx, q.y - fy) || 1, ux = (q.x - fx) / l, uy = (q.y - fy) / l, gx = fx - ux * 25.2, gy = fy - uy * 25.2, d = H(gx - p.x, gy - p.y);
  const lb = H(b.x - p.x, b.y - p.y) || 1, al = Math.acos(Math.max(-1, Math.min(1, ((b.x - p.x) * (q.x - b.x) + (b.y - p.y) * (q.y - b.y)) / (lb * (H(q.x - b.x, q.y - b.y) || 1)))));
  if (lb <= 29.5 && al <= TOL && !p.lock) return vers((b.x - p.x) / lb, (b.y - p.y) / lb, 1);
  return d < 1 ? vers(0, 0, 0) : vers((gx - p.x) / d, (gy - p.y) / d, 0); }
// l'exemple : ch = { phi, k, av } (av absent : le réseau reprend après la première frappe). E compte les frappes de chaque situation. Renvoie [touches, sorte]
// sorte : 1 placement avant la première frappe, 2 frappe, 4 entre les deux frappes, 3 après
const expert = (net, choix, E) => (c) => { const ch = choix[cle(c)], e = E[cle(c)] || (E[cle(c)] = { n: 0, lock: false, t1: -1 }); if (c.p.lock && !e.lock) { e.n++; if (e.n === 1) e.t1 = c.img; } e.lock = !!c.p.lock;
  if (!ch) return [net(c), 0];
  if (e.n === 0 && c.img < 90) { const t = pilote(c.p, c.b, ch.phi * RAD, ch.k); return [t, t[4] >= 0.1 ? 2 : 1]; }
  if (ch.av && e.n === 1 && c.img - e.t1 <= 150) { const t = second(c, ch.av); return [t, t[4] >= 0.1 ? 2 : 4]; }
  return [net(c), 3]; };
if (mode === 'choix') {
  const N0 = lit(process.argv[3]), NG = +process.argv[5] || 40, S0 = +process.argv[6] || 60000000, graines = [], net = reseau(N0); for (let g = S0 + 1; g <= S0 + NG; g++) graines.push(g);
  const PHIS = [0, 10, 20, 30, 40, 50, 60], KS = [0.4, 0.6, 0.8, 1], AVS = [4, 8], cote = {}, seul = {}, best = {};
  for (const r of joue('passe6', graines, net, (c) => { if (c.img === 0) { const b = c.b, q = c.d.part, horiz = F.W - Math.abs(b.x) < F.H - Math.abs(b.y), nx = horiz ? Math.sign(b.x) : 0, ny = horiz ? 0 : Math.sign(b.y); cote[cle(c)] = ((q.x - b.x) * -ny + (q.y - b.y) * nx) < 0 ? -1 : 1; } })) { seul[r.cle] = r.ok ? r.t : 600; best[r.cle] = { t: seul[r.cle], e: null }; }
  for (const phi of PHIS) for (const k of KS) for (const av of [0].concat(AVS)) { const tous = {}, E = {}; for (const c of Object.keys(seul)) tous[c] = av ? { phi: cote[c] * phi, k, av } : { phi: cote[c] * phi, k };
    for (const r of joue('passe6', graines, (c) => expert(net, tous, E)(c)[0])) if (r.ok && r.t < best[r.cle].t && (!av || E[r.cle].n === 2)) best[r.cle] = { t: r.t, e: tous[r.cle] }; }
  const choix = {}, cles = Object.keys(seul), m = (a, f) => (a.reduce((s, x) => s + f(x), 0) / (a.length || 1)).toFixed(0); for (const c of cles) if (best[c].e && seul[c] - best[c].t >= 5) choix[c] = { ...best[c].e, t: best[c].t, seul: seul[c] };
  const G = Object.keys(choix), D2 = G.filter((c) => choix[c].av);
  console.log(`${cles.length} situations · réseau seul ${m(cles, (c) => seul[c])} images · avec le meilleur exemple ${m(cles, (c) => best[c].t)} · exemples retenus ${G.length} (${m(G, (c) => seul[c])} → ${m(G, (c) => choix[c].t)}) · dont deux temps ${D2.length} (${m(D2, (c) => seul[c])} → ${m(D2, (c) => choix[c].t)})`);
  fs.writeFileSync(process.argv[4], JSON.stringify({ meta: { source: process.argv[3], passages: NG, graine0: S0 }, choix }));
}
if (mode === 'apprend') {
  const N0 = lit(process.argv[3]), CH = lit(process.argv[4]), choix = CH.choix, out = process.argv[5], TOURS = +process.argv[6] || 3, T = N0.tailles, n = N0.theta.length, L = T.length - 1, net0 = reseau(N0);
  const gMur = []; for (let g = CH.meta.graine0 + 1; g <= CH.meta.graine0 + CH.meta.passages; g++) gMur.push(g);
  const gAnc = []; for (let g = 61000001; g <= 61000000 + (+process.env.ANCRE || 25); g++) gAnc.push(g);
  const ANC = ['passe1', 'passe2', 'passe3', 'passe4', 'passe5', 'passe6'];
  const cible = (u, t) => { let [Hh, Bs, G, D] = t; if (u.sy < 0) { const x = Hh; Hh = Bs; Bs = x; } if (u.sx < 0) { const x = G; G = D; D = x; } if (u.sw) { const h = Hh, b = Bs; Hh = G; Bs = D; G = h; D = b; } return [Hh, Bs, G, D, t[4]]; };
  const X = [], Y = [], W = [], K = [], PM = +process.env.POIDS_MUR || 3, PFR = +process.env.POIDS_FRAPPE || 50, PA = +process.env.POIDS_ANCRE || 2;
  const note = (c, t, k) => { if ((k === 0 || k === 3) && c.img % 2) return; const u = Pn.vue(c.m, c.p, c.d.part, null); X.push(Float32Array.from(u.x)); Y.push(Float32Array.from(cible(u, t))); K.push(k); W.push(k === 2 ? PFR : k === 1 || k === 4 ? PM : k === 0 ? PA : 1); };
  { const E = {}, ex = expert(net0, choix, E); joue('passe6', gMur, (c) => { const [t, k] = ex(c); c._t = t; c._k = k; return t; }, (c, t) => note(c, t, c._k)); }
  for (const e of ANC) joue(e, gAnc, net0, (c, t) => note(c, t, 0));
  const th = Float64Array.from(N0.theta), acts = T.map((k) => new Float64Array(k)), dl = T.map((k) => new Float64Array(k)), offs = []; { let o = 0; for (let l = 1; l <= L; l++) { offs[l] = o; o += T[l] * (T[l - 1] + 1); } }
  function avant(x) { acts[0].set(x); for (let l = 1; l <= L; l++) { const k = T[l - 1], a = acts[l - 1], y = acts[l]; let o = offs[l]; for (let j = 0; j < T[l]; j++) { let z = th[o + k]; for (let i = 0; i < k; i++) z += th[o + i] * a[i]; o += k + 1; y[j] = l === L ? 1 / (1 + Math.exp(-z)) : Math.tanh(z); } } return acts[L]; }
  const mA = new Float64Array(n), vA = new Float64Array(n), g = new Float64Array(n); let it = 0;
  function entraine(epoques, pas) { const N = X.length, idx = new Int32Array(N); for (let i = 0; i < N; i++) idx[i] = i; const R = mulberry(7 + N);
    for (let ep = 0; ep < epoques; ep++) { for (let i = N - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)), x = idx[i]; idx[i] = idx[j]; idx[j] = x; }
      for (let s0 = 0; s0 < N; s0 += 256) { g.fill(0); let wl = 0;
        for (let q = s0; q < Math.min(N, s0 + 256); q++) { const s = idx[q], w = W[s], o = avant(X[s]), y = Y[s]; wl += w; for (let j = 0; j < T[L]; j++) dl[L][j] = w * (o[j] - y[j]);
          for (let l = L; l >= 1; l--) { const k = T[l - 1], a = acts[l - 1], prev = dl[l - 1]; prev.fill(0);
            for (let j = 0; j < T[l]; j++) { const dj = dl[l][j], oj = offs[l] + j * (k + 1); for (let i = 0; i < k; i++) { g[oj + i] += dj * a[i]; prev[i] += dj * th[oj + i]; } g[oj + k] += dj; }
            if (l > 1) for (let i = 0; i < k; i++) prev[i] *= 1 - a[i] * a[i]; } }
        it++; for (let i = 0; i < n; i++) { const gi = g[i] / wl; mA[i] = 0.9 * mA[i] + 0.1 * gi; vA[i] = 0.999 * vA[i] + 0.001 * gi * gi; th[i] -= pas * (mA[i] / (1 - Math.pow(0.9, it))) / (Math.sqrt(vA[i] / (1 - Math.pow(0.999, it))) + 1e-8); } } } }
  const gTest = gAnc.map((x) => x + 1000000).slice(0, +process.env.TEST || 20);
  const bilan = (lab) => { const N = { theta: th, tailles: T }; let s = lab; for (const e of ANC) { const S = {}, r = joue(e, gTest, reseau(N), (c) => { const z = S[cle(c)] || (S[cle(c)] = { mur: false, n: 0, lock: false }); if (c.p.lock && !z.lock) z.n++; z.lock = !!c.p.lock; if (c.frappe && !z.mur && (Math.abs(c.b.y) >= F.H - 10.01 || Math.abs(c.b.x) >= F.W - 10.01)) z.mur = true; }), ok = r.filter((x) => x.ok);
      s += ` · ${e.slice(5)} : ${ok.length}/${r.length} ${(ok.reduce((a, x) => a + x.t, 0) / (ok.length || 1)).toFixed(0)} im`; if (e === 'passe6') { const mu = ok.filter((x) => S[x.cle].mur); s += ` (par le mur ${mu.length}, ${(mu.reduce((a, x) => a + x.t, 0) / (mu.length || 1)).toFixed(0)} im)`; } } console.log(s); };
  console.log(`${X.length} exemples (${K.filter((k) => k === 2).length} images de frappe) · ${Object.keys(choix).length} situations avec exemple, dont ${Object.values(choix).filter((c) => c.av).length} en deux temps`); bilan('réseau d\'origine');
  for (let tour = 0; tour <= TOURS; tour++) {
    entraine(+process.env.EPOQUES || 4, +process.env.PAS || 0.001); bilan(`tour ${tour} · ${X.length} exemples · élève`);
    for (const f of [out, out.replace(/\.json$/, '') + '.t' + tour + '.json']) fs.writeFileSync(f, JSON.stringify({ meta: { ...N0.meta, imite: `passe par le mur, ${tour + 1} tours, depuis ${path.basename(process.argv[3])}` }, tailles: T, theta: Array.from(th, (x) => +x.toFixed(5)) }));
    if (tour < TOURS) { const Nc = { theta: Float64Array.from(th), tailles: T }, el = reseau(Nc), E = {}, ex = expert(net0, choix, E);   // l'élève joue, l'exemple dit ce qu'il aurait fait à sa place
      joue('passe6', gMur, el, (c) => { const [t, k] = ex(c); note(c, t, k); }); for (const e of ANC) joue(e, gAnc.slice(0, 12), el, (c) => note(c, net0(c), 0)); } }
}
