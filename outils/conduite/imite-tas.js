// Pastille Foot · faire imiter au réseau les trajets trouvés par le TAS (décision de Pierre, 15 décembre, 21 h 34).
//   node outils/conduite/imite-tas.js poids-depart.json sortie.json exoTAS1,exoTAS2 [exoAncre1,exoAncre2,…]
// Pour chaque situation des fichiers calcul/tas/*/<exo>-tache*.json.gz : la séquence du TAS est rejouée dans l'exercice (pour retrouver ce que le réseau voit à chaque image) ;
// elle est gardée si elle réussit encore et gagne au moins GAIN images sur le réseau. Sinon, et pour les exercices « ancre », c'est le jeu du réseau de départ
// qui sert d'exemple (pour ne rien oublier). Puis apprentissage supervisé (entropie croisée sur les cinq touches), EPOQUES passages.
// Réglages : MAX (4000 situations TAS par exercice), GAIN (5), ANCRE (60 parcours par exercice ancre), EPOQUES (6), PAS (0.0005), POIDS_FRAPPE (5), POIDS_ANCRE (1), TEST (25 parcours).
const fs = require('fs'), path = require('path'), zlib = require('zlib'), I = require('./imite.js'); require('../../js/passe-reseau.js');
const { joue, lit, C } = I, N0 = lit(process.argv[2]), out = process.argv[3], EXT = process.argv[4].split(','), EXA = (process.argv[5] || '').split(',').filter(Boolean), T = N0.tailles, n = N0.theta.length, L = T.length - 1;
const MAX = +process.env.MAX || 4000, GAIN = +process.env.GAIN || 5, NA = +process.env.ANCRE || 60, EP = +process.env.EPOQUES || 6, PAS = +process.env.PAS || 0.0005, PFR = +process.env.POIDS_FRAPPE || 5, PA = +process.env.POIDS_ANCRE || 1, RAC = process.env.TAS || path.join(__dirname, '..', '..', 'calcul', 'tas');
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const passe = (e) => e.startsWith('passe'), G = (e) => (passe(e) ? PF.passe : C), def = (c) => ((c.d.L.sits[c.i] || {}).def ? c.d.adv : null), cibleDe = (c) => (passe(c.d.key || c.exo) ? c.d.part : c.d.B);
const jouer = (N, e) => (c) => G(e).touchesAvec(N.theta, N.tailles, c.m, c.p, passe(e) ? c.d.part : c.d.B, def(c)), vue = (e, c) => G(e).vue(c.m, c.p, passe(e) ? c.d.part : c.d.B, def(c));
const cible = (u, t) => { let [Hh, Bs, Ga, D] = t; if (u.sy < 0) { const x = Hh; Hh = Bs; Bs = x; } if (u.sx < 0) { const x = Ga; Ga = D; D = x; } if (u.sw) { const h = Hh, b = Bs; Hh = Ga; Bs = D; Ga = h; D = b; } return [Hh, Bs, Ga, D, t[4]]; };
let cap = 1 << 20, X = new Float32Array(cap * T[0]), Y = new Float32Array(cap * 5), W = new Float32Array(cap), NS = 0;
const ajoute = (x, y, w) => { if (NS === cap) { cap *= 2; const x2 = new Float32Array(cap * T[0]); x2.set(X); X = x2; const y2 = new Float32Array(cap * 5); y2.set(Y); Y = y2; const w2 = new Float32Array(cap); w2.set(W); W = w2; } X.set(x, NS * T[0]); Y.set(y, NS * 5); W[NS++] = w; };
const stat = {};
for (const e of EXT) { const parG = {}; let nb = 0, files = [];
  for (const lot of fs.readdirSync(RAC)) for (const f of fs.readdirSync(path.join(RAC, lot))) if (f.startsWith(e + '-tache') && f.endsWith('.json.gz')) files.push(path.join(RAC, lot, f));
  for (const f of files) for (const r of JSON.parse(zlib.gunzipSync(fs.readFileSync(f))).res) { if (nb >= MAX) break; const [g, i] = r.cle.split(':').map(Number); (parG[g] || (parG[g] = {}))[i] = r; nb++; }
  const net = jouer(N0, e), s = stat[e] = { sit: 0, tas: 0, t0: 0, t1: 0 };
  for (const g of Object.keys(parG).map(Number)) { const S = parG[g], buf = {}, garde = (i) => S[i] && S[i].seq && S[i].tas && (!S[i].reseau || S[i].reseau - S[i].tas >= GAIN);
    const rows = joue(e, [g], (c) => (garde(c.i) && c.img < S[c.i].seq.length ? S[c.i].seq[c.img] : net(c)), (c, t) => { const u = vue(e, c); (buf[c.i] || (buf[c.i] = [])).push([Float32Array.from(u.x), cible(u, t)]); });
    for (const r of rows) { const i = r.i, k = garde(i) && r.ok && r.t <= S[i].tas + 3; s.sit++; if (garde(i) && !k) continue;   // un TAS qui ne se rejoue pas : écarté, sans exemple de remplacement
      if (k) { s.tas++; s.t0 += S[i].reseau || 600; s.t1 += r.t; } for (const [x, y] of buf[i] || []) ajoute(x, y, k ? (y[4] >= 0.1 ? PFR : 1) : PA); } } }
for (const e of EXA) { const gA = []; for (let g = 62000001; g <= 62000000 + NA; g++) gA.push(g); joue(e, gA, jouer(N0, e), (c, t) => { const u = vue(e, c); ajoute(Float32Array.from(u.x), cible(u, t), PA); }); }
console.log(`${NS} exemples · ` + EXT.map((e) => `${e} : ${stat[e].tas} trajets de TAS gardés sur ${stat[e].sit} situations (${Math.round(stat[e].t0 / (stat[e].tas || 1))} → ${Math.round(stat[e].t1 / (stat[e].tas || 1))} images)`).join(' · ') + (EXA.length ? ` · ancres : ${EXA.join(', ')}` : ''));
const th = Float64Array.from(N0.theta), acts = T.map((k) => new Float64Array(k)), dl = T.map((k) => new Float64Array(k)), offs = []; { let o = 0; for (let l = 1; l <= L; l++) { offs[l] = o; o += T[l] * (T[l - 1] + 1); } }
function avant(s) { for (let i = 0; i < T[0]; i++) acts[0][i] = X[s * T[0] + i]; for (let l = 1; l <= L; l++) { const k = T[l - 1], a = acts[l - 1], y = acts[l]; let o = offs[l]; for (let j = 0; j < T[l]; j++) { let z = th[o + k]; for (let i = 0; i < k; i++) z += th[o + i] * a[i]; o += k + 1; y[j] = l === L ? 1 / (1 + Math.exp(-z)) : Math.tanh(z); } } return acts[L]; }
const mA = new Float64Array(n), vA = new Float64Array(n), g = new Float64Array(n); let it = 0;
function epoque(seed) { const idx = new Int32Array(NS); for (let i = 0; i < NS; i++) idx[i] = i; const R = mulberry(seed); for (let i = NS - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)), x = idx[i]; idx[i] = idx[j]; idx[j] = x; } let perte = 0;
  for (let s0 = 0; s0 < NS; s0 += 256) { g.fill(0); let wl = 0;
    for (let q = s0; q < Math.min(NS, s0 + 256); q++) { const s = idx[q], w = W[s], o = avant(s); wl += w; for (let j = 0; j < 5; j++) { const y = Y[s * 5 + j]; dl[L][j] = w * (o[j] - y); perte += w * Math.abs(o[j] - y); }
      for (let l = L; l >= 1; l--) { const k = T[l - 1], a = acts[l - 1], prev = dl[l - 1]; prev.fill(0);
        for (let j = 0; j < T[l]; j++) { const dj = dl[l][j], oj = offs[l] + j * (k + 1); for (let i = 0; i < k; i++) { g[oj + i] += dj * a[i]; prev[i] += dj * th[oj + i]; } g[oj + k] += dj; }
        if (l > 1) for (let i = 0; i < k; i++) prev[i] *= 1 - a[i] * a[i]; } }
    it++; for (let i = 0; i < n; i++) { const gi = g[i] / wl; mA[i] = 0.9 * mA[i] + 0.1 * gi; vA[i] = 0.999 * vA[i] + 0.001 * gi * gi; th[i] -= PAS * (mA[i] / (1 - Math.pow(0.9, it))) / (Math.sqrt(vA[i] / (1 - Math.pow(0.999, it))) + 1e-8); } }
  return perte / (NS * 5); }
const gT = []; for (let k = 63000001; k <= 63000000 + (+process.env.TEST || 25); k++) gT.push(k);
const bilan = (lab) => { const N = { theta: th, tailles: T }; let s = lab; for (const e of EXT.concat(EXA)) { const r = joue(e, gT, jouer(N, e)), ok = r.filter((x) => x.ok); s += ` · ${e.replace('passe', 'p').replace('cond', 'c')} ${ok.length}/${r.length} ${(ok.reduce((a, x) => a + x.t, 0) / (ok.length || 1)).toFixed(0)}`; } console.log(s); };
bilan('départ      ');
for (let ep = 1; ep <= EP; ep++) { const p = epoque(100 + ep); bilan(`époque ${ep} (écart ${p.toFixed(3)})`); fs.writeFileSync(out.replace(/\.json$/, '') + '.e' + ep + '.json', JSON.stringify({ meta: { ...N0.meta, imite: `TAS ${EXT.join(' + ')}, époque ${ep}, depuis ${path.basename(process.argv[2])}` }, tailles: T, theta: Array.from(th, (x) => +x.toFixed(5)) })); }
fs.copyFileSync(out.replace(/\.json$/, '') + '.e' + EP + '.json', out);
