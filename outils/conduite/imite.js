// « Lui montrer » le jeu avec le mur (décision de Pierre, 13 décembre 2026, 18 h 55) : le réseau de conduite imite des exemples, puis l'entraînement habituel (es.js) reprend.
// L'exemple, face à un bord : un pilote d'outil tourne autour du ballon jusqu'à l'axe voulu, frappe contre le mur, puis le réseau d'origine reprend le ballon.
// L'axe et la force sont choisis situation par situation, par essai : on garde la frappe qui arrive le plus vite, et seulement si elle bat le réseau seul.
// Partout ailleurs (paliers 1 à 3, coins, situations où le mur ne gagne pas), l'exemple est le jeu du réseau d'origine : il ne doit rien oublier.
//   node imite.js choix poids.json choix.json [passages=160] [graine0=20000000]     → la meilleure frappe de chaque situation face à un bord
//   node imite.js apprend poids.json choix.json sortie.json [tours=4]                → imitation, en repassant plusieurs fois par le jeu de l'élève
// Ce n'est pas une règle du jeu : le pilote ne sert qu'à fabriquer des exemples, et l'entraînement qui suit peut défaire ce qui n'est pas plus rapide.
const fs = require('fs'), path = require('path'); global.window = global; const LAB = path.resolve(__dirname, '../..');
for (const f of ['engine', 'profiles', 'coach', 'valeur', 'ai', 'gestes', 'drills', 'drills2', 'drills3', 'decision', 'drills4', 'conduite-reseau']) require(LAB + '/js/' + f + '.js');
PF.engine.setField(2); const P = PF.profiles, DR = PF.drills, C = PF.conduite, H = Math.hypot, F = PF.F, RAD = Math.PI / 180;
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const prof = () => { const pr = { name: 'T', poste: '', attr: {} }; for (const a of P.ATTRS) pr.attr[a.k] = 50; P.setOverall(pr, 100); return pr; };
const CT = DR.DRILLS.cond4.CT, vers = (ux, uy, fr) => [Math.max(-uy, 0), Math.max(uy, 0), Math.max(-ux, 0), Math.max(ux, 0), fr || 0];
const PHIS = [0, 10, 15, 20, 30, 45], KS = [0.4, 0.6, 0.8, 1];   // l'axe est toujours essayé du côté de B (mesuré : la meilleure frappe est de ce côté 553 fois sur 577)
// le pilote avant la frappe : tourner autour du ballon jusqu'à l'axe phi (angle avec la perpendiculaire au mur), puis avancer sur le ballon, frappe tenue à k
function pilote(p, b, phi, k) {
  const horiz = F.W - Math.abs(b.x) < F.H - Math.abs(b.y), nx = horiz ? Math.sign(b.x) : 0, ny = horiz ? 0 : Math.sign(b.y), tx = -ny, ty = nx;
  const ux = Math.cos(phi) * nx + Math.sin(phi) * tx, uy = Math.cos(phi) * ny + Math.sin(phi) * ty, aT = Math.atan2(-uy, -ux), aC = Math.atan2(p.y - b.y, p.x - b.x);
  let da = Math.atan2(Math.sin(aT - aC), Math.cos(aT - aC)); const L = H(p.x - b.x, p.y - b.y) || 1;
  if (Math.abs(da) < 0.10) return vers((b.x - p.x) / L, (b.y - p.y) / L, k);
  da = Math.max(-0.45, Math.min(0.45, da)); const gx = b.x + 29.5 * Math.cos(aC + da), gy = b.y + 29.5 * Math.sin(aC + da), l = H(gx - p.x, gy - p.y) || 1; return vers((gx - p.x) / l, (gy - p.y) / l, 0);
}
// Joue des passages d'un exercice. qui(ctx) renvoie les touches ; vu(ctx, touches) est appelé à chaque image jouée. ctx : { d, m, p, b, i (n° du trajet), g, frappe (a-t-elle déjà frappé), img }
function joue(exo, graines, qui, vu) { const rows = [];
  for (const g of graines) { Math.random = mulberry(g + 17); const d = DR.create(exo, prof(), g * 7919, {}), m = d.m, p = m.players[0], b = m.ball; let n = 0, garde = 0; const ctx = { d, m, p, b, g, i: 0, frappe: false, img: 0, tFrappe: -1 };
    while (!d.done && garde++ < 8 * (CT.TMAX + 5)) {
      if (d.phase === 'play') { if (p.lock && !ctx.frappe) { ctx.frappe = true; ctx.tFrappe = ctx.img; } const t = qui(ctx); d.impose = t; if (vu) vu(ctx, t); ctx.img++; } else d.impose = CT.ZERO;
      DR.tick(d); if (p.lock && d.phase === 'play' && !ctx.frappe) { ctx.frappe = true; ctx.tFrappe = ctx.img; }
      if (d.results.length > n) { rows.push({ ...d.results[n], g, i: n, cle: g + ':' + n }); n++; ctx.i = n; ctx.frappe = false; ctx.img = 0; ctx.tFrappe = -1; } } }
  return rows; }
const lit = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), reseau = (N) => (c) => C.touchesAvec(N.theta, N.tailles, c.m, c.p, c.d.B, null);
// l'expert d'une situation : le pilote jusqu'à la frappe si une frappe a été retenue pour elle, sinon (et ensuite) le réseau d'origine
// où est B par rapport au mur le plus proche du ballon : côté (le long du mur) et profondeur (vers l'intérieur)
function geo(b, B) { const horiz = F.W - Math.abs(b.x) < F.H - Math.abs(b.y), nx = horiz ? Math.sign(b.x) : 0, ny = horiz ? 0 : Math.sign(b.y); return { tB: (B.x - b.x) * -ny + (B.y - b.y) * nx, nB: -((B.x - b.x) * nx + (B.y - b.y) * ny) }; }
// (idée de Pierre, 13 décembre, 21 h 30 : la passe au mur, puis courir vers B et recevoir le ballon dans sa course) : après la frappe, si la situation a un « tw »,
// elle court droit vers B pendant tw images sans s'occuper du ballon, puis le réseau d'origine le prend comme un ballon qui arrive.
const expert = (N0, choix) => (c) => { const ch = choix[c.g + ':' + c.i];
  if (ch && !c.frappe && c.img < 90) return pilote(c.p, c.b, ch.phi * RAD, ch.k);
  if (ch && ch.tw && c.frappe && c.img - c.tFrappe < ch.tw) { const B = c.d.B, l = H(B.x - c.p.x, B.y - c.p.y) || 1; return vers((B.x - c.p.x) / l, (B.y - c.p.y) / l, 0); }
  return C.touchesAvec(N0.theta, N0.tailles, c.m, c.p, c.d.B, null); };
// suit un trajet : le ballon a-t-il touché le mur après une frappe, et quelle part du chemin vers B avait-il faite quand elle l'a retouché (1 si elle ne l'a retouché qu'à l'arrivée)
const suivi = (S) => (c) => { const k = c.g + ':' + c.i, p = c.p, b = c.b, B = c.d.B; let s = S[k]; if (!s) s = S[k] = { d0: H(b.x - B.x, b.y - B.y), mur: -1, fait: null };
  if (c.frappe && s.mur < 0 && (Math.abs(b.y) >= F.H - 10.01 || Math.abs(b.x) >= F.W - 10.01)) s.mur = c.img;
  if (s.mur >= 0 && s.fait === null && c.img > s.mur + 2 && H(b.x - p.x, b.y - p.y) <= 25.7) s.fait = (s.d0 - H(b.x - B.x, b.y - B.y)) / s.d0; };

module.exports = { joue, pilote, expert, reseau, lit, vers, F, RAD, C, DR, CT, PHIS, KS, H };
const mode = require.main === module ? process.argv[2] : null;
if (mode === 'choix') {
  const N0 = lit(process.argv[3]), NG = +process.argv[5] || 160, S0 = +process.argv[6] || 20000000, graines = []; for (let g = S0 + 1; g <= S0 + NG; g++) graines.push(g);
  const cote = {}, base = joue('cond4', graines, reseau(N0), (c) => { if (c.img === 0) cote[c.g + ':' + c.i] = geo(c.b, c.d.B).tB < 0 ? -1 : 1; }), choix = {}, best = {}; for (const r of base) best[r.cle] = { t: r.ok ? r.t : 9999, e: null };
  for (const ph of PHIS) for (const k of KS) { const tous = {}; for (const r of base) if (r.fam === 'mur') tous[r.cle] = { phi: cote[r.cle] * ph, k };
    for (const r of joue('cond4', graines, expert(N0, tous))) if (r.fam === 'mur' && r.ok && r.t < best[r.cle].t) best[r.cle] = { t: r.t, e: tous[r.cle] }; }
  const marge = +process.env.MARGE || 5; let nm = 0, ng = 0, s0 = 0, s1 = 0, sT = 0; const cpt = {};
  for (const r of base) if (r.fam === 'mur') { nm++; const bst = best[r.cle], t0 = r.ok ? r.t : 600; sT += t0; if (bst.e && bst.t <= t0 - marge) { choix[r.cle] = { ...bst.e, t: bst.t, t0 }; ng++; s0 += t0; s1 += bst.t; const c = `${Math.abs(bst.e.phi)}° · ${100 * bst.e.k} %`; cpt[c] = (cpt[c] || 0) + 1; } }
  fs.writeFileSync(process.argv[4], JSON.stringify({ meta: { source: process.argv[3], passages: NG, graine0: S0, marge }, choix }));
  console.log(`${nm} situations face à un bord (réseau seul ${(sT / nm).toFixed(0)} images) · une frappe retenue pour ${ng} (gain d'au moins ${marge} images) : ${(s0 / ng).toFixed(0)} → ${(s1 / ng).toFixed(0)} images · toutes situations ${((sT - s0 + s1) / nm).toFixed(0)} images`);
  console.log('frappes retenues (axe du côté de B · force) :', Object.entries(cpt).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([c, n]) => `${c} : ${n}`).join(' ; '));
}
if (mode === 'choix2') {   // la meilleure « frappe forte contre le mur, puis réception en course » de chaque situation face à un bord
  const N0 = lit(process.argv[3]), NG = +process.argv[5] || 120, S0 = +process.argv[6] || 20000000, graines = []; for (let g = S0 + 1; g <= S0 + NG; g++) graines.push(g);
  const COINS = !process.env.SANS_COINS, TIERS = process.env.TIERS !== undefined ? +process.env.TIERS : 1 / 3, KS2 = [0.6, 0.8, 1],   // TIERS=-1 : toutes les frappes gagnantes, sans condition sur la reprise
  TWS = [0, 15, 30, 45, 60, 80];
  const cote = {}, base = joue('cond4', graines, reseau(N0), (c) => { if (c.img === 0) cote[c.g + ':' + c.i] = geo(c.b, c.d.B).tB < 0 ? -1 : 1; }), libre = {}, pierre = {}; for (const r of base) { libre[r.cle] = { t: r.ok ? r.t : 9999, e: null }; pierre[r.cle] = { t: 9999, e: null }; }
  for (const ph of PHIS) for (const k of KS2) for (const tw of TWS) { const tous = {}, S = {}; for (const r of base) if (COINS || r.fam === 'mur') tous[r.cle] = { phi: cote[r.cle] * ph, k, tw };
    for (const r of joue('cond4', graines, expert(N0, tous), suivi(S))) { if (!tous[r.cle] || !r.ok) continue; const s = S[r.cle], fait = s.mur < 0 ? -1 : s.fait === null ? 1 : s.fait;
      if (r.t < libre[r.cle].t) libre[r.cle] = { t: r.t, e: tous[r.cle], fait }; if (fait >= TIERS && r.t < pierre[r.cle].t) pierre[r.cle] = { t: r.t, e: tous[r.cle], fait }; } }
  const murs = base.filter((r) => COINS || r.fam === 'mur'), moy = (a, f) => a.reduce((s, x) => s + f(x), 0) / a.length, t0 = (r) => (r.ok ? r.t : 600), marge = +process.env.MARGE || 5, choix = {}, cpt = {};
  for (const r of murs) { const b = pierre[r.cle]; if (b.e && b.t <= t0(r) - marge) { choix[r.cle] = { ...b.e, t: b.t, t0: t0(r), fait: +b.fait.toFixed(2) }; const c = `${Math.abs(b.e.phi)}° · ${100 * b.e.k} % · ${b.e.tw} im`; cpt[c] = (cpt[c] || 0) + 1; } }
  let autre = ''; if (process.env.COMPARE) { const Nc = lit(process.env.COMPARE), rc = joue('cond4', graines, reseau(Nc)).filter((r) => r.fam === 'mur'); autre = ` · ${path.basename(process.env.COMPARE)} : ${moy(rc, t0).toFixed(0)} images`; }
  fs.writeFileSync(process.argv[4], JSON.stringify({ meta: { source: process.argv[3], passages: NG, graine0: S0, marge, tiers: TIERS }, choix }));
  const nc = Object.keys(choix).length;
  console.log(`${murs.length} situations face à un bord · réseau de départ seul : ${moy(murs, t0).toFixed(0)} images${autre}`);
  console.log(`meilleure frappe sans condition : ${moy(murs, (r) => Math.min(t0(r), libre[r.cle].t)).toFixed(0)} images · meilleure frappe où le ballon fait au moins ${(100 * TIERS).toFixed(0)} % du chemin avant qu'elle le retouche : ${moy(murs, (r) => Math.min(t0(r), pierre[r.cle].t)).toFixed(0)} images`);
  console.log(`exemples retenus (ce jeu-là, gain d'au moins ${marge} images) : ${nc} situations sur ${murs.length} · ${moy(murs.filter((r) => choix[r.cle]), t0).toFixed(0)} → ${moy(murs.filter((r) => choix[r.cle]), (r) => choix[r.cle].t).toFixed(0)} images · part du chemin faite par le ballon avant la reprise : ${(100 * moy(Object.values(choix), (c) => c.fait)).toFixed(0)} %`);
  for (const D of [150, 250, 400]) { const c = murs.filter((r) => r.D === D); console.log(`   B à ${D} px : réseau seul ${moy(c, t0).toFixed(0)} · sans condition ${moy(c, (r) => Math.min(t0(r), libre[r.cle].t)).toFixed(0)} · passe au mur puis réception ${moy(c, (r) => Math.min(t0(r), pierre[r.cle].t)).toFixed(0)} · exemples retenus ${c.filter((r) => choix[r.cle]).length} sur ${c.length} · course sans ballon ${(D / 2.75).toFixed(0)}`); }
  console.log('exemples les plus fréquents (axe · force · course vers B avant de s\'occuper du ballon) :', Object.entries(cpt).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([c, n]) => `${c} : ${n}`).join(' ; '));
}
if (mode === 'apprend') {
  const N0 = lit(process.argv[3]), CH = lit(process.argv[4]), choix = CH.choix, out = process.argv[5], TOURS = +process.argv[6] || 3, T = N0.tailles, n = N0.theta.length, L = T.length - 1;
  const NM = +process.env.MURS || CH.meta.passages, gMur = []; for (let g = CH.meta.graine0 + 1; g <= CH.meta.graine0 + NM; g++) gMur.push(g);
  const gAnc = []; for (let g = 21000001; g <= 21000000 + (+process.env.ANCRE || 40); g++) gAnc.push(g);
  const cible = (u, t) => { let [Hh, Bs, G, D] = t; if (u.sy < 0) { const x = Hh; Hh = Bs; Bs = x; } if (u.sx < 0) { const x = G; G = D; D = x; } if (u.sw) { const h = Hh, b = Bs; Hh = G; Bs = D; G = h; D = b; } return [Hh, Bs, G, D, t[4]]; };
  // les exemples : X (18 nombres vus), Y (5 touches attendues), W (poids), K (0 ancre, 1 avant la frappe, 2 frappe tenue, 3 après la frappe)
  const X = [], Y = [], W = [], K = [], PM = +process.env.POIDS_MUR || 3, PFR = +process.env.POIDS_FRAPPE || 10, PA = +process.env.POIDS_ANCRE || 2, UN = +process.env.UN_SUR || 2;
  const note = (mur) => (c, t) => { const ch = mur && choix[c.g + ':' + c.i], avant = ch && !c.frappe, course = ch && ch.tw && c.frappe && c.img - c.tFrappe < ch.tw + 25, k = !mur ? 0 : avant ? (t[4] >= 0.1 ? 2 : 1) : course ? 1 : 3; if ((k === 0 || k === 3) && c.img % UN) return;   // course : les images qui suivent la frappe (la course vers B et le début de la reprise) pèsent comme le placement
    const u = C.vue(c.m, c.p, c.d.B, null); X.push(Float32Array.from(u.x)); Y.push(Float32Array.from(cible(u, t))); K.push(k); W.push(k === 2 ? PFR : k === 1 ? PM : k === 0 ? PA : 1); };
  const E = expert(N0, choix), ancre = (c) => C.touchesAvec(N0.theta, N0.tailles, c.m, c.p, c.d.B, null);
  joue('cond4', gMur, E, note(true)); for (const e of ['cond1', 'cond2', 'cond3']) joue(e, gAnc, reseau(N0), note(false));
  const th = Float64Array.from(N0.theta), acts = T.map((k) => new Float64Array(k)), dl = T.map((k) => new Float64Array(k)), offs = []; { let o = 0; for (let l = 1; l <= L; l++) { offs[l] = o; o += T[l] * (T[l - 1] + 1); } }
  function avant(x) { acts[0].set(x); for (let l = 1; l <= L; l++) { const k = T[l - 1], a = acts[l - 1], y = acts[l]; let o = offs[l]; for (let j = 0; j < T[l]; j++) { let z = th[o + k]; for (let i = 0; i < k; i++) z += th[o + i] * a[i]; o += k + 1; y[j] = l === L ? 1 / (1 + Math.exp(-z)) : Math.tanh(z); } } return acts[L]; }
  const mA = new Float64Array(n), vA = new Float64Array(n), g = new Float64Array(n); let it = 0;
  function entraine(epoques, pas) { const N = X.length, idx = new Int32Array(N); for (let i = 0; i < N; i++) idx[i] = i; const R = mulberry(7 + N);
    for (let ep = 0; ep < epoques; ep++) { for (let i = N - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)), x = idx[i]; idx[i] = idx[j]; idx[j] = x; }
      for (let s0 = 0; s0 < N; s0 += 256) { g.fill(0); let wl = 0;
        for (let q = s0; q < Math.min(N, s0 + 256); q++) { const s = idx[q], w = W[s], o = avant(X[s]), y = Y[s]; wl += w; for (let j = 0; j < T[L]; j++) dl[L][j] = w * (o[j] - y[j]);   // écart « entropie croisée » : pas de facteur o(1 − o), sinon une sortie collée à 0 (la frappe) ne bouge jamais
          for (let l = L; l >= 1; l--) { const k = T[l - 1], a = acts[l - 1], prev = dl[l - 1]; prev.fill(0);
            for (let j = 0; j < T[l]; j++) { const dj = dl[l][j], oj = offs[l] + j * (k + 1); for (let i = 0; i < k; i++) { g[oj + i] += dj * a[i]; prev[i] += dj * th[oj + i]; } g[oj + k] += dj; }
            if (l > 1) for (let i = 0; i < k; i++) prev[i] *= 1 - a[i] * a[i]; } }
        it++; for (let i = 0; i < n; i++) { const gi = g[i] / wl; mA[i] = 0.9 * mA[i] + 0.1 * gi; vA[i] = 0.999 * vA[i] + 0.001 * gi * gi; th[i] -= pas * (mA[i] / (1 - Math.pow(0.9, it))) / (Math.sqrt(vA[i] / (1 - Math.pow(0.999, it))) + 1e-8); } } } }
  // l'écart entre l'élève et l'exemple, par sorte d'image : directions (écart moyen par touche) et frappe
  function ecarts() { const s = [0, 1, 2, 3].map(() => ({ n: 0, d: 0, f: 0 })); for (let q = 0; q < X.length; q += 3) { const o = avant(X[q]), y = Y[q], c = s[K[q]]; c.n++; c.d += (Math.abs(o[0] - y[0]) + Math.abs(o[1] - y[1]) + Math.abs(o[2] - y[2]) + Math.abs(o[3] - y[3])) / 4; c.f += Math.abs(o[4] - y[4]); }
    return ['ancre', 'avant la frappe', 'frappe tenue', 'après la frappe'].map((nom, k) => `${nom} ${(s[k].d / s[k].n).toFixed(3)}/${(s[k].f / s[k].n).toFixed(3)}`).join(' · '); }
  const gTest = gAnc.map((g) => g + 1000000).slice(0, +process.env.TEST || 30);
  const bilan = (lab) => { const N = { theta: th, tailles: T }; let s = lab; for (const e of ['cond1', 'cond2', 'cond3', 'cond4']) { const fr = {}, r = joue(e, gTest, reseau(N), (c) => { if (c.frappe) fr[c.g + ':' + c.i] = 1; }), ok = r.filter((x) => x.ok); s += ` · ${e} ${ok.length}/${r.length} ${(ok.reduce((a, x) => a + x.t, 0) / (ok.length || 1)).toFixed(0)} im`;
      if (e === 'cond4') { const mu = r.filter((x) => x.fam === 'mur'), mo = mu.filter((x) => x.ok); s += ` (bord ${mo.length}/${mu.length} ${(mo.reduce((a, x) => a + x.t, 0) / (mo.length || 1)).toFixed(0)} im, frappe dans ${mu.filter((x) => fr[x.cle]).length})`; } else s += ` (frappe dans ${r.filter((x) => fr[x.cle]).length})`; } console.log(s); };
  console.log(`${X.length} exemples · écarts directions/frappe : ${ecarts()}`); bilan('réseau d\'origine');
  for (let tour = 0; tour <= TOURS; tour++) {
    entraine(+process.env.EPOQUES || 4, +process.env.PAS || 0.001); console.log(`tour ${tour} · ${X.length} exemples · écarts : ${ecarts()}`); bilan('   élève');
    fs.writeFileSync(out, JSON.stringify({ meta: { ...N0.meta, imite: `mur, ${tour + 1} tours, depuis ${path.basename(process.argv[3])}` }, tailles: T, theta: Array.from(th, (x) => +x.toFixed(5)) }));
    if (tour < TOURS) { const Nc = { theta: Float64Array.from(th), tailles: T }, av = X.length;   // l'élève joue, l'expert dit ce qu'il aurait fait à sa place
      joue('cond4', gMur, reseau(Nc), (c) => note(true)(c, E(c))); for (const e of ['cond1', 'cond2', 'cond3']) joue(e, gAnc.slice(0, +process.env.ANCRE_ELEVE || 30), reseau(Nc), (c) => note(false)(c, ancre(c)));
      console.log(`   + ${X.length - av} exemples tirés du jeu de l'élève`); } }
}
