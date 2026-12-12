// Recherche automatique des réglages des JOUEUSES du quatre contre deux (pas des défenseurs). Stratégie d'évolution simple, sur tous les cœurs.
// Chaque génération : λ candidats tirés autour de la moyenne courante, tous jugés sur les MÊMES essais (graines communes, renouvelées à chaque
// génération pour ne pas apprendre des graines par cœur) ; la moyenne se déplace vers les meilleurs. Les réglages de départ et la moyenne courante
// sont rejoués à chaque génération, pour suivre le vrai progrès. État écrit à chaque génération dans outils/optim-4c2.json (reprise possible).
// Usage : node outils/optimise-4c2.js [minutes=360] [essais par candidat=48] [candidats=20]
const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process'), dir = path.resolve(__dirname, '..');
// MODE ÉCHELLE (OPT_MODE=echelle, ou le mot « echelle » en dernier argument) : on cherche les réglages du joueur du match en possession (js/possession.js, pz_<nom>),
// jugés sur les barreaux de l'échelle des supériorités numériques (OPT_RUNGS, par défaut sup21,sup31,sup32), attaquantes ET défenseurs joués par le cerveau du match.
// Coût d'une situation : 0 si but, sinon 1 − la moitié du chemin parcouru vers le but. « passes » = part de buts ; « clean » = part de passages à 8 buts sur 8.
if (process.argv.includes('echelle')) process.env.OPT_MODE = 'echelle';
const PEN_INT = process.env.OPT_PEN_INT != null ? +process.env.OPT_PEN_INT : 0.4, PEN_LOST = process.env.OPT_PEN_LOST != null ? +process.env.OPT_PEN_LOST : 0.2;
const ECH = process.env.OPT_MODE === 'echelle', RUNGS = (process.env.OPT_RUNGS || 'sup21,sup31,sup32').split(',');
const SPACE_PZ = {
  safe: [5, 35, 5], vEnd: [3.5, 6, 0.4], vOT: [3, 6, 0.5], ctl: [3, 40, 6], ctlT: [0, 30, 5], minD: [70, 200, 20], pressT: [15, 80, 10], spotT: [3, 12, 1.5], dK: [0, 1, 0.15], leadT: [5, 35, 5], planAway: [0, 1, 0.15],
  carryT: [20, 110, 14], carryD: [40, 130, 14], carryP: [0, 2, 0.3],
  aA: [0, 80, 10], dA: [100, 320, 35], aP: [0, 60, 10], dP: [200, 520, 50], aS: [100, 180, 15], dS: [100, 300, 30], aL: [40, 120, 15], dL: [120, 350, 35], goalK: [0, 1, 0.15],
  margin: [35, 110, 12], edge: [20, 90, 12], apart: [80, 220, 25], shR: [30, 120, 15], gLine: [60, 200, 20],
  shootQ: [0.15, 0.8, 0.08], shootQP: [0.05, 0.5, 0.06], shootD: [80, 260, 25], lead2: [30, 160, 20], lead3: [100, 300, 30], vSp: [2, 5, 0.4], spLead: [-5, 20, 4],
  gainMin: [20, 150, 20], pNow: [0.5, 0.95, 0.06], vNow: [0.2, 0.9, 0.08], wProg: [0, 1.5, 0.2], wFree: [0, 1, 0.12], wShot: [0, 2, 0.25], wTex: [0, 1.2, 0.15], passMax: [1, 2.5, 0.2],
  runM: [-10, 50, 8], runD: [40, 140, 15], runA: [0, 20, 3], run2D: [100, 350, 35], run2M: [-30, 40, 8], pMin: [0.3, 0.9, 0.08], runS: [0, 25, 4], cV: [1.4, 2.6, 0.15], sideK: [0, 0.5, 0.07],
  goP: [0.1, 0.7, 0.08], engT: [30, 130, 14], stride: [-1, 2.2, 0.3],
  escF: [0, 1.5, 0.2], escD: [80, 260, 30], escT: [15, 80, 10], shoot1: [0.2, 0.8, 0.08], vOT1: [3, 5.5, 0.4], shTex: [8, 40, 5], rNow: [0.2, 0.9, 0.1], sideD: [0, 1, 0.15],
  turnA: [10, 40, 4], turnB: [0, 20, 3], dT1: [0, 80, 10], dT2: [0, 120, 15], finM: [-45, 30, 6], finT: [0, 100, 8], laneW: [0, 45, 6], laneL: [80, 260, 30], shReal: [0, 1, 0.35],
  ai_carrySpeed: [0.6, 0.95, 0.05]   // ai_<nom> : un réglage du cerveau du match lui-même (ici la vitesse de conduite), donné aux seules attaquantes
};
const SPACE_4C2 = {   // réglage : [min, max, écart de départ]
  margin: [30, 110, 14], safe: [5, 35, 5], apart: [90, 260, 30], stay: [0, 0.5, 0.08], walk: [120, 1500, 150], ctl: [5, 50, 7],
  go: [0.3, 0.85, 0.08], goP: [0.1, 0.6, 0.08], goH: [0.15, 0.7, 0.08], pressT: [20, 80, 9], holdT: [15, 90, 10], carryT: [20, 110, 14], carryD: [40, 130, 14], carryP: [0, 2, 0.3],
  ctlT: [0, 45, 7], minD: [90, 200, 18], val: [0, 1, 0.2], vEnd: [3, 6, 0.5], vOT: [3, 6, 0.5],
  rad: [120, 2000, 300], spotT: [4, 40, 5], dK: [0, 1, 0.15], leadT: [0, 25, 4], planAway: [0, 1, 0.15],   // réglages de fond ajoutés pour la seconde recherche
  aS: [50, 120, 10], dS: [150, 400, 35], dF: [200, 520, 45], shR: [30, 200, 25],   // organisation à plusieurs (à utiliser avec OPT_FIX={"shape":1})
  dirW: [0, 1, 0.15], prog: [0, 1.5, 0.2], progS: [0, 1, 0.15], runM: [5, 60, 8], runD: [40, 160, 20]   // jeu orienté (exercice quatreDeuxOriente seulement)
};
// OPT_DRILL : exercice cherché, quatreDeux (par défaut) ou quatreDeuxOriente. Pour ce dernier, « ballons perdus » = ballons non amenés dans la zone, sur 8.
const SPACE = ECH ? SPACE_PZ : SPACE_4C2;
const DRILL = process.env.OPT_DRILL || 'quatreDeux', ORIENTE = DRILL === 'quatreDeuxOriente', DIRK = ['dirW', 'prog', 'progS', 'runM', 'runD'];
// OPT_FIX : réglages imposés à tous les candidats (JSON, ex. {"shape":1}) · OPT_START : point de départ de la recherche (JSON), sinon les réglages du jeu
const FIX = JSON.parse(process.env.OPT_FIX || '{}'), START = JSON.parse(process.env.OPT_START || '{}');
// OPT_KEYS : liste des réglages à chercher (par défaut tous) · OPT_OUT / OPT_LOG : fichiers d'état et de journal · OPT_CORES : nombre de cœurs
const KEYS = process.env.OPT_KEYS ? process.env.OPT_KEYS.split(',').filter((k) => SPACE[k]) : ECH ? Object.keys(SPACE) : Object.keys(SPACE).filter((k) => (!['aS', 'dS', 'dF', 'shR'].includes(k) || FIX.shape > 0) && (!DIRK.includes(k) || ORIENTE));
if (process.argv[2] === 'worker') {
  global.window = global;
  for (const f of ['engine', 'profiles', 'coach', 'valeur', 'ai', 'gestes', 'drills', 'drills2', 'drills3', 'decision', 'drills4']) require(dir + '/js/' + f + '.js');
  const P = PF.profiles, KA = ORIENTE ? PF.drills.KZ : PF.drills.KA, DEF = { ...KA };
  const mulberry = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  if (ECH) {
    require(dir + '/js/possession.js');
    process.on('message', (job) => {
      const att = { ...PF.aiParams, possOn: 1 }; for (const k in (job.params || {})) { if (k.startsWith('ai_')) att[k.slice(3)] = job.params[k]; else att['pz_' + k] = job.params[k]; }
      let cost = 0, goals = 0, n = 0, clean = 0, np = 0;
      for (const s of job.seeds) for (const key of RUNGS) {
        Math.random = mulberry(s + 17); const pr = { name: 'T', poste: '', attr: {} }; for (const a of P.ATTRS) pr.attr[a.k] = 50; P.setOverall(pr, 100);
        const d = PF.drills.create(key, pr, s * 7919, { defLevel: 100 }); d.m.wt = [att, { ...PF.aiParams, gkOn: 1 }]; let it = 0; while (!d.done && it < 80000) { PF.drills.tick(d); it++; }
        // Coût d'une situation ratée : 1 − la moitié du chemin parcouru, PLUS une pénalité quand le ballon est donné à l'adversaire (demande de Pierre : une passe
        // jouée dans le défenseur ou un ballon perdu doit coûter plus cher qu'un tir arrêté). OPT_PEN_INT : passe interceptée ; OPT_PEN_LOST : ballon perdu balle au pied.
        let g = 0; for (const r of d.results) { n++; if (r.goal) { goals++; g++; } else cost += 1 - 0.5 * (r.prog || 0) + (/ntercept/.test(r.out) ? PEN_INT : /perdu/.test(r.out) ? PEN_LOST : 0); } np++; if (g === d.results.length) clean++;
      }
      process.send({ id: job.id, losses: cost / n, passes: goals / n, clean: clean / np });
    });
    return;
  }
  process.on('message', (job) => {
    Object.assign(KA, DEF, job.params || {});
    let losses = 0, passes = 0, clean = 0;
    for (const s of job.seeds) {
      Math.random = mulberry(s + 3); const pr = { name: 'T', poste: '', attr: {} }; for (const a of P.ATTRS) pr.attr[a.k] = 50; P.setOverall(pr, 100);
      const d = PF.drills.create(DRILL, pr, s * 7919, { defLevel: 100 }); let it = 0; while (!d.done && it < 12000) { PF.drills.tick(d); it++; }
      if (ORIENTE) { const ok = d.results.filter((r) => r.ok); losses += d.results.length - ok.length + 0.05 * ok.reduce((t, r) => t + r.t, 0) / Math.max(1, ok.length); if (ok.length === d.results.length) clean++; }   // ballons non amenés dans la zone, et un peu le temps mis
      else { losses += d.losses; passes += d.passes; if (!d.losses) clean++; }
    }
    process.send({ id: job.id, losses: losses / job.seeds.length, passes: passes / job.seeds.length, clean: clean / job.seeds.length });
  });
  return;
}
const MIN = +process.argv[2] || 360, NS = +process.argv[3] || 48, LAM = +process.argv[4] || 20, OUT = process.env.OPT_OUT || path.join(__dirname, ECH ? 'optim-echelle.json' : 'optim-4c2.json'), LOG = process.env.OPT_LOG || path.join(__dirname, ECH ? 'optim-echelle.log' : 'optim-4c2.log');
const NW = Math.max(1, +process.env.OPT_CORES || os.cpus().length - 1), workers = Array.from({ length: NW }, () => cp.fork(__filename, ['worker']));
const log = (s) => { const l = `[${new Date().toLocaleString('fr-BE')}] ${s}`; console.log(l); fs.appendFileSync(LOG, l + '\n'); };
function runAll(jobs) {   // jobs : [{ params, seeds }] → résultats dans le même ordre
  return new Promise((res) => { const out = new Array(jobs.length); let next = 0, done = 0;
    const feed = (w) => { if (next >= jobs.length) return; const id = next++; w.send({ id, ...jobs[id] }); };
    for (const w of workers) { w.removeAllListeners('message'); w.on('message', (r) => { out[r.id] = r; done++; if (done === jobs.length) res(out); else feed(w); }); feed(w); } });
}
const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const clampP = (x) => { const o = {}; for (const k of KEYS) o[k] = Math.max(SPACE[k][0], Math.min(SPACE[k][1], x[k])); return o; };
(async () => {
  // réglages de départ = ceux du jeu
  global.window = global; for (const f of ['engine', 'profiles', 'coach', 'valeur', 'ai', 'gestes', 'drills', 'drills2']) require(dir + '/js/' + f + '.js');
  if (ECH) require(dir + '/js/possession.js');
  const BASE = {}; for (const k of KEYS) BASE[k] = ECH && k.startsWith('ai_') ? PF.aiParams[k.slice(3)] : (ECH ? PF.poss.K : ORIENTE ? PF.drills.KZ : PF.drills.KA)[k];
  let st = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : null;
  if (!st || !st.mean || KEYS.some((k) => st.mean[k] == null)) st = { gen: 0, mean: clampP({ ...BASE, ...START }), fix: FIX, sig: Object.fromEntries(KEYS.map((k) => [k, SPACE[k][2]])), base: { ...BASE }, hist: [] };
  const t0 = Date.now(), MU = Math.floor(LAM / 2), wraw = Array.from({ length: MU }, (_, i) => Math.log(MU + 0.5) - Math.log(i + 1)), ws = wraw.reduce((a, b) => a + b, 0), w = wraw.map((x) => x / ws);
  log(`Recherche ${ECH ? 'échelle (' + RUNGS.join(', ') + ')' : DRILL} : ${MIN} min, ${NS} essais par candidat, ${LAM} candidats par génération, ${NW} cœurs. Départ génération ${st.gen}.`);
  while ((Date.now() - t0) / 60000 < MIN && !fs.existsSync(OUT + '.stop')) {   // pour arrêter une recherche à distance : créer le fichier <état>.stop
    const g0 = Date.now(), seeds = Array.from({ length: NS }, (_, i) => 100000 + st.gen * 1000 + i);
    const cands = Array.from({ length: LAM }, () => { const z = {}, x = {}; for (const k of KEYS) { z[k] = gauss(); x[k] = st.mean[k] + st.sig[k] * z[k]; } return { x: clampP(x), z }; });
    const res = await runAll([{ params: st.base, seeds }, { params: { ...FIX, ...st.mean }, seeds }, ...cands.map((c) => ({ params: { ...FIX, ...c.x }, seeds }))]);   // les réglages de départ sont rejoués SANS les réglages imposés : c'est le jeu actuel
    const rb = res[0], rm = res[1]; cands.forEach((c, i) => { c.r = res[i + 2]; c.f = c.r.losses - 0.02 * c.r.passes; });   // moins de ballons perdus, et à égalité plus de passes
    cands.sort((a, b) => a.f - b.f);
    const nm = {}; for (const k of KEYS) { nm[k] = 0; let z2 = 0; for (let i = 0; i < MU; i++) { nm[k] += w[i] * cands[i].x[k]; z2 += w[i] * ((cands[i].x[k] - st.mean[k]) / (st.sig[k] || 1e-9)) ** 2; }
      st.sig[k] = Math.max(SPACE[k][2] * 0.15, Math.min(SPACE[k][2] * 2.5, st.sig[k] * Math.exp(0.25 * (Math.sqrt(z2) - 1)))); }
    st.mean = clampP(nm); st.gen++;
    st.hist.push({ gen: st.gen, base: +rb.losses.toFixed(3), mean: +rm.losses.toFixed(3), best: +cands[0].r.losses.toFixed(3), meanPasses: +rm.passes.toFixed(1), meanClean: +rm.clean.toFixed(3) });
    st.updated = new Date().toISOString();
    fs.writeFileSync(OUT + '.tmp', JSON.stringify(st, null, 1)); fs.renameSync(OUT + '.tmp', OUT);
    log(`génération ${st.gen} (${Math.round((Date.now() - g0) / 1000)} s) : réglages de départ ${rb.losses.toFixed(2)} ballons perdus · moyenne courante ${rm.losses.toFixed(2)} · meilleur candidat ${cands[0].r.losses.toFixed(2)}`);
  }
  st.done = true; fs.writeFileSync(OUT, JSON.stringify(st, null, 1));
  log('Terminé. Réglages trouvés : ' + JSON.stringify(Object.fromEntries(KEYS.map((k) => [k, +st.mean[k].toFixed(3)]))));
  for (const wk of workers) wk.kill(); process.exit(0);
})();
