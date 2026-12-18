/* PPO pour les gestes appris (plan du 17 décembre 2026, jalon « outil vérifié »).
   Même réseau que le labo (js/conduite-reseau.js ou js/passe-reseau.js : entrées, symétrie, sorties sigmoïdes), mais appris par gradient,
   avec une récompense à chaque image au lieu d'une note par essai (outils/conduite/es.js).
   - La joueuse tire ses cinq touches autour de la préférence du réseau : touche = sigmoïde(z + bruit), z = sortie du réseau avant la sigmoïde.
     Au labo et à la mesure, pas de bruit : touche = sigmoïde(z), exactement ce que joue js/conduite-reseau.js. Le fichier de poids a le même format.
   - Récompense : l'avancée du ballon vers la cible et, pour une part APPROCHE, du joueur vers le ballon (px ÷ PROG), moins TEMPS par image, + GAIN à l'arrivée, − ECHEC si l'essai est manqué.
   - Un second réseau (le critique) estime ce qui reste à gagner ; avantage GAE, mise à jour PPO (rapport borné à ±CLIP), Adam.
   Usage : EXO=cond1 MINUTES=60 node outils/conduite/ppo.js entraine sortie.json     (DEPART=poids.json pour repartir d'un réseau)
           EXO=cond1 node outils/conduite/ppo.js mesure poids.json [N]              (N graines à partir de 5 000 001)
           node outils/conduite/ppo.js job K | bilan                                (GitHub, fichier de commande CONF, par défaut calcul/ppo.json) */
const path = require('path'), fs = require('fs'); global.window = global;
const LAB = process.env.LAB || path.resolve(__dirname, '../..');
for (const f of ['engine', 'profiles', 'coach', 'valeur', 'ai', 'gestes', 'drills', 'drills2', 'drills3', 'decision', 'drills4', 'conduite-reseau', 'passe-reseau', 'tir-reseau']) require(LAB + '/js/' + f + '.js');
const E = process.env, CONF = path.resolve(__dirname, '../..', E.CONF || 'calcul/ppo.json');
const conf = () => { try { return JSON.parse(fs.readFileSync(CONF, 'utf8')); } catch (e) { return null; } };
const EXOS = (E.EXO || (conf() || {}).exo || 'cond1').split(','), TIR = /^tir/.test(EXOS[0]), PASSE = /^passe/.test(EXOS[0]), EXOU = [...new Set(EXOS)];
const P = PF.profiles, DR = PF.drills, C = TIR ? PF.tir : PASSE ? PF.passe : PF.conduite, CT = DR.DRILLS[EXOS[0]].CT, H = Math.hypot; for (const e of EXOU) DR.DRILLS[e].after = 1;
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const prof = () => { const pr = { name: 'T', poste: '', attr: {} }; for (const a of P.ATTRS) pr.attr[a.k] = 50; P.setOverall(pr, 100); return pr; };
const num = (k, d) => (E[k] === undefined || E[k] === '' ? d : +E[k]);
const PROG = num('PROG', 50), TEMPS = num('TEMPS', 0.02), GAIN = num('GAIN', 2), ECHEC = num('ECHEC', 5), APPROCHE = num('APPROCHE', 0.3), GAMMA = num('GAMMA', 0.995), LAMBDA = num('LAMBDA', 0.95);

// ---- un réseau à couches tanh, sortie linéaire ; poids rangés comme dans le labo (par neurone : ses poids, puis son biais)
function Net(T, th) { this.T = T; this.n = C.nPoids(T); this.th = th || new Float64Array(this.n); this.g = new Float64Array(this.n); this.a = T.map((k) => new Float64Array(k)); this.d = T.map((k) => new Float64Array(k)); this.m = new Float64Array(this.n); this.v = new Float64Array(this.n); this.t = 0; }
Net.prototype.init = function (R, der) { const T = this.T; let o = 0; for (let l = 1; l < T.length; l++) { const k = T[l - 1], s = (l === T.length - 1 ? der : 1) / Math.sqrt(k); for (let j = 0; j < T[l]; j++) { for (let i = 0; i < k; i++) this.th[o + i] = s * Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(6.283185307 * R()); this.th[o + k] = 0; o += k + 1; } } };
Net.prototype.av = function (x) { const T = this.T, th = this.th, a = this.a; a[0].set(x); let o = 0; for (let l = 1; l < T.length; l++) { const n = T[l], k = T[l - 1], xi = a[l - 1], y = a[l], der = l === T.length - 1; for (let j = 0; j < n; j++) { let s = th[o + k]; for (let i = 0; i < k; i++) s += th[o + i] * xi[i]; o += k + 1; y[j] = der ? s : Math.tanh(s); } } return a[T.length - 1]; };
Net.prototype.ar = function (dz) { const T = this.T, th = this.th, g = this.g, a = this.a, d = this.d, L = T.length - 1; d[L].set(dz); let o = this.n; for (let l = L; l >= 1; l--) { const n = T[l], k = T[l - 1], xi = a[l - 1], dl = d[l], dp = d[l - 1]; o -= n * (k + 1); if (l > 1) dp.fill(0); for (let j = 0; j < n; j++) { const q = dl[j]; if (q === 0) continue; const b = o + j * (k + 1); for (let i = 0; i < k; i++) g[b + i] += q * xi[i]; g[b + k] += q; if (l > 1) for (let i = 0; i < k; i++) dp[i] += q * th[b + i]; } if (l > 1) for (let i = 0; i < k; i++) dp[i] *= 1 - xi[i] * xi[i]; } };
Net.prototype.adam = function (lr, nb) { this.t++; const g = this.g, m = this.m, v = this.v, th = this.th; let nn = 0; for (let i = 0; i < this.n; i++) { g[i] /= nb; nn += g[i] * g[i]; } const c = Math.min(1, 0.5 / (Math.sqrt(nn) + 1e-12)), c1 = 1 - Math.pow(0.9, this.t), c2 = 1 - Math.pow(0.999, this.t); for (let i = 0; i < this.n; i++) { const gi = g[i] * c; m[i] = 0.9 * m[i] + 0.1 * gi; v[i] = 0.999 * v[i] + 0.001 * gi * gi; th[i] -= lr * (m[i] / c1) / (Math.sqrt(v[i] / c2) + 1e-8); g[i] = 0; } };
const sig = (s) => 1 / (1 + Math.exp(-s));
// les touches du jeu à partir des cinq sorties, la situation retournée dans l'autre sens (comme touchesAvec du labo)
function retourne(u, o) { let Ht = o[0], Bs = o[1], G = o[2], D = o[3]; if (u.sw) { const h = Ht, b = Bs; Ht = G; Bs = D; G = h; D = b; } if (u.sx < 0) { const t = G; G = D; D = t; } if (u.sy < 0) { const t = Ht; Ht = Bs; Bs = t; } return [Ht, Bs, G, D, o[4]]; }

// ---- le jeu : un exercice du labo, joué image par image
function Jeu(g0) { this.g = g0; this.k = 0; this.d = null; this.n = 0; this.img = 0; this.neuf(); }
Jeu.prototype.neuf = function () { const exo = EXOS[this.k % EXOS.length]; this.k++; this.g++; Math.random = mulberry(this.g + 17); this.d = DR.create(exo, prof(), this.g * 7919, {}); this.exo = exo; this.n = 0; this.img = 0; this.avance(); };
Jeu.prototype.avance = function () { let garde = 0; while (true) { const d = this.d; if (d.done) { this.neuf(); return; } if (d.phase === 'play') return; d.impose = CT.ZERO; DR.tick(d); if (d.results.length > this.n) this.n = d.results.length; if (garde++ > 5000) { this.neuf(); return; } } };
Jeu.prototype.cible = function () { return PASSE ? this.d.part : this.d.B; };
Jeu.prototype.vue = function () { const d = this.d; return C.vue(d.m, d.m.players[0], this.cible(), (d.L.sits[d.rep] || {}).def ? d.adv : null); };
// distance qui sert à la récompense : ballon → cible, plus APPROCHE fois ce qui sépare le joueur du ballon au-delà du contact (sans cela, en passe, il s'éloignait du ballon sans rien y perdre : ppo-passe-1)
Jeu.prototype.dist = function () { const d = this.d, b = d.m.ball, p = d.m.players[0], c = this.cible(); return H(b.x - c.x, b.y - c.y) + APPROCHE * Math.max(0, H(b.x - p.x, b.y - p.y) - 26); };
// joue une image avec ces touches ; renvoie { r, fin, res }
Jeu.prototype.pas = function (touches) { const d = this.d, d0 = this.dist(); d.impose = touches; DR.tick(d); this.img++;
  if (d.results.length > this.n) { const res = d.results[this.n]; this.n = d.results.length; const tard = !res.ok && this.img >= CT.TMAX - 2, r = -TEMPS + (res.ok ? GAIN : tard ? 0 : -ECHEC); this.img = 0; this.avance(); return { r, fin: true, res, exo: this.exo }; }
  if (d.phase !== 'play') { this.avance(); return { r: -TEMPS, fin: true, res: null }; }
  return { r: (d0 - this.dist()) / PROG - TEMPS, fin: false, res: null }; };

// ---- mesure sans bruit, sur des graines jamais vues : par exercice, réussites et images
function mesure(th, T, N, S0) { const pi = new Net(T, th), out = {};
  for (const exo of EXOU) { let ok = 0, n = 0, t = 0, perdus = 0; for (let g = S0 + 1; g <= S0 + N; g++) { Math.random = mulberry(g + 17); const d = DR.create(exo, prof(), g * 7919, {}), m = d.m, p = m.players[0]; let garde = 0;
      while (!d.done && garde++ < 8 * (CT.TMAX + 5)) { if (d.phase === 'play') { const u = C.vue(m, p, PASSE ? d.part : d.B, (d.L.sits[d.rep] || {}).def ? d.adv : null), z = pi.av(u.x); d.impose = retourne(u, [sig(z[0]), sig(z[1]), sig(z[2]), sig(z[3]), sig(z[4])]); } else d.impose = CT.ZERO; DR.tick(d); }
      for (const r of d.results) { n++; if (r.ok) { ok++; t += r.t; } else if (r.lost) perdus++; } }
    out[exo] = { n, ok, pct: 100 * ok / n, images: ok ? t / ok : 0, perdus }; }
  return out; }
const texte = (M) => EXOU.map((e) => `${e} ${M[e].pct.toFixed(1)} % · ${M[e].images.toFixed(0)} images`).join(' | ');
const sauve = (f, T, th, meta) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify({ tailles: T, theta: Array.from(th, (x) => +x.toFixed(6)), meta })); };

function entraine(out) {
  const MIN = num('MINUTES', 5), NPAS = num('NPAS', 16384), EPOQUES = num('EPOQUES', 4), LOT = num('LOT', 1024), LR = num('LR', 1e-3), CLIP = num('CLIP', 0.2), ENT = num('ENT', 0.001), G0 = num('GRAINE', 1), NJ = num('JEUX', 16), SMIN = num('SIGMA_MIN', -2.5), CHAUFFE = num('CHAUFFE', E.DEPART ? 20 : 0);   // CHAUFFE : premiers tours où seul le critique apprend (départ d'un réseau déjà bon)
  const T = [C.NI, ...(E.COUCHES || '64,64').split(',').map(Number), C.NO], TV = [C.NI, ...(E.COUCHES_V || '64,64').split(',').map(Number), 1], R = mulberry(G0 * 977 + 3), NO = C.NO, NI = C.NI;
  const pi = new Net(T), vf = new Net(TV); pi.init(R, 0.01); vf.init(R, 1);
  pi.th[pi.n - 1] = num('BIAIS_FRAPPE', -3);   // au départ elle ne frappe presque pas : une frappe à chaque contact envoie le ballon au loin et finit l'essai
  if (E.DEPART) pi.th.set(JSON.parse(fs.readFileSync(E.DEPART, 'utf8')).theta);
  const ls = new Float64Array(NO).fill(num('SIGMA0', 0.3)), lsg = new Float64Array(NO), lsm = new Float64Array(NO), lsv = new Float64Array(NO); let lst = 0;
  const jeux = []; for (let j = 0; j < NJ; j++) jeux.push(new Jeu(G0 * 1000003 + j * 100003));
  const X = new Float64Array(NPAS * NI), U = new Float64Array(NPAS * NO), LP = new Float64Array(NPAS), RW = new Float64Array(NPAS), VA = new Float64Array(NPAS), FIN = new Uint8Array(NPAS), JE = new Uint8Array(NPAS), AD = new Float64Array(NPAS), RT = new Float64Array(NPAS);
  const t0 = Date.now(), gauss = () => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(6.283185307 * R()), idx = Array.from({ length: NPAS }, (_, i) => i), dz = new Float64Array(NO), o5 = new Array(NO);
  let it = 0, pas = 0, meilleur = -1e9, courbe = [], fen = { n: 0, ok: 0, t: 0, ret: 0 };
  const logp = (z, u) => { let s = 0; for (let k = 0; k < NO; k++) { const e = (u[k] - z[k]) / Math.exp(ls[k]); s += -0.5 * e * e - ls[k]; } return s; };
  while ((Date.now() - t0) / 60000 < MIN) {
    // 1 · jouer NPAS images, à tour de rôle sur NJ jeux
    const per = NPAS / NJ, vfin = new Float64Array(NJ);
    for (let j = 0; j < NJ; j++) { const J = jeux[j]; for (let q = 0; q < per; q++) { const i = j * per + q, u = J.vue(), z = pi.av(u.x); X.set(u.x, i * NI); for (let k = 0; k < NO; k++) { const a = z[k] + Math.exp(ls[k]) * gauss(); U[i * NO + k] = a; o5[k] = sig(a); }
        LP[i] = logp(z, U.subarray(i * NO, i * NO + NO)); VA[i] = vf.av(u.x)[0]; JE[i] = j; const s = J.pas(retourne(u, o5)); RW[i] = s.r; FIN[i] = s.fin ? 1 : 0;
        if (s.fin && s.res) { fen.n++; if (s.res.ok) { fen.ok++; fen.t += s.res.t; } else if (s.res.lost) fen.perdus = (fen.perdus || 0) + 1; } if (s.fin && s.res && E.DIAG) { fen.o = fen.o || {}; fen.o[s.res.out] = (fen.o[s.res.out] || 0) + 1; } fen.ret += s.r; }
      vfin[j] = vf.av(J.vue().x)[0]; }
    // 2 · avantages (GAE) et retours
    for (let j = 0; j < NJ; j++) { let gae = 0, vs = vfin[j]; for (let q = per - 1; q >= 0; q--) { const i = j * per + q, nf = FIN[i] ? 0 : 1, delta = RW[i] + GAMMA * vs * nf - VA[i]; gae = delta + GAMMA * LAMBDA * nf * gae; AD[i] = gae; RT[i] = gae + VA[i]; vs = VA[i]; } }
    let ma = 0, sa = 0; for (let i = 0; i < NPAS; i++) ma += AD[i]; ma /= NPAS; for (let i = 0; i < NPAS; i++) sa += (AD[i] - ma) * (AD[i] - ma); sa = Math.sqrt(sa / NPAS) + 1e-8;
    // 3 · mise à jour
    const lr = LR * (E.LR_FIXE ? 1 : Math.max(0.1, 1 - (Date.now() - t0) / 60000 / MIN));
    for (let ep = 0; ep < EPOQUES; ep++) { for (let i = NPAS - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)), t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
      for (let b = 0; b < NPAS; b += LOT) { const fin = Math.min(NPAS, b + LOT); lsg.fill(0);
        for (let q = b; q < fin; q++) { const i = idx[q], x = X.subarray(i * NI, i * NI + NI), u = U.subarray(i * NO, i * NO + NO), z = pi.av(x), A = (AD[i] - ma) / sa, rap = Math.exp(logp(z, u) - LP[i]);
          const actif = (A >= 0 && rap < 1 + CLIP) || (A < 0 && rap > 1 - CLIP), c = actif ? -A * rap : 0;
          for (let k = 0; k < NO; k++) { const s2 = Math.exp(2 * ls[k]), e = u[k] - z[k]; dz[k] = c * e / s2; lsg[k] += c * (e * e / s2 - 1) - ENT; }
          if (actif && it >= CHAUFFE) pi.ar(dz);
          const v = vf.av(x)[0]; dz[0] = v - RT[i]; vf.ar(dz.subarray(0, 1)); }
        const nb = fin - b; vf.adam(lr * 3, nb); if (it < CHAUFFE) continue; pi.adam(lr, nb); lst++; for (let k = 0; k < NO; k++) { const g = lsg[k] / nb; lsm[k] = 0.9 * lsm[k] + 0.1 * g; lsv[k] = 0.999 * lsv[k] + 0.001 * g * g; ls[k] -= lr * (lsm[k] / (1 - Math.pow(0.9, lst))) / (Math.sqrt(lsv[k] / (1 - Math.pow(0.999, lst))) + 1e-8); if (ls[k] < SMIN) ls[k] = SMIN; if (ls[k] > 1) ls[k] = 1; } } }
    it++; pas += NPAS;
    if (it % num('SUIVI', 10) === 0) { const M = mesure(pi.th, T, num('NSUIVI', 6), 4000000), sc = EXOU.reduce((s, e) => s + M[e].pct - (M[e].ok ? M[e].images : 600) / 10, 0) / EXOU.length, mn = (Date.now() - t0) / 60000;
      console.log(`${mn.toFixed(1)} min · ${it} tours · ${(pas / 1e6).toFixed(2)} M images · à l'entraînement ${fen.n ? (100 * fen.ok / fen.n).toFixed(0) : 0} % réussis, ${fen.ok ? (fen.t / fen.ok).toFixed(0) : '-'} images, ${fen.perdus || 0} perdus sur ${fen.n} · sans bruit : ${texte(M)} · bruit ${Array.from(ls, (x) => Math.exp(x).toFixed(2)).join(' ')}`);
      if (E.DIAG) console.log('   fins : ' + JSON.stringify(fen.o)); courbe.push([+mn.toFixed(1), pas, EXOU.map((e) => [+M[e].pct.toFixed(1), +M[e].images.toFixed(0)])]); fen = { n: 0, ok: 0, t: 0, ret: 0 };
      if (out) { const meta = { outil: 'ppo', exo: EXOS.join(','), minutes: +mn.toFixed(1), images: pas, courbe }; sauve(out.replace(/\.json$/, '-dernier.json'), T, pi.th, meta); if (sc > meilleur) { meilleur = sc; sauve(out, T, pi.th, meta); } } }
  }
}

// ---- distillation : un seul réseau imite les spécialistes, chacun sur son palier (imitation corrigée : l'élève joue, le spécialiste du palier dit ce qu'il aurait fait)
// PROFS="cond1:fichier,cond2:fichier,…" ; les essais tournent sur EXO ; l'élève a les couches COUCHES
function distille(out) {
  const MIN = num('MINUTES', 5), T = [C.NI, ...(E.COUCHES || '64,64').split(',').map(Number), C.NO], R = mulberry(num('GRAINE', 1) * 131 + 7), NI = C.NI, NO = C.NO, CAP = num('CAP', 2000000), NPAS = num('NPAS', 32768), NL = num('NLOTS', 1500), LOT = num('LOT', 256), LR = num('LR', 1e-3), NJ = 16, ELEVE = num('ELEVE', 1), BRUIT = num('BRUIT', 0),   // ELEVE : part des jeux menés par l'élève (les autres sont menés par le professeur, avec un bruit BRUIT sur ses sorties : il reste là où il sait jouer)
    BORNE = num('BORNE', 4), PF_FRAPPE = num('POIDS_FRAPPE', 3);   // l'élève imite la sortie du professeur avant la sigmoïde, bornée à ±BORNE : la frappe part dès 0,10, un écart de 0,05 à 0,15 doit compter (en probabilités il ne comptait presque pas : ppo-passe-4)
  const profs = {}; for (const kv of E.PROFS.split(',')) { const [e, f] = kv.split(':'), W = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../..', f), 'utf8')); profs[e] = new Net(W.tailles, Float64Array.from(W.theta)); }
  const el = new Net(T); el.init(R, 0.1); const X = new Float32Array(CAP * NI), Y = new Float32Array(CAP * NO), jeux = [], dz = new Float64Array(NO), o5 = new Array(NO), x64 = new Float64Array(NI); for (let j = 0; j < NJ; j++) jeux.push(new Jeu(num('GRAINE', 1) * 2000003 + j * 100003));
  const t0 = Date.now(); let n = 0, vus = 0, tour = 0, meilleur = -1e9;
  while ((Date.now() - t0) / 60000 < MIN) {
    for (let j = 0; j < NJ; j++) { const J = jeux[j]; for (let q = 0; q < NPAS / NJ; q++) { const u = J.vue(), zp = profs[J.exo].av(u.x), i = n < CAP ? n++ : Math.floor(R() * CAP); vus++; X.set(u.x, i * NI); for (let k = 0; k < NO; k++) Y[i * NO + k] = Math.max(-BORNE, Math.min(BORNE, zp[k]));
        if (tour === 0 || j >= NJ * ELEVE) for (let k = 0; k < NO; k++) o5[k] = sig(zp[k] + BRUIT * Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(6.283185307 * R())); else { const ze = el.av(u.x); for (let k = 0; k < NO; k++) o5[k] = sig(ze[k]); } J.pas(retourne(u, o5)); } }
    const lr = LR * Math.max(0.1, 1 - (Date.now() - t0) / 60000 / MIN); let perte = 0;
    for (let b = 0; b < NL; b++) { for (let q = 0; q < LOT; q++) { const i = Math.floor(R() * n); for (let k = 0; k < NI; k++) x64[k] = X[i * NI + k]; const z = el.av(x64); for (let k = 0; k < NO; k++) { const e = Math.max(-BORNE, Math.min(BORNE, z[k])) - Y[i * NO + k]; dz[k] = (k === NO - 1 ? PF_FRAPPE : 1) * e * (E.SIGMO ? 1 : 0.25); perte += e * e; } el.ar(dz); } el.adam(lr, LOT); }
    tour++;
    if (tour % num('SUIVI', 5) === 0) { const M = mesure(el.th, T, num('NSUIVI', 6), 4000000), sc = EXOU.reduce((s, e) => s + M[e].pct - (M[e].ok ? M[e].images : 600) / 10, 0) / EXOU.length, mn = (Date.now() - t0) / 60000;
      console.log(`distillation ${mn.toFixed(1)} min · ${tour} tours · ${(vus / 1e6).toFixed(2)} M exemples · écart ${(perte / NL / LOT / NO).toFixed(4)} · ${texte(M)}`);
      if (out) { const meta = { outil: 'distille', exo: EXOS.join(','), profs: E.PROFS, minutes: +mn.toFixed(1), exemples: vus }; sauve(out.replace(/\.json$/, '-dernier.json'), T, el.th, meta); if (sc > meilleur) { meilleur = sc; sauve(out, T, el.th, meta); } } }
  }
}

const mode = process.argv[2];
if (mode === 'entraine') entraine(process.argv[3]);
else if (mode === 'distille') distille(process.argv[3]);
else if (mode === 'mesure') { const D = JSON.parse(fs.readFileSync(process.argv[3], 'utf8')), M = mesure(Float64Array.from(D.theta), D.tailles, +process.argv[4] || 100, num('S0', 5000000)); for (const e of EXOU) console.log(`${e} : ${M[e].ok} sur ${M[e].n} (${M[e].pct.toFixed(1)} %) · ${M[e].perdus} ballons perdus · ${M[e].images.toFixed(1)} images`); }
else if (mode === 'job') { const D = conf(), v = D.variantes[+process.argv[3] - 1]; if (!v) process.exit(0); const dir = path.resolve(__dirname, '../../calcul/out');
  const cp = require('child_process'), env = { ...process.env, MINUTES: String(D.minutes), EXO: D.exo, ...(v.env || {}) }, f = path.join(dir, 'poids-' + v.nom + '.json');
  if (env.PROFS) { const fd = f.replace(/\.json$/, '-distille.json'), md = +env.MIN_DISTILLE || 60; cp.spawnSync(process.execPath, [__filename, 'distille', fd], { stdio: 'inherit', env: { ...env, MINUTES: String(md), LR: env.LR_DISTILLE || '0.001', NPAS: '32768', LOT: '256' } }); if (D.minutes - md < 5) process.exit(0); env.DEPART = fd; env.MINUTES = String(D.minutes - md); }
  const r = cp.spawnSync(process.execPath, [__filename, 'entraine', f], { stdio: 'inherit', env }); process.exit(r.status || 0); }
else if (mode === 'bilan') { const D = conf(), dir = path.resolve(__dirname, '../../calcul/out'), res = path.resolve(__dirname, '../../calcul/resultats', D.nom), L = [`# ${D.nom} (PPO, ${D.exo}, ${D.minutes} minutes)`, '', `Mesure sans bruit sur ${num('NBILAN', 100)} graines jamais vues par exercice (5 000 001+).`, '', '| Variante | ' + EXOU.join(' | ') + ' |', '|---|' + EXOU.map(() => '---|').join('')]; fs.mkdirSync(res, { recursive: true });
  for (const v of D.variantes) for (const suf of ['-distille', '', '-dernier']) { const f = path.join(dir, 'poids-' + v.nom + suf + '.json'); if (!fs.existsSync(f)) { if (suf === '') L.push(`| ${v.nom} | pas de résultat |`); continue; } const W = JSON.parse(fs.readFileSync(f, 'utf8')), M = mesure(Float64Array.from(W.theta), W.tailles, num('NBILAN', 100), 5000000); fs.copyFileSync(f, path.join(res, path.basename(f)));
    L.push(`| ${v.nom}${suf} (${((W.meta.images || W.meta.exemples) / 1e6).toFixed(1)} M) | ` + EXOU.map((e) => `${M[e].ok} sur ${M[e].n} (${M[e].pct.toFixed(1)} %) · ${M[e].images.toFixed(0)} images`).join(' | ') + ' |'); }
  fs.writeFileSync(path.join(res, 'bilan.md'), L.join('\n') + '\n'); console.log(L.join('\n')); }
else console.log('Usage : ppo.js entraine sortie.json | mesure poids.json [N] | job K | bilan');
