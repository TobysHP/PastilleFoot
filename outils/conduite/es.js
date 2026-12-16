// Entraîne le réseau de conduite (js/conduite-reseau.js) dans l'exercice du labo, par recherche directe : pas de notes estimées.
// À chaque génération, on essaie des variantes du réseau (ses poids, un peu bougés au hasard), chacune joue les mêmes trajets, et on déplace les poids
// vers les variantes qui ont le mieux réussi. La note d'un trajet : arrivée = 2 − images / TMAX (entre 1 et 2, plus vite = mieux) ;
// sinon la part du chemin faite par le ballon vers B (entre −1 et 1), moins 0,3 si le ballon est perdu. Pour la passe : arrivée = le ballon touche la partenaire ;
// sinon la part du chemin faite au plus près de la partenaire (une passe qui frôle vaut mieux qu'une passe à côté).
// EXO peut nommer plusieurs exercices (« cond1,cond2 ») : les passages d'une génération alternent entre eux, pour qu'un palier garde les précédents.
//   node es.js entraine sortie.json     variables : MINUTES (5), EXO (cond1), POP (32 paires), PASSAGES (2 par variante, 8 trajets chacun), SIGMA (0.1), PAS (0.03),
//                                       SANS_VUE (1 : le réseau ne voit pas la défenseuse du palier 5, mesure de contrôle), ECHEC (0 : points retirés à un trajet manqué, pour faire passer la fiabilité avant la vitesse), COUCHES (32,32), GRAINE (1), DEPART (poids de départ), COEURS, TMAX (400 à l'entraînement)
//   MUR_OBLIGE=1 (à l'entraînement) : face à un bord (cond4), une arrivée ne compte que si elle a frappé le ballon et qu'il a touché le mur avant d'arriver ;
//                                       sinon l'arrivée vaut 0,95, moins que n'importe quelle arrivée par le mur. Idée de Pierre (13 décembre, 19 h 17) : un tour
//                                       où elle est obligée de jouer avec le mur, pour que ce jeu ne soit pas abandonné tant qu'il est maladroit ; le tour suivant est libre.
//   Au palier 6 de la passe (passe6), MUR_OBLIGE=1 vaut aussi : une passe reçue ne compte pleinement que si le ballon a touché le mur après une frappe ;
//   MUR_BONUS=x y ajoute x points à une passe reçue par le mur (14 décembre). À retirer ensuite pour un tour libre.
//   UNTEMPS_BONUS=x (15 décembre) : aux paliers de passe en réception, x points de plus pour une passe reçue en une seule frappe, donnée dès le contact
//   (au plus UNTEMPS_T images au contact avant la frappe, 6 par défaut) : la passe en un temps que le TAS a trouvée.
//   MUR_OBLIGE=2 : la passe au mur de Pierre (13 décembre, 21 h 30). Face à un bord, l'arrivée ne compte pleinement que si, après sa frappe contre le mur,
//                                       elle ne retouche pas le ballon avant qu'il ait fait au moins un tiers du chemin vers B (elle court vers B et le reçoit
//                                       dans sa course). Sinon l'arrivée vaut de 0,6 (sans le mur) à 0,95 (presque un tiers) : plus le ballon va loin seul, mieux c'est.
//   node es.js mesure poids.json [N=100] [S0=1000000]    → arrivées, ballons perdus, images, par angle (N passages de 8 trajets, jamais vus)
//   node es.js elargit src.json dst.json   → le même réseau avec des couches plus larges (COUCHES=64,64) : les neurones ajoutés ne pèsent rien au départ, il joue donc exactement pareil
//   CONF=calcul/passe.json : le fichier de commande lu par « job » et « bilan » (par défaut calcul/conduite.json) ; les deux gestes ont chacun le leur pour tourner en même temps
//   node es.js bilan                    → sur GitHub : mesure chaque réseau de calcul/out sur les graines 5 000 000+, garde le meilleur dans calcul/resultats/<nom>/
//   TAS_DEPART=calcul/tas/departs-passe.json.gz (16 décembre, marche 1) : un exercice écrit « passe4@tas » dans EXO se joue sur les parcours du fichier
//   (outils/conduite/tas-departs.js) : dans les situations où le TAS passe en une frappe, le TAS joue le début du trajet et le réseau prend la suite « recul » images
//   avant la frappe. Le recul part de RECUL0 (0 : il n'a plus qu'à frapper) et grandit de RECUL_PAS (4) chaque fois que, au suivi, au moins RECUL_SEUIL (0.4) de ces
//   passes sont reçues au plus RECUL_MARGE (15) images après le temps du TAS (RECUL_MARGE=-1 : reçues en une seule frappe, la règle du premier tour, trop dure) ; TAS_MIN=3 ne garde que les parcours qui ont au moins 3 de ces situations ; au-delà de l'image de frappe, le réseau joue tout le trajet. Le dernier réseau est aussi gardé (poids-<nom>-dernier.json).
// Graines : entraînement sous 1 000 000, suivi 1 000 000, bilan 5 000 000.
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const path = require('path'), fs = require('fs'), os = require('os'); global.window = global;
const LAB = process.env.LAB || path.resolve(__dirname, '../..');
for (const f of ['engine', 'profiles', 'coach', 'valeur', 'ai', 'gestes', 'drills', 'drills2', 'drills3', 'decision', 'drills4', 'conduite-reseau', 'passe-reseau']) require(LAB + '/js/' + f + '.js');
PF.engine.setField(2);
const exoConf = () => { try { return JSON.parse(fs.readFileSync(path.resolve(__dirname, '../..', process.env.CONF || 'calcul/conduite.json'), 'utf8')).exo; } catch (e) { return null; } };
const EXOR = (process.env.EXO || (process.argv[2] === 'bilan' && exoConf()) || 'cond1').split(','), EXOS = EXOR.map((e) => e.replace(/@tas$/, '')), PASSE = /^passe/.test(EXOS[0]);   // au bilan, le geste est celui du fichier de commande (sans cela, un réseau de passe était mesuré avec les yeux de la conduite : 0 partout au bilan passe1-1)   // le geste entraîné : la passe (exercices passe1…) ou la conduite (cond1…) ; on ne mélange pas les deux
const P = PF.profiles, DR = PF.drills, C = PASSE ? PF.passe : PF.conduite, CONF = path.resolve(__dirname, '../..', process.env.CONF || 'calcul/conduite.json'), EXO = EXOS.join(' + '), CT = DR.DRILLS[EXOS[0]].CT, H = Math.hypot; for (const e of EXOS) DR.DRILLS[e].after = 1;
const TASD = process.env.TAS_DEPART ? JSON.parse(require('zlib').gunzipSync(fs.readFileSync(path.resolve(__dirname, '../..', process.env.TAS_DEPART)))).exos : null, TASG = {}; if (TASD) for (const e of Object.keys(TASD)) TASG[e] = Object.keys(TASD[e]).map(Number).filter((g) => Object.keys(TASD[e][g]).length >= (+process.env.TAS_MIN || 1)).sort((a, b) => a - b);
let RECUL = +process.env.RECUL0 || 0;   // images laissées au réseau avant la frappe du TAS, dans les passages « @tas »
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const gauss = (R) => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(6.283185307 * R());
const prof = () => { const pr = { name: 'T', poste: '', attr: {} }; for (const a of P.ATTRS) pr.attr[a.k] = 50; P.setOverall(pr, 100); return pr; };
// un passage de l'exercice (8 trajets) joué par le réseau th ; renvoie les trajets avec leur note
function passage(th, T, graine, exo, tas) {
  const DEP = tas && TASD && TASD[exo] ? TASD[exo][graine] || null : null; Math.random = mulberry(graine + 17); const d = DR.create(exo, prof(), graine * 7919, {}), m = d.m, p = m.players[0], b = m.ball, out = [], OBL = +process.env.MUR_OBLIGE || 0, rb = b.r || 10; let n = 0, garde = 0, dB = 0, d0 = null, dMin = 1e9, frappe = false, mur = false, tMur = 0, fait = null, img = 0, nf = 0, verrou = false, tc = 0;   // nf : nombre de frappes du trajet ; tc : images passées au contact du ballon avant la première frappe
  while (!d.done && garde++ < 8 * (CT.TMAX + 5)) {
    if (d.phase === 'play') { const dp = DEP && DEP[d.rep]; d.impose = dp && img < dp.k - RECUL ? dp.seq[img] : C.touchesAvec(th, T, m, p, PASSE ? d.part : d.B, (d.L.sits[d.rep] || {}).def && !process.env.SANS_VUE ? d.adv : null); dB = H(b.x - d.B.x, b.y - d.B.y); if (d0 === null) d0 = dB; if (dB < dMin) dMin = dB; } else d.impose = CT.ZERO;
    DR.tick(d);
    if (d.phase === 'play') { img++; if (p.lock && !verrou) nf++; verrou = !!p.lock; if (!nf && H(b.x - p.x, b.y - p.y) <= 25.7) tc++; if (p.lock) frappe = true; if (frappe && !mur && (Math.abs(b.y) >= PF.F.H - rb - 0.01 || Math.abs(b.x) >= PF.F.W - rb - 0.01)) { mur = true; tMur = img; }
      if (mur && fait === null && img > tMur + 2 && d0 && H(b.x - p.x, b.y - p.y) <= 25.7) fait = (d0 - H(b.x - d.B.x, b.y - d.B.y)) / d0; }   // la part du chemin faite par le ballon quand elle le retouche après le mur   // elle a frappé, puis le ballon a touché un bord
    if (d.results.length > n) { const r = d.results[n++], fin = r.ok ? 0 : H(b.x - d.B.x, b.y - d.B.y), prog = PASSE ? Math.max(0, Math.min(1, (d0 - dMin) / d0)) : Math.max(-1, Math.min(1, (d0 - Math.min(fin, dB + 6)) / d0)); d0 = null; dMin = 1e9;   // passe manquée : on compte le plus près que le ballon est passé de la partenaire   // d0 : distance du ballon à B au départ du trajet
      const libre = mur ? (fait === null ? 1 : fait) : -1, pleine = OBL === 2 ? libre >= 1 / 3 : mur;   // libre : part du chemin faite par le ballon seul après le mur (1 : elle ne l'a retouché qu'à l'arrivée ; −1 : pas de mur)
      out.push({ ...r, exo, parMur: mur, libre, dep: DEP && DEP[n - 1] ? DEP[n - 1].t : 0, une: nf === 1, unTemps: nf === 1 && tc <= (+process.env.UNTEMPS_T || 6), note: r.ok ? (OBL && (r.fam === 'mur' || (PASSE && (d.L.sits[n - 1] || {}).mur)) && !pleine ? (OBL === 2 ? 0.6 + 0.35 * Math.max(0, Math.min(1, libre * 3)) : 0.95) : 2 - r.t / CT.TMAX + (PASSE && mur && (d.L.sits[n - 1] || {}).mur ? (+process.env.MUR_BONUS || 0) : 0) + (PASSE && (d.L.sits[n - 1] || {}).bal && nf === 1 && tc <= (+process.env.UNTEMPS_T || 6) ? (+process.env.UNTEMPS_BONUS || 0) : 0)) : prog - (r.lost ? 0.3 : 0) - (+process.env.ECHEC || 0) }); frappe = false; mur = false; tMur = 0; fait = null; img = 0; nf = 0; verrou = false; tc = 0; }
  }
  return out;
}
const note = (th, T, graines) => { let s = 0, n = 0; graines.forEach((g, i) => { const j = i % EXOS.length, e = EXOS[j], tas = EXOR[j] !== e && TASG[e]; for (const r of passage(th, T, tas ? TASG[e][g % TASG[e].length] : g, e, !!tas)) { s += r.note; n++; } }); return s / n; };
function bruit(n, graine) { const R = mulberry(graine), e = new Float64Array(n); for (let i = 0; i < n; i++) e[i] = gauss(R); return e; }
function mesure(th, T, N, S0, exo) { const rows = []; for (let g = S0 + 1; g <= S0 + N; g++) rows.push(...passage(th, T, g, exo || EXOS[(g - S0 - 1) % EXOS.length])); const ok = rows.filter((r) => r.ok);
  return { rows, n: rows.length, ok: ok.length, perdus: rows.filter((r) => r.lost).length, images: ok.length ? ok.reduce((s, r) => s + r.t, 0) / ok.length : NaN, rapport: ok.length ? ok.reduce((s, r) => s + r.t / ((r.ref || r.D) / CT.VMAX), 0) / ok.length : NaN, note: rows.reduce((s, r) => s + r.note, 0) / rows.length }; }
const ligne = (M) => `${M.ok} ${PASSE ? 'passes reçues' : 'arrivées'} sur ${M.n} (${(100 * M.ok / M.n).toFixed(1)} %) · ${M.perdus} ballons perdus · ${M.n - M.ok - M.perdus} hors temps` + (M.ok ? ` · ${M.images.toFixed(0)} images en moyenne quand elle arrive, soit ${M.rapport.toFixed(1)} fois ${PASSE ? 'le vol du ballon seul' : 'une course sans ballon'}` : '');

if (!isMainThread) {                                         // un ouvrier : il note les variantes qu'on lui donne
  const { T, sigma } = workerData; CT.TMAX = workerData.tmax;
  parentPort.on('message', ({ th, ks, gen, graines, recul }) => { RECUL = recul || 0; const n = th.length, res = [];
    for (const k of ks) { const e = bruit(n, gen * 100003 + k * 7 + 1), a = new Float64Array(n), c = new Float64Array(n); for (let i = 0; i < n; i++) { a[i] = th[i] + sigma * e[i]; c[i] = th[i] - sigma * e[i]; } res.push([k, note(a, T, graines), note(c, T, graines)]); }
    parentPort.postMessage(res); });
} else if (process.argv[2] === 'entraine') {
  const out = process.argv[3], MIN = +process.env.MINUTES || 5, POP = +process.env.POP || 32, NP = +process.env.PASSAGES || 2 * EXOS.length, sigma = +process.env.SIGMA || 0.1, pas = +process.env.PAS || 0.03, G0 = +process.env.GRAINE || 1;
  const T = [C.NI, ...(process.env.COUCHES || '32,32').split(',').map(Number), C.NO], n = C.nPoids(T), tmax = +process.env.TMAX || 400, NC = +process.env.COEURS || Math.max(1, os.cpus().length);
  let th = new Float64Array(n); const R = mulberry(G0 * 9973);
  if (process.env.DEPART) th = Float64Array.from(JSON.parse(fs.readFileSync(process.env.DEPART, 'utf8')).theta);
  else { let o = 0; for (let l = 1; l < T.length; l++) for (let j = 0; j < T[l]; j++) { for (let i = 0; i < T[l - 1]; i++) th[o + i] = gauss(R) / Math.sqrt(T[l - 1]); th[o + T[l - 1]] = l === T.length - 1 && j === 4 && !PASSE ? -2 : 0; o += T[l - 1] + 1; } }   // en conduite, au départ, elle ne frappe pas ; en passe, la frappe part à mi-chemin
  const W = []; for (let i = 0; i < NC; i++) W.push(new Worker(__filename, { workerData: { T, sigma, tmax } }));
  const lance = (w, msg) => new Promise((ok) => { w.once('message', ok); w.postMessage(msg); });
  const mA = new Float64Array(n), vA = new Float64Array(n), t0 = Date.now(), suivi = [], reculs = [], EXOU = [...new Set(EXOS)]; let gen = 0, best = { note: -9 };
  const sauve = () => fs.writeFileSync(out, JSON.stringify({ meta: { date: new Date().toISOString().slice(0, 16), exo: EXO, generations: gen, minutes: +((Date.now() - t0) / 60000).toFixed(1), pop: POP, sigma, pas, graine: G0, suivi: best.txt, recul: RECUL, reculs }, tailles: T, theta: Array.from(best.th, (x) => +x.toFixed(5)), courbe: suivi })), dernier = () => { if (TASD) fs.writeFileSync(out.replace(/\.json$/, '') + '-dernier.json', JSON.stringify({ meta: { date: new Date().toISOString().slice(0, 16), exo: EXO, generations: gen, pop: POP, sigma, pas, graine: G0, recul: RECUL, reculs, dernier: true }, tailles: T, theta: Array.from(th, (x) => +x.toFixed(5)) })); };
  (async () => {
    console.log(`réseau ${T.join(' → ')} · ${n} poids · ${POP} paires de variantes × ${NP * 8} trajets par génération · ${NC} cœurs · ${MIN} minutes`);
    while ((Date.now() - t0) / 60000 < MIN) {
      const graines = []; for (let i = 0; i < NP; i++) graines.push(1 + ((G0 * 7919 + gen * NP + i) % 900000));
      const lots = W.map(() => []); for (let k = 0; k < POP; k++) lots[k % NC].push(k);
      const res = (await Promise.all(W.map((w, i) => lance(w, { th, ks: lots[i], gen: gen + G0 * 1000003, graines, recul: RECUL })))).flat();
      // rang de chaque note parmi toutes (de −0,5 à 0,5), puis déplacement des poids vers les variantes les mieux classées
      const tous = []; for (const [k, a, c] of res) { tous.push([a, k, 1]); tous.push([c, k, -1]); } tous.sort((x, y) => x[0] - y[0]);
      const g = new Float64Array(n); tous.forEach(([, k, sg], r) => { const u = r / (tous.length - 1) - 0.5, e = bruit(n, (gen + G0 * 1000003) * 100003 + k * 7 + 1); for (let i = 0; i < n; i++) g[i] += sg * u * e[i]; });
      gen++; for (let i = 0; i < n; i++) { const gi = g[i] / (POP * sigma); mA[i] = 0.9 * mA[i] + 0.1 * gi; vA[i] = 0.999 * vA[i] + 0.001 * gi * gi; th[i] += pas * (mA[i] / (1 - Math.pow(0.9, gen))) / (Math.sqrt(vA[i] / (1 - Math.pow(0.999, gen))) + 1e-8); }
      if (gen % 10 === 0 || gen === 1) { CT.TMAX = 600; const M = mesure(th, T, 12 * EXOU.length, 1000000); let txtR = '';
        if (TASD && EXOR.some((e) => /@tas$/.test(e))) { const rows = []; for (const e of EXOU) if (TASG[e] && EXOR.includes(e + '@tas')) for (let q = 0; q < 16; q++) rows.push(...passage(th, T, TASG[e][(q * 53 + 7) % TASG[e].length], e, true)); const dp = rows.filter((r) => r.dep), MG = process.env.RECUL_MARGE === undefined ? 15 : +process.env.RECUL_MARGE, u = dp.filter((r) => r.ok && (MG < 0 ? r.une : r.t <= r.dep + MG)).length, u1 = dp.filter((r) => r.ok && r.une).length;
          txtR = ` · départs TAS, recul ${RECUL} : ${u} passes dans le temps du TAS sur ${dp.length} (${u1} en une frappe)`; if (dp.length && u / dp.length >= (+process.env.RECUL_SEUIL || 0.4) && RECUL < 400) { RECUL += +process.env.RECUL_PAS || 4; txtR += ` → recul ${RECUL}`; } reculs.push([gen, RECUL, u, dp.length, u1]); }
        CT.TMAX = tmax; suivi.push([gen, +((Date.now() - t0) / 60000).toFixed(2), M.ok, M.perdus, +(M.images || 0).toFixed(0)]);
        if (M.note > best.note) { best = { note: M.note, th: Float64Array.from(th), txt: ligne(M) }; sauve(); } if (gen % 50 === 0) dernier();
        console.log(`génération ${gen} · ${((Date.now() - t0) / 60000).toFixed(1)} min · note moyenne des variantes ${(res.reduce((s, r) => s + r[1] + r[2], 0) / (2 * res.length)).toFixed(3)} · suivi (trajets jamais vus) : ${ligne(M)}${txtR}`); }
    }
    if (!best.th) best = { th, txt: '' }; sauve(); dernier(); console.log(`fini : ${gen} générations · meilleur au suivi : ${best.txt} → ${out}`); for (const w of W) w.terminate();
  })();
} else if (process.argv[2] === 'elargit') {
  const D = JSON.parse(fs.readFileSync(process.argv[3], 'utf8')), A = D.tailles, T = [C.NI, ...(process.env.COUCHES || '64,64').split(',').map(Number), C.NO], R = mulberry(4242), th = [];
  if (A.length !== T.length || T.some((x, l) => x < A[l])) throw new Error('élargir : même nombre de couches, et des couches au moins aussi larges');
  let oa = 0; for (let l = 1; l < T.length; l++) { for (let j = 0; j < T[l]; j++) { const base = oa + j * (A[l - 1] + 1);
      for (let i = 0; i < T[l - 1]; i++) th.push(j < A[l] ? (i < A[l - 1] ? D.theta[base + i] : 0) : +(gauss(R) / Math.sqrt(T[l - 1])).toFixed(5));   // ancien neurone : il ignore les nouveaux ; nouveau neurone : poids d'entrée au hasard
      th.push(j < A[l] ? D.theta[base + A[l - 1]] : 0); } oa += A[l] * (A[l - 1] + 1); }
  fs.writeFileSync(process.argv[4], JSON.stringify({ meta: { ...D.meta, elargi: A.join(',') + ' → ' + T.join(',') }, tailles: T, theta: th })); console.log('écrit', process.argv[4], th.length, 'poids');
} else if (process.argv[2] === 'mesure') {
  const N = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
  for (const exo of EXOS) { const M = mesure(N.theta, N.tailles, +process.argv[4] || 100, +process.argv[5] || 1000000, exo);
  console.log(`${exo} · ${ligne(M)}`);
  for (const fam of ['mur', 'coin', 'retour']) { const c = M.rows.filter((r) => r.fam === fam), o = c.filter((r) => r.ok); if (c.length) console.log(`   ${fam === 'coin' ? 'dans un coin  ' : fam === 'retour' ? 'après la frappe de l\'exercice' : 'face à un bord'} : ${o.length} arrivées sur ${c.length} · ${c.filter((r) => r.lost).length} ballons perdus` + (o.length ? ` · ${(o.reduce((s, r) => s + r.t, 0) / o.length).toFixed(0)} images` : '') + ` · jeu avec le mur dans ${c.filter((r) => r.parMur).length} trajets, dont ${c.filter((r) => r.libre >= 1 / 3).length} en passe au mur (ballon seul sur au moins un tiers du chemin)` + (o.some((r) => r.parMur) ? ` (${(o.filter((r) => r.parMur).reduce((s, r) => s + r.t, 0) / o.filter((r) => r.parMur).length).toFixed(0)} images)` : '')); }
  for (const a of CT.ANG) { const c = M.rows.filter((r) => r.ang === a), o = c.filter((r) => r.ok); if (c.length) console.log(`   ${PASSE ? 'partenaire' : 'B'} à ${String(a).padStart(3)}° : ${String(o.length).padStart(3)} ${PASSE ? 'reçues' : 'arrivées'} sur ${String(c.length).padStart(3)}` + (o.length ? ` · ${(o.reduce((s, r) => s + r.t, 0) / o.length).toFixed(0)} images, ${(o.reduce((s, r) => s + r.t / ((r.ref || r.D) / CT.VMAX), 0) / o.length).toFixed(1)} fois ${PASSE ? 'le vol du ballon seul' : 'une course sans ballon'}` : '')); } }
} else if (process.argv[2] === 'bilan') {
  const D = JSON.parse(fs.readFileSync(CONF, 'utf8')), dir = path.resolve(__dirname, '../../calcul/out'), res = path.resolve(__dirname, '../../calcul/resultats', D.nom); fs.mkdirSync(res, { recursive: true });
  const EX = (D.exo || 'cond1').split(',');
  const L = fs.readdirSync(dir).filter((f) => /^poids-.*\.json$/.test(f)).map((f) => { const N = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), Ms = EX.map((e) => mesure(N.theta, N.tailles, 100, 5000000, e)); fs.copyFileSync(path.join(dir, f), path.join(res, f)); return { nom: f.replace(/^poids-|\.json$/g, ''), N, Ms, note: Ms.reduce((s, M) => s + M.note, 0) }; }).sort((a, b) => b.note - a.note);
  let md = `# Conduite apprise · entraînement « ${D.nom} »\n\nExercices ${EX.join(' + ')}, ${D.minutes} minutes par variante. Mesure : 800 trajets jamais vus par exercice (graines 5 000 001 à 5 000 100). Pour chaque exercice : arrivées sur 800 · ballons perdus · images quand elle arrive · fois une course sans ballon.\n\n| Variante | Générations | ${EX.join(' | ')} | Face à un bord : arrivées · images · trajets joués avec le mur · dont passes au mur |\n|---|---|${EX.map(() => '---|').join('')}---|\n`;
  for (const { nom, N, Ms } of L) md += `| ${nom} | ${N.meta.generations} | ${Ms.map((M) => `${M.ok} · ${M.perdus} · ${M.ok ? M.images.toFixed(0) : '–'} · ${M.ok ? M.rapport.toFixed(1) : '–'}`).join(' | ')} | ${(() => { const i = EX.indexOf('cond4'); if (i < 0) return '–'; const c = Ms[i].rows.filter((r) => r.fam === 'mur'), o = c.filter((r) => r.ok); return `${o.length} sur ${c.length} · ${o.length ? (o.reduce((s, r) => s + r.t, 0) / o.length).toFixed(0) : '–'} · ${c.filter((r) => r.parMur).length} · ${c.filter((r) => r.libre >= 1 / 3).length}`; })()} |\n`;
  if (L.length) { fs.copyFileSync(path.join(res, 'poids-' + L[0].nom + '.json'), path.join(res, 'meilleur.json')); md += `\nMeilleur : ${L[0].nom}.\n`; }
  fs.writeFileSync(path.join(res, 'bilan.md'), md); console.log(md);
} else if (process.argv[2] === 'job') {                       // sur GitHub : la variante n° i de calcul/conduite.json
  const D = JSON.parse(fs.readFileSync(CONF, 'utf8')), v = D.variantes[+process.argv[3] - 1]; if (!v) { console.log('pas de variante n°', process.argv[3]); process.exit(0); }
  const dir = path.resolve(__dirname, '../../calcul/out'); fs.mkdirSync(dir, { recursive: true });
  const r = require('child_process').spawnSync(process.execPath, [__filename, 'entraine', path.join(dir, 'poids-' + v.nom + '.json')], { stdio: 'inherit', env: { ...process.env, MINUTES: String(D.minutes), EXO: D.exo || 'cond1', ...(v.env || {}) } }); process.exit(r.status || 0);
}
