// Pastille Foot · montrer au réseau de passe la passe en un temps, trouvée par le TAS sur les paliers en réception (15 décembre, 22 h).
// L'imitation directe des trajets du TAS ne marche pas (ils sont joués à l'aveugle, sans cohérence d'une situation à l'autre, et personne ne peut dire à l'élève quoi
// faire quand il s'en écarte). Ici, comme pour le mur, l'exemple est un pilote qu'on peut interroger à chaque image : il va se placer derrière le ballon par rapport
// à l'endroit visé et frappe à fond dès le premier contact, s'il est aligné.
//   node outils/conduite/imite-untemps.js choix   poids-passe.json choix.json [passages=40] [graine0=65000000] [exos=passe4,passe5]
//   node outils/conduite/imite-untemps.js apprend poids-passe.json choix.json sortie.json [tours=2]
// Réglages de « apprend » : POIDS_FRAPPE (20), POIDS_PLACE (3), POIDS_ANCRE (4), EPOQUES (4), PAS (0.001), ANCRE (25 parcours par palier, paliers 1 à 7).
const fs = require('fs'), path = require('path'), I = require('./imite.js'); require('../../js/passe-reseau.js');
const { joue, lit, H, RAD, vers } = I, Pn = PF.passe, cle = (c) => c.g + ':' + c.i, mode = process.argv[2];
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const defDe = (c) => ((c.d.L.sits[c.i] || {}).def ? c.d.adv : null), reseau = (N) => (c) => Pn.touchesAvec(N.theta, N.tailles, c.m, c.p, c.d.part, defDe(c));
// la passe en un temps : av = images d'avance sur le ballon, tol = alignement exigé (radians), lead = images d'avance sur la partenaire
function untemps(c, ch) { const p = c.p, b = c.b, q = c.d.part, qx = q.x + (q.vx || 0) * ch.lead, qy = q.y + (q.vy || 0) * ch.lead, fx = b.x + b.vx * ch.av, fy = b.y + b.vy * ch.av, l = H(qx - fx, qy - fy) || 1, ux = (qx - fx) / l, uy = (qy - fy) / l, gx = fx - ux * 25.2, gy = fy - uy * 25.2, d = H(gx - p.x, gy - p.y);
  const lb = H(b.x - p.x, b.y - p.y) || 1, al = Math.acos(Math.max(-1, Math.min(1, ((b.x - p.x) * (qx - b.x) + (b.y - p.y) * (qy - b.y)) / (lb * (H(qx - b.x, qy - b.y) || 1)))));
  if (lb <= 29.5 && al <= ch.tol && !p.lock) return vers((b.x - p.x) / lb, (b.y - p.y) / lb, 1);
  return d < 1 ? vers(0, 0, 0) : vers((gx - p.x) / d, (gy - p.y) / d, 0); }
// l'exemple : [touches, sorte] ; sorte 0 = pas d'exemple pour cette situation (jeu d'origine), 1 = placement, 2 = frappe, 3 = après la frappe (jeu d'origine)
const expert = (net, choix, E) => (c) => { const ch = choix[cle(c)], e = E[cle(c)] || (E[cle(c)] = { n: 0, lock: false }); if (c.p.lock && !e.lock) e.n++; e.lock = !!c.p.lock;
  if (!ch) return [net(c), 0]; if (e.n === 0 && c.img < 200) { const t = untemps(c, ch); return [t, t[4] >= 0.1 ? 2 : 1]; } return [net(c), 3]; };
if (mode === 'choix') {
  const N0 = lit(process.argv[3]), NG = +process.argv[5] || 40, S0 = +process.argv[6] || 65000000, EX = (process.argv[7] || 'passe4,passe5').split(','), graines = [], net = reseau(N0), tout = {}; for (let g = S0 + 1; g <= S0 + NG; g++) graines.push(g);
  for (const exo of EX) { const seul = {}, best = {};
    for (const r of joue(exo, graines, net)) { seul[r.cle] = r.ok ? r.t : 600; best[r.cle] = { t: seul[r.cle], e: null }; }
    for (const av of [0, 5, 10, 16, 24]) for (const tol of [8, 16, 28]) for (const lead of [0, 15, 30, 50]) { const ch = { av, tol: tol * RAD, lead }, tous = {}, E = {}; for (const k of Object.keys(seul)) tous[k] = ch;
      for (const r of joue(exo, graines, (c) => expert(net, tous, E)(c)[0])) if (r.ok && r.t < best[r.cle].t) best[r.cle] = { t: r.t, e: ch }; }
    const K = Object.keys(seul), choix = {}, m = (a, f) => Math.round(a.reduce((s, k) => s + f(k), 0) / (a.length || 1)); for (const k of K) if (best[k].e && seul[k] - best[k].t >= 5) choix[k] = { ...best[k].e, t: best[k].t, seul: seul[k] };
    const G = Object.keys(choix); tout[exo] = choix; console.log(`${exo} · ${K.length} situations · réseau seul ${m(K, (k) => seul[k])} images · avec le meilleur exemple ${m(K, (k) => best[k].t)} · exemples retenus ${G.length} (${m(G, (k) => seul[k])} → ${m(G, (k) => choix[k].t)})`); }
  fs.writeFileSync(process.argv[4], JSON.stringify({ meta: { source: process.argv[3], passages: NG, graine0: S0, exos: EX }, choix: tout }));
}
if (mode === 'apprend') {
  const N0 = lit(process.argv[3]), CH = lit(process.argv[4]), out = process.argv[5], TOURS = process.argv[6] === undefined ? 2 : +process.argv[6], T = N0.tailles, n = N0.theta.length, L = T.length - 1, net0 = reseau(N0), EX = CH.meta.exos;
  const gEx = []; for (let g = CH.meta.graine0 + 1; g <= CH.meta.graine0 + CH.meta.passages; g++) gEx.push(g);
  const gAnc = []; for (let g = 66000001; g <= 66000000 + (+process.env.ANCRE || 25); g++) gAnc.push(g);
  const ANC = ['passe1', 'passe2', 'passe3', 'passe4', 'passe5', 'passe6', 'passe7'];
  const cible = (u, t) => { let [Hh, Bs, G, D] = t; if (u.sy < 0) { const x = Hh; Hh = Bs; Bs = x; } if (u.sx < 0) { const x = G; G = D; D = x; } if (u.sw) { const h = Hh, b = Bs; Hh = G; Bs = D; G = h; D = b; } return [Hh, Bs, G, D, t[4]]; };
  const X = [], Y = [], W = [], K = [], PM = +process.env.POIDS_PLACE || 3, PFR = +process.env.POIDS_FRAPPE || 20, PA = +process.env.POIDS_ANCRE || 4;
  const note = (c, t, k) => { if ((k === 0 || k === 3) && c.img % 2) return; const u = Pn.vue(c.m, c.p, c.d.part, defDe(c)); X.push(Float32Array.from(u.x)); Y.push(Float32Array.from(cible(u, t))); K.push(k); W.push(k === 2 ? PFR : k === 1 ? PM : k === 0 ? PA : 1); };
  for (const exo of EX) { const E = {}, ex = expert(net0, CH.choix[exo], E); joue(exo, gEx, (c) => { const [t, k] = ex(c); c._k = k; return t; }, (c, t) => note(c, t, c._k)); }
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
  const bilan = (lab) => { const N = { theta: th, tailles: T }; let s = lab; for (const e of ANC) { const S = {}, r = joue(e, gTest, reseau(N), (c) => { const z = S[cle(c)] || (S[cle(c)] = { n: 0, lock: false }); if (c.p.lock && !z.lock) z.n++; z.lock = !!c.p.lock; }), ok = r.filter((x) => x.ok);
      s += ` · ${e.slice(5)} : ${ok.length}/${r.length} ${(ok.reduce((a, x) => a + x.t, 0) / (ok.length || 1)).toFixed(0)} im`; if (EX.includes(e)) s += ` (une seule frappe : ${ok.filter((x) => S[x.cle] && S[x.cle].n === 1).length})`; } console.log(s); };
  console.log(`${X.length} exemples (${K.filter((k) => k === 2).length} images de frappe) · ` + EX.map((e) => `${e} : ${Object.keys(CH.choix[e]).length} situations avec exemple`).join(' · ')); bilan('réseau d\'origine');
  for (let tour = 0; tour <= TOURS; tour++) {
    entraine(+process.env.EPOQUES || 4, +process.env.PAS || 0.001); bilan(`tour ${tour} · ${X.length} exemples · élève`);
    for (const f of [out, out.replace(/\.json$/, '') + '.t' + tour + '.json']) fs.writeFileSync(f, JSON.stringify({ meta: { ...N0.meta, imite: `passe en un temps, ${tour + 1} tours, depuis ${path.basename(process.argv[3])}` }, tailles: T, theta: Array.from(th, (x) => +x.toFixed(5)) }));
    if (tour < TOURS) { const Nc = { theta: Float64Array.from(th), tailles: T }, el = reseau(Nc);   // l'élève joue, l'exemple dit ce qu'il aurait fait à sa place
      for (const exo of EX) { const E = {}, ex = expert(net0, CH.choix[exo], E); joue(exo, gEx, el, (c) => { const [t, k] = ex(c); note(c, t, k); }); } for (const e of ANC) joue(e, gAnc.slice(0, 12), el, (c) => note(c, net0(c), 0)); } }
}
