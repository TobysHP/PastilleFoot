// Optimisation automatique des poids de l'IA (sep-CMA-ES), en parallèle.
// Usage : node outils/optimise.js [minutes_max=9] [fichier_etat=outils/optim-etat.json]
// Reprend là où il s'était arrêté (état sauvegardé après chaque génération).
// Chaque variante joue K matchs contre les poids de référence (mêmes joueurs, même hasard, côtés alternés).
// Score d'un match = écart de buts + 0,8 × écart de passes par possession + 0,02 × écart de passes réussies.
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const path = require('path'), fs = require('fs');
const DIR = path.resolve(__dirname, '..');

function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

if (!isMainThread) {
  // ---------- Worker : joue des matchs ----------
  global.window = global;
  for (const f of ['engine', 'profiles', 'coach', 'ai', 'gestes']) require(DIR + '/js/' + f + '.js');
  const P = PF.profiles;
  parentPort.on('message', ({ jobs }) => {
    const out = [];
    for (const j of jobs) {
      Math.random = mulberry(j.seed);
      const used = new Set(), ta = P.makeTeam('equilibre', used), tb = P.makeTeam('equilibre', used);
      ta.forEach((p) => P.setOverall(p, j.level)); tb.forEach((p, k) => { p.attr = { ...ta[k].attr }; });
      const sw = j.seed % 2;                                    // côtés alternés
      const m = PF.engine.createMatch([ta, tb], { minutes: j.minutes, kickTeam: 0 });
      m.wt = sw ? [j.base, j.cand] : [j.cand, j.base];
      const ic = sw ? 1 : 0, ib = 1 - ic, chains = [[], []];
      let chain = 0, lastTeam = null;
      for (let s = 0; s < j.minutes * 3600 * 2 && !m.over; s++) {
        const before = m.lastTouch; PF.engine.step(m, PF.ai.think(m)); const L = m.lastTouch;
        if (L && L !== before) { if (lastTeam === L.team) { if (before) chain++; } else { if (lastTeam !== null) chains[lastTeam].push(chain); chain = 0; lastTeam = L.team; } }
      }
      const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
      const ok = [0, 0]; for (const p of m.players) ok[p.team] += p.st.passOk;
      out.push({ id: j.id, f: (m.score[ic] - m.score[ib]) + 0.8 * (avg(chains[ic]) - avg(chains[ib])) + 0.02 * (ok[ic] - ok[ib]),
        gd: m.score[ic] - m.score[ib], ch: avg(chains[ic]), chb: avg(chains[ib]) });
    }
    parentPort.postMessage(out);
  });
  return;
}

// ---------- Programme principal : CMA-ES séparable ----------
global.window = global;
for (const f of ['engine', 'profiles', 'coach', 'ai', 'gestes']) require(DIR + '/js/' + f + '.js');
const DEF = PF.aiDefaults, KEYS = Object.keys(DEF), n = KEYS.length;
const LIM = { instinctCos: [0.7, 0.99], tolPass: [0.6, 0.97], widthY: [0.3, 0.92] };
function decode(x) {
  const w = {};
  KEYS.forEach((k, i) => {
    let v = DEF[k] * Math.exp(0.5 * Math.max(-2.5, Math.min(2.5, x[i])));
    if (LIM[k]) v = Math.max(LIM[k][0], Math.min(LIM[k][1], v));
    w[k] = v;
  });
  return w;
}
const MAXMIN = +process.argv[2] || 9, STATE = path.resolve(process.argv[3] || path.join(__dirname, 'optim-etat.json'));
const LAMBDA = 10, MU = 5, K = 12, LEVEL = 85, MINUTES = 1.5;
const wts = Array.from({ length: MU }, (_, i) => Math.log(MU + 0.5) - Math.log(i + 1)), sw = wts.reduce((a, b) => a + b, 0);
const W = wts.map((x) => x / sw), mueff = 1 / W.reduce((a, b) => a + b * b, 0);
const cs = (mueff + 2) / (n + mueff + 5), ds = 1 + cs + 2 * Math.max(0, Math.sqrt((mueff - 1) / (n + 1)) - 1);
const cc = 4 / (n + 4), c1 = 2 / ((n + 1.3) ** 2 + mueff) * (n + 2) / 3, cmu = Math.min(1 - c1, 2 * (mueff - 2 + 1 / mueff) / ((n + 2) ** 2 + mueff) * (n + 2) / 3);
const chiN = Math.sqrt(n) * (1 - 1 / (4 * n) + 1 / (21 * n * n));

let st = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : null;
if (!st) st = { gen: 0, mean: Array(n).fill(0), sigma: 0.4, C: Array(n).fill(1), ps: Array(n).fill(0), pc: Array(n).fill(0), best: null, hist: [] };

const NW = Math.max(1, require('os').cpus().length);
const workers = Array.from({ length: NW }, () => new Worker(__filename));
function runJobs(jobs) {
  const parts = workers.map(() => []); jobs.forEach((j, i) => parts[i % NW].push(j));
  return Promise.all(workers.map((wk, i) => new Promise((res) => { wk.once('message', res); wk.postMessage({ jobs: parts[i] }); }))).then((r) => r.flat());
}
const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

(async () => {
  const t0 = Date.now();
  while ((Date.now() - t0) / 60000 < MAXMIN) {
    const g0 = Date.now();
    const zs = [], xs = [];
    for (let k = 0; k < LAMBDA; k++) {
      const z = Array.from({ length: n }, gauss); zs.push(z);
      xs.push(st.mean.map((m, i) => m + st.sigma * Math.sqrt(st.C[i]) * z[i]));
    }
    const base = decode(Array(n).fill(0));
    const jobs = [];
    xs.forEach((x, id) => { const cand = decode(x); for (let k = 0; k < K; k++) jobs.push({ id, seed: st.gen * 1000 + k + 1, cand, base, level: LEVEL, minutes: MINUTES }); });
    const res = await runJobs(jobs);
    const fit = Array(LAMBDA).fill(0), gd = Array(LAMBDA).fill(0), ch = Array(LAMBDA).fill(0);
    for (const r of res) { fit[r.id] += r.f / K; gd[r.id] += r.gd / K; ch[r.id] += r.ch / K; }
    const order = fit.map((f, i) => i).sort((a, b) => fit[b] - fit[a]);
    // mise à jour CMA-ES séparable
    const old = st.mean.slice();
    st.mean = Array(n).fill(0); for (let k = 0; k < MU; k++) for (let i = 0; i < n; i++) st.mean[i] += W[k] * xs[order[k]][i];
    const y = st.mean.map((m, i) => (m - old[i]) / st.sigma);
    for (let i = 0; i < n; i++) st.ps[i] = (1 - cs) * st.ps[i] + Math.sqrt(cs * (2 - cs) * mueff) * y[i] / Math.sqrt(st.C[i]);
    const psn = Math.sqrt(st.ps.reduce((a, b) => a + b * b, 0)), hs = psn / Math.sqrt(1 - (1 - cs) ** (2 * (st.gen + 1))) < (1.4 + 2 / (n + 1)) * chiN ? 1 : 0;
    for (let i = 0; i < n; i++) {
      st.pc[i] = (1 - cc) * st.pc[i] + hs * Math.sqrt(cc * (2 - cc) * mueff) * y[i];
      let rmu = 0; for (let k = 0; k < MU; k++) { const yk = (xs[order[k]][i] - old[i]) / st.sigma; rmu += W[k] * yk * yk; }
      st.C[i] = (1 - c1 - cmu) * st.C[i] + c1 * st.pc[i] * st.pc[i] + cmu * rmu;
    }
    st.sigma *= Math.exp((cs / ds) * (psn / chiN - 1)); st.sigma = Math.min(1, Math.max(0.05, st.sigma));
    const b = order[0];
    if (!st.best || fit[b] > st.best.fit) st.best = { fit: fit[b], gen: st.gen, x: xs[b], w: decode(xs[b]) };
    st.gen++;
    st.hist.push({ gen: st.gen, best: +fit[b].toFixed(3), mean: +(fit.reduce((a, c) => a + c, 0) / LAMBDA).toFixed(3), gdBest: +gd[b].toFixed(2), chBest: +ch[b].toFixed(2), sigma: +st.sigma.toFixed(3) });
    fs.writeFileSync(STATE, JSON.stringify(st));
    const h = st.hist[st.hist.length - 1];
    console.log(`gén ${h.gen} | meilleur ${h.best} (écart buts ${h.gdBest}, passes/poss ${h.chBest}) | moyenne ${h.mean} | sigma ${h.sigma} | ${((Date.now() - g0) / 1000).toFixed(0)}s`);
  }
  // poids moyens actuels (plus robustes que le « meilleur » d'une seule génération, qui a pu être chanceux)
  st.meanW = decode(st.mean); fs.writeFileSync(STATE, JSON.stringify(st));
  workers.forEach((w) => w.terminate());
})();
