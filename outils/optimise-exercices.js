// Optimise les réglages natifs de conduite de balle sur les exercices (CMA-ES séparable).
// Usage : node outils/optimise-exercices.js [minutes=8] [niveau=100]
// Score à minimiser = moyenne, sur les 3 exercices, du score de l'exercice divisé par celui des réglages de départ.
// Entraînement : 6 parcours par exercice ; test : 10 autres parcours jamais vus.
global.window = global;
const path = require('path'), fs = require('fs'), DIR = path.resolve(__dirname, '..');
// Réglages de lancement modifiables sans relancer : outils/opt-env.json (mêmes noms que les variables OPT_…)
try { Object.assign(process.env, JSON.parse(fs.readFileSync(path.join(__dirname, 'opt-env.json'), 'utf8'))); } catch (e) {}
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
for (const f of ['engine', 'profiles', 'coach', 'ai', 'gestes', 'drills', 'drills2', 'drills3', 'decision', 'drills4']) require(DIR + '/js/' + f + '.js');
const P = PF.profiles, Dr = PF.drills;
const MIN = +process.argv[2] || 8, LEVEL = +process.argv[3] || 100, STATE = path.join(__dirname, process.argv[4] || 'optim-conduite.json');

// Réglages optimisés et leurs bornes
const SPACE = {
  mpcH: [10, 50], mpcSplit: [2, 15], mpcProg: [0.2, 3], mpcGap: [0, 0.5], mpcGapMax: [0, 20], mpcHit: [0, 150],
  mpcVel: [0, 300], mpcVelK: [0.002, 0.04], mpcStop: [0, 300], mpcEvery: [1, 5],
  mpcLat: [0, 3], mpcCorner: [0.001, 0.04], mpcBehind: [0, 200], mpcZone: [0, 40],
  mpcTurnRate: [0, 40], mpcLatD: [0, 100], mpcLook: [0, 160], mpcSwitch: [0, 20],
  planClear: [10, 60], planDist: [12, 60], mpcClearR: [0, 35], mpcClear: [0, 1], mpcClearP: [0, 35]
};
SPACE.protOpp = [0, 1]; SPACE.protRange = [5, 90]; SPACE.protOut = [0, 1]; SPACE.protMargin = [0, 60]; SPACE.protTouch = [0, 200];
const PASS = ['tolPass', 'instinctCos', 'precK', 'kickCarry', 'orbitPrec', 'orbitMax', 'passOrbit', 'stuckT', 'stuckS', 'ctrlMaxDev', 'recvOff', 'recvArrive', 'passBehind', 'passThrough', 'kickComp', 'leadTrigger', 'leadAhead', 'leadVEnd', 'orbitHyst', 'zoneWait', 'throughVEnd', 'throughLead', 'throughSide', 'throughRelease', 'throughMargin', 'strideSlack', 'strideLat', 'strideNear', 'strideAhead', 'strideBrake', 'shotPrep', 'shotPrecK', 'shotTol', 'gkReact', 'postSafe', 'postK', 'oneTouchBack', 'oneTouchLead', 'oneTouchTol', 'readBack', 'readSide', 'readWait', 'crossVEnd', 'ffDist', 'ffKeeper', 'orientDist', 'orientQ', 'orientSpeed', 'orientBack', 'orientLead'];
// Passe : tolérance d'alignement, passe instinctive, précision, élan, tour autour du ballon, blocage, contrôle orienté
Object.assign(SPACE, { tolPass: [0.6, 0.995], instinctCos: [0.7, 1], precK: [0.3, 2.5], kickCarry: [0, 1.5], orbitPrec: [0, 3], orbitMax: [0.1, 0.9],
  passOrbit: [0.1, 1.4], stuckT: [10, 300], stuckS: [20, 600], ctrlMaxDev: [0.3, 2.5],
  recvOff: [0, 15], recvArrive: [0.02, 0.4], passBehind: [-6, 12], passThrough: [0, 30],
  kickComp: [0, 1.2], leadTrigger: [30, 150], leadAhead: [0, 160], leadVEnd: [0.3, 3],
  orbitHyst: [0, 1.5], zoneWait: [30, 160],
  throughVEnd: [0.4, 3.5], throughLead: [-20, 160], throughSide: [-20, 80], throughRelease: [0, 160], throughMargin: [40, 260],
  strideSlack: [-30, 30], strideLat: [0, 3], strideNear: [10, 160], strideAhead: [0, 120], strideBrake: [0, 1],
  shotPrep: [20, 160], shotPrecK: [0.2, 2], shotTol: [0.5, 0.995], gkReact: [0, 20], postSafe: [8, 40], postK: [0, 2], oneTouchBack: [0.5, 1.4], oneTouchLead: [-6, 20], oneTouchTol: [0.3, 0.98],
  readBack: [20, 140], readSide: [-40, 60], readWait: [0, 120], crossVEnd: [0.8, 3.5], ffDist: [60, 150], ffKeeper: [30, 140],
  orientDist: [2, 40], orientQ: [0, 1], orientSpeed: [0.5, 4], orientBack: [0.4, 1.5], orientLead: [-10, 30] });
// Décision (passes) : poids des options, frappe réflexe, coéquipiers sur la ligne, hystérésis
Object.assign(SPACE, { spaceK: [0, 2], spaceDist: [20, 200], spaceAway: [0, 3], spaceRace: [5, 60], reflexK: [0, 1.5], laneMates: [0, 1], turnK: [0, 1], passBase: [0, 0.5], passVal: [0, 1.5], hystOn: [0, 0.6], keepCur: [0, 0.8] });
PASS.push('spaceK', 'spaceDist', 'spaceAway', 'spaceRace', 'reflexK', 'laneMates', 'turnK', 'passBase', 'passVal', 'hystOn', 'keepCur');
// Décision (nouvelle) et passes en une touche
Object.assign(SPACE, { pBase: [0, 1], pVal: [0, 1.5], pRisk: [0, 1.5], pFree: [0, 1.5], freeT: [10, 80], pMargin: [0, 30], pScale: [2, 15], turnT: [0, 50], readNoise: [0, 50],
  cBase: [0, 1], progK: [0, 1], hystCarry: [0, 0.5], tempOpt: [0.05, 1], psBonus: [0, 0.4], look: [0, 1], otPow: [0.6, 1.5], otMinP: [0.5, 0.99], otMaxAng: [0.8, 2.2] });
PASS.push('pBase', 'pVal', 'pRisk', 'pFree', 'freeT', 'pMargin', 'pScale', 'turnT', 'readNoise', 'cBase', 'progK', 'hystCarry', 'tempOpt', 'psBonus', 'look', 'otPow', 'otMinP', 'otMaxAng');
// Démarquage et « garder le ballon »
Object.assign(SPACE, { dmT: [0, 0.6], dmBase: [0, 1], dmProg: [0, 2], dmBeyond: [0, 2], dmBack: [0, 2], dmRun: [0, 0.5], dmHyst: [0, 0.3], holdU: [-0.2, 0.6] });
// Passe en une touche « posée » (sans adversaire sur le ballon) : placement, attente, moment de la frappe
// Carte des chemins du porteur et lecture de l'intention des adversaires
Object.assign(SPACE, { orbitLead: [0, 70], orbitGap: [0, 30], orbitArrive: [0, 0.8] });
Object.assign(SPACE, { txK: [0, 1.2], txP: [0, 1.5], txLat: [-20, 30], txScale: [2, 30] });   // temps d'exécution mesuré des passes (txOn)
Object.assign(SPACE, { psShot: [0.05, 0.9], otShot: [0.05, 0.9], otShotAng: [0.3, 2.2] });   // tir prévu avant de recevoir, reprise
Object.assign(SPACE, { rlOn: [0, 1], rlK: [0.4, 1], rlArr: [0.04, 0.3], rlLead: [0, 40], rlRun: [0, 80], rlMax: [20, 160], rlTurn: [0, 40], rlSafe: [1, 40], rlAhead: [20, 120], rlPush: [0, 1.5], rlLate: [0, 30] });   // réception lancée (contrôle en course)   // contournement du ballon avant une passe (passe en course)
Object.assign(SPACE, { rtBlock: [30, 110], rtSoft: [80, 220], rtPen: [0, 10], rtLambda: [0.00005, 0.001], rtAhead: [60, 260], rtBonus: [0, 0.8], rtHyst: [0, 0.6], itStill: [0, 30], itAway: [0, 45], itV: [0.3, 2.5] });
PASS.push('rtBlock', 'rtSoft', 'rtPen', 'rtLambda', 'rtAhead', 'rtBonus', 'rtHyst', 'itStill', 'itAway', 'itV');
Object.assign(SPACE, { otBack: [0.95, 1.4], otLead: [-4, 14], otTime: [0, 0.08], otArrive: [0.03, 0.5], otTol: [0.2, 0.95], otAlign: [0.9, 0.9995], otSafe: [0, 30] });
PASS.push('otBack', 'otLead', 'otTime', 'otArrive', 'otTol', 'otAlign', 'otSafe');
PASS.push('dmT', 'dmBase', 'dmProg', 'dmBeyond', 'dmBack', 'dmRun', 'dmHyst', 'holdU');
// Conduite face à des adversaires : évitement (point de passage) et prédiction dans la conduite par anticipation
Object.assign(SPACE, { avScan: [120, 320], avH: [20, 80], avProg: [0.2, 3], avRisk: [0, 4], avHyst: [0, 0.4], avEvery: [3, 20], avReact: [0, 15], avClear: [5, 60], avR: [0, 60], avP: [0, 40], avK: [0, 5], avTouch: [0, 150], avChaseD: [30, 200] });
PASS.push('avScan', 'avH', 'avProg', 'avRisk', 'avHyst', 'avEvery', 'avReact', 'avClear', 'avR', 'avP', 'avK', 'avTouch', 'avChaseD');
// Sens du jeu : carte de valeur du terrain, conduite, démarquage, choix sans ballon
Object.assign(SPACE, { xtK: [0, 1.5], xtGain: [0, 8], xtCarry: [0, 2], xtRisk: [0, 1], xtPow: [0.4, 2], cLook: [0, 1.5], carryH: [15, 60], shootBase: [-0.2, 0.6],
  dmVal: [0, 3], dmFree: [0, 1], dmClose: [0, 1], dmNear: [80, 260], dmCrowd: [0, 1], dmSpread: [60, 220], givego: [0, 1.2], supportBase: [0, 1], runBase: [0, 1], widthBase: [0, 0.8], coverBase: [0, 0.8] });
PASS.push('xtK', 'xtGain', 'xtCarry', 'xtRisk', 'xtPow', 'cLook', 'carryH', 'shootBase', 'dmVal', 'dmFree', 'dmClose', 'dmNear', 'dmCrowd', 'dmSpread', 'givego', 'supportBase', 'runBase', 'widthBase', 'coverBase');
// Sous-ensemble optionnel : OPT_KEYS="protOpp,protRange" et OPT_DRILLS="protection"
const KEYS = (process.env.OPT_KEYS ? process.env.OPT_KEYS.split(',') : Object.keys(SPACE).filter((k) => !k.startsWith('prot') && !PASS.includes(k))), n = KEYS.length, DEF = { ...PF.aiDefaults };
// Réglages imposés pour toute la recherche (OPT_FIX="txOn:1,…") : ils font partie du point de départ et de tous les candidats
const FIX = {}; for (const a of (process.env.OPT_FIX || '').split(',')) { const [k, x] = a.split(':'); if (k && x !== undefined && x !== '') FIX[k] = +x; } Object.assign(DEF, FIX);
const toX = (w) => KEYS.map((k) => { const [a, b] = SPACE[k], u = Math.min(0.999, Math.max(0.001, (w[k] - a) / (b - a))); return Math.log(u / (1 - u)); });
const decode = (x) => { const w = { ...DEF }; KEYS.forEach((k, i) => { const [a, b] = SPACE[k]; w[k] = a + (b - a) / (1 + Math.exp(-x[i])); }); return w; };

const DRILLS = process.env.OPT_DRILLS ? process.env.OPT_DRILLS.split(',') : ['slalom', 'etoile', 'portes', 'navette'], TRAIN = Array.from({ length: +process.env.OPT_NTRAIN || 5 }, (_, i) => (i + 1) * 104729), TEST = Array.from({ length: +process.env.OPT_NTEST || 10 }, (_, i) => (i + 1) * 7919);
const { Worker } = require('worker_threads');
const NW = Math.max(1, +process.env.OPT_CORES || require('os').cpus().length), pool = Array.from({ length: NW }, () => new Worker(path.join(__dirname, 'eval-exercices-worker.js')));
let jid = 0;
function evalMany(ws, seeds, level = LEVEL, drills = ALL) {          // évalue plusieurs jeux de réglages en parallèle
  return new Promise((res) => {
    const out = Array(ws.length); let next = 0, done = 0;
    const feed = (wk) => { if (next >= ws.length) return; const i = next++; const id = jid++;
      const h = (msg) => { if (msg.id !== id) return; wk.off('message', h); out[i] = msg.out; if (++done === ws.length) res(out); else feed(wk); };
      wk.on('message', h); wk.postMessage({ id, w: ws[i], seeds, drills, level }); };
    pool.forEach(feed);
  });
}
function evalW(w, seeds, perDrill) {
  PF.aiParams = w; const out = {};
  for (const k of DRILLS) {
    let tot = 0, ok = 0;
    for (const s of seeds) {
      Math.random = mulberry(s + 17);                       // même hasard d'exécution pour toutes les variantes
      const prof = { name: 'T', poste: '', attr: {} }; for (const a of P.ATTRS) prof.attr[a.k] = 50; P.setOverall(prof, LEVEL);
      const r = Dr.runHeadless(k, prof, s, 0, { defLevel: 60 }); tot += r.total; ok += r.ok ? 1 : 0;
    }
    out[k] = { score: tot / seeds.length, ok };
  }
  return out;
}
let base;
const GUARD = process.env.OPT_GUARD ? process.env.OPT_GUARD.split(',') : [], ALL = DRILLS.concat(GUARD);
// garde-fous : exercices déjà réussis qui ne doivent pas se dégrader (pénalité au-delà de +5 %)
// rapport au départ, avec une petite marge (un score parfait peut valoir 0 : on évite 0 ÷ 0)
const rat = (x, b0) => (x + 0.5) / (b0 + 0.5);
const WT = {}; for (const a of (process.env.OPT_W || '').split(',')) { const [k, x] = a.split(':'); if (k && x) WT[k] = +x; }
const wOf = (k) => WT[k] ?? 1, WSUM = DRILLS.reduce((a, k) => a + wOf(k), 0);
const fitOf = (r) => DRILLS.reduce((a, k) => a + wOf(k) * rat(r[k].score, base[k].score), 0) / WSUM + GUARD.reduce((a, k) => a + 2 * Math.max(0, rat(r[k].score, base[k].score) - 1.05), 0);

// CMA-ES séparable
const LAMBDA = Math.max(14, 2 * NW), MU = LAMBDA >> 1;   // population plus grande quand il y a beaucoup de cœurs
const wts = Array.from({ length: MU }, (_, i) => Math.log(MU + 0.5) - Math.log(i + 1)), swt = wts.reduce((a, b) => a + b, 0), W = wts.map((x) => x / swt);
const mueff = 1 / W.reduce((a, b) => a + b * b, 0), cs = (mueff + 2) / (n + mueff + 5), ds = 1 + cs + 2 * Math.max(0, Math.sqrt((mueff - 1) / (n + 1)) - 1);
const cc = 4 / (n + 4), c1 = 2 / ((n + 1.3) ** 2 + mueff) * (n + 2) / 3, cmu = Math.min(1 - c1, 2 * (mueff - 2 + 1 / mueff) / ((n + 2) ** 2 + mueff) * (n + 2) / 3);
const chiN = Math.sqrt(n) * (1 - 1 / (4 * n) + 1 / (21 * n * n));
let st = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : { gen: 0, mean: toX(DEF), sigma: 0.8, C: Array(n).fill(1), ps: Array(n).fill(0), pc: Array(n).fill(0), best: null };
const rnd = mulberry(+process.env.OPT_SEED || (Date.now() & 0xffff));   // OPT_SEED : point de départ du hasard (plusieurs recherches indépendantes en parallèle)
const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

// Journal : tout ce qui s'affiche dans le terminal est aussi écrit dans OPT_LOG (on voit la progression en direct)
if (process.env.OPT_LOG) {
  fs.writeFileSync(process.env.OPT_LOG, '');
  const log0 = console.log;
  console.log = (...a) => { log0(...a); fs.appendFileSync(process.env.OPT_LOG, a.join(' ') + '\n'); };
}
const PATIENCE = +process.env.OPT_PATIENCE || 30;
const mmss = (ms) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
(async () => {
console.log(`Exercices : ${DRILLS.join(', ')}` + (GUARD.length ? ` · garde-fous : ${GUARD.join(', ')}` : '') + ` · ${n} réglages · ${TRAIN.length} parcours d'entraînement · population ${LAMBDA} · ${NW} cœurs · max ${MIN} min · arrêt après ${PATIENCE} générations sans progrès`);
console.log('Évaluation du point de départ…');
base = (await evalMany([DEF], TRAIN))[0];
const t0 = Date.now(); st.gen0 = st.gen;
console.log(`Départ (entraînement, niveau ${LEVEL}) : ` + DRILLS.map((k) => `${k} ${base[k].score.toFixed(1)} (${base[k].ok}/${TRAIN.length} réussis)`).join(' · '));
while ((Date.now() - t0) / 60000 < MIN) {
  const xs = [];
  for (let k = 0; k < LAMBDA; k++) xs.push(st.mean.map((m, i) => m + st.sigma * Math.sqrt(st.C[i]) * gauss()));
  const res = await evalMany(xs.map(decode), TRAIN), fit = res.map(fitOf);
  const order = fit.map((f, i) => i).sort((a, b) => fit[a] - fit[b]);
  const old = st.mean.slice(); st.mean = Array(n).fill(0);
  for (let k = 0; k < MU; k++) for (let i = 0; i < n; i++) st.mean[i] += W[k] * xs[order[k]][i];
  const y = st.mean.map((m, i) => (m - old[i]) / st.sigma);
  for (let i = 0; i < n; i++) st.ps[i] = (1 - cs) * st.ps[i] + Math.sqrt(cs * (2 - cs) * mueff) * y[i] / Math.sqrt(st.C[i]);
  const psn = Math.sqrt(st.ps.reduce((a, b) => a + b * b, 0)), hs = psn / Math.sqrt(1 - (1 - cs) ** (2 * (st.gen + 1))) < (1.4 + 2 / (n + 1)) * chiN ? 1 : 0;
  for (let i = 0; i < n; i++) {
    st.pc[i] = (1 - cc) * st.pc[i] + hs * Math.sqrt(cc * (2 - cc) * mueff) * y[i];
    let r = 0; for (let k = 0; k < MU; k++) { const yk = (xs[order[k]][i] - old[i]) / st.sigma; r += W[k] * yk * yk; }
    st.C[i] = (1 - c1 - cmu) * st.C[i] + c1 * st.pc[i] * st.pc[i] + cmu * r;
  }
  st.sigma = Math.min(2, Math.max(0.02, st.sigma * Math.exp((cs / ds) * (psn / chiN - 1))));
  if (!st.best || fit[order[0]] < st.best.fit) {
    if (!st.best || fit[order[0]] < st.best.fit * 0.995) st.lastGain = st.gen;   // amélioration d'au moins 0,5 %
    st.best = { fit: fit[order[0]], x: xs[order[0]] }; st.bestR = res[order[0]];
  }
  st.gen++;
  // Progression : temps, meilleur (en % de gain sur le départ), génération, largeur de recherche, dernier progrès
  const el = Date.now() - t0, since = st.gen - (st.lastGain ?? st.gen), gain = (1 - st.best.fit) * 100;
  console.log(`[${mmss(el)} / max ${MIN} min] gén ${st.gen} | meilleur ${st.best.fit.toFixed(3)} × départ (${gain >= 0 ? '−' : '+'}${Math.abs(gain).toFixed(1)} %, plus bas = mieux) | génération ${(fit.reduce((a, b) => a + b, 0) / LAMBDA).toFixed(3)} | sigma ${st.sigma.toFixed(2)} | dernier progrès (≥ 0,5 %) il y a ${since}/${PATIENCE} gén | ${(el / 1000 / Math.max(1, st.gen - (st.gen0 ?? 0))).toFixed(1)} s/gén`);
  if (st.gen % 10 === 0 && st.bestR) console.log('   meilleur actuel, par exercice : ' + ALL.map((k) => `${k} ${base[k].score.toFixed(1)} → ${st.bestR[k].score.toFixed(1)} (${st.bestR[k].ok}/${TRAIN.length})`).join(' · '));
  fs.writeFileSync(STATE, JSON.stringify(st));
  // Arrêt automatique : PATIENCE générations (30 par défaut, OPT_PATIENCE) sans progrès d'au moins 0,5 % → on stagne, on passe au test
  if (st.gen - (st.lastGain ?? st.gen) >= PATIENCE) { console.log(`Stagnation : aucun progrès d'au moins 0,5 % depuis ${PATIENCE} générations (gén ${st.gen}) → arrêt anticipé.`); break; }
}
if (process.env.OPT_QUICK) { console.log(`Tranche finie : gén ${st.gen}, meilleur ${st.best.fit.toFixed(3)}`); pool.forEach((w) => w.terminate()); return; }
// Test sur des parcours jamais vus : réglages de départ contre meilleurs réglages
const wb = decode(st.best.x), [b0, b1] = await evalMany([DEF, wb], TEST);
console.log(`\nRecherche terminée en ${mmss(Date.now() - t0)} (${st.gen - st.gen0} générations). Test final sur des parcours jamais vus…`);
console.log('\nTEST sur ' + TEST.length + ' parcours jamais vus (niveau ' + LEVEL + ')');
for (const k of ALL) console.log(`${k.padEnd(7)} départ ${b0[k].score.toFixed(1)} (${b0[k].ok}/${TEST.length} réussis) → optimisé ${b1[k].score.toFixed(1)} (${b1[k].ok}/${TEST.length} réussis)`);
// Contrôle par niveau : le progrès ne doit pas casser l'ordre des niveaux (un joueur plus fort doit rester meilleur)
console.log('\nPar niveau (même test) — score départ → optimisé :');
for (const lv of (process.env.OPT_LEVELS != null ? process.env.OPT_LEVELS.split(',').filter(Boolean).map(Number) : [20, 40, 60, 80])) { const [c0, c1] = await evalMany([DEF, wb], TEST, lv); console.log(`niveau ${lv} : ` + DRILLS.map((k) => `${k} ${c0[k].score.toFixed(1)} → ${c1[k].score.toFixed(1)}`).join(' · ')); }
// Effets de bord : les autres exercices, avec les mêmes réglages (OPT_CHECK="quatrePortes,passeLongue,...")
let k0 = {}, k1 = {}, CK = [];
if (process.env.OPT_CHECK) {
  CK = process.env.OPT_CHECK.split(','); [k0, k1] = await evalMany([DEF, wb], TEST.slice(0, 16), LEVEL, CK);
  console.log('\nAutres exercices (niveau ' + LEVEL + ', 16 parcours) — départ → optimisé :');
  for (const k of CK) console.log(`${k.padEnd(13)} ${k0[k].score.toFixed(1)} → ${k1[k].score.toFixed(1)}`);
}
console.log('\nRéglages trouvés :', JSON.stringify(Object.fromEntries(KEYS.map((k) => [k, +wb[k].toPrecision(5)]))));
st.bestW = Object.fromEntries(KEYS.map((k) => [k, +wb[k].toPrecision(5)])); fs.writeFileSync(STATE, JSON.stringify(st));
// Application automatique (OPT_APPLY=1) : seulement si l'exercice progresse sur le test (≥ 2 %),
// si les garde-fous ne se dégradent pas de plus de 5 % et les autres exercices de plus de 10 %.
if (process.env.OPT_APPLY) {
  const ratio = DRILLS.reduce((a, k) => a + wOf(k) * rat(b1[k].score, b0[k].score), 0) / WSUM;   // < 1 = mieux
  const bad = [];
  for (const k of GUARD) if (b1[k].score > b0[k].score * 1.05 + 0.2) bad.push(`${k} ${b0[k].score.toFixed(1)}→${b1[k].score.toFixed(1)}`);
  for (const k of CK) if (k1[k].score > k0[k].score * 1.10 + 0.3) bad.push(`${k} ${k0[k].score.toFixed(1)}→${k1[k].score.toFixed(1)}`);
  if (ratio > 0.98) console.log(`\nNON APPLIQUÉ : progrès insuffisant sur le test (${((1 - ratio) * 100).toFixed(1)} %).`);
  else if (bad.length) console.log('\nNON APPLIQUÉ : dégrade ' + bad.join(', '));
  if (ratio > 0.98 || bad.length) { pool.forEach((w) => w.terminate()); return; }
  const AI = path.join(DIR, 'js', 'ai.js'); let src = fs.readFileSync(AI, 'utf8');
  fs.writeFileSync(AI + '.avant-' + path.basename(STATE, '.json'), src);          // sauvegarde
  const i = src.indexOf('const DEF'), j = src.indexOf('};', i); let blk = src.slice(i, j);
  for (const k of KEYS) blk = blk.replace(new RegExp('(\\b' + k + ': )[-0-9.e]+'), '$1' + (+wb[k].toPrecision(5)));
  fs.writeFileSync(AI, src.slice(0, i) + blk + src.slice(j));
  console.log(`\nAPPLIQUÉ dans js/ai.js (progrès ${((1 - ratio) * 100).toFixed(1)} % sur le test).`);
}
pool.forEach((w) => w.terminate());
})();
