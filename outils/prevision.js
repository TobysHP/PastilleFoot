// Prévision : où sera chaque joueur dans T images ? Apprise sur nos propres matchs, notée contre ce qui s'est vraiment passé.
//   node outils/prevision.js [matchs d'apprentissage=6] [matchs de test=4] [ecrire]
// Pour chaque « rôle visible » (porteur, partenaire qui a annoncé où il va, autre partenaire, adversaire le plus proche du
// ballon, autre adversaire) et chaque horizon, on cherche les poids qui prédisent le mieux le déplacement à partir de ce
// qu'on VOIT : sa vitesse, où est le ballon, où il a dit aller, qui il marque, son but. Les poids sont écrits dans
// js/prevision.js (avec « ecrire ») ; la même fonction PF.forecast sert ensuite au jeu et à l'affichage.
global.window = global;
const path = require('path'), fs = require('fs'), DIR = path.resolve(__dirname, '..');
for (const f of ['engine', 'profiles', 'coach', 'ai', 'gestes', 'decision', 'prevoir']) require(DIR + '/js/' + f + '.js');
const P = PF.profiles, FC = PF.prevoir, HS = FC.HORIZONS;
const NTR = +process.argv[2] || 6, NTE = +process.argv[3] || 4, WRITE = process.argv.includes('ecrire');
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// Joue un match et rend, pour des instants réguliers, la photo vue par l'équipe 0 puis par l'équipe 1, et la suite réelle
function play(seed, np) {
  Math.random = mulberry(seed);
  const mk = (n) => { const p = { name: n, poste: '', attr: {} }; for (const a of P.ATTRS) p.attr[a.k] = 50; P.setOverall(p, 100); return p; };
  const ids = Array.from({ length: np }, (_, i) => i);
  const m = PF.engine.createMatch([ids.map((i) => mk('A' + i)), ids.map((i) => mk('B' + i))], np === 6 ? { minutes: 2, roles: PF.engine.format(6, true) } : { minutes: 2 });
  const H = [];
  while (!m.over && m.tick < 7800) {
    PF.engine.step(m, PF.ai.think(m));
    H.push({ ok: m.phase === 'play' && !m.kickoff, snap: m.tick % 7 === 0 ? FC.snapshot(m) : null, pos: m.players.map((q) => [q.x, q.y]) });
  }
  return H;
}
// Échantillons : { cls, h (indice d'horizon), f (traits, vecteurs 2D), d (déplacement réel) }
function samples(H) {
  const out = [];
  for (let t = 0; t < H.length; t++) {
    const A = H[t]; if (!A.snap || !A.ok) continue;
    HS.forEach((T, hi) => {
      const B = H[t + T]; if (!B) return; for (let u = t; u <= t + T; u++) if (!H[u].ok) return;
      for (const view of [0, 1]) for (const q of A.snap.players) {
        if (q.keeper) continue;
        const ft = FC.features(A.snap, q, view, T);
        out.push({ cls: ft.cls, h: hi, f: ft.f, d: [B.pos[q.i][0] - q.x, B.pos[q.i][1] - q.y], v: [q.vx * T, q.vy * T] });
      }
    });
  }
  return out;
}
// Moindres carrés : poids c qui minimisent Σ |d − Σ c_k f_k|² (x et y ensemble), avec une légère régularisation
function fit(S, nf) {
  const A = Array.from({ length: nf }, () => Array(nf).fill(0)), b = Array(nf).fill(0);
  for (const s of S) for (let i = 0; i < nf; i++) { b[i] += s.f[i][0] * s.d[0] + s.f[i][1] * s.d[1]; for (let j = 0; j < nf; j++) A[i][j] += s.f[i][0] * s.f[j][0] + s.f[i][1] * s.f[j][1]; }
  for (let i = 0; i < nf; i++) A[i][i] += 1e-6 * (A[i][i] + 1);
  for (let i = 0; i < nf; i++) {   // élimination de Gauss
    let p = i; for (let r = i + 1; r < nf; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
    for (let r = i + 1; r < nf; r++) { const k = A[r][i] / A[i][i]; for (let j = i; j < nf; j++) A[r][j] -= k * A[i][j]; b[r] -= k * b[i]; }
  }
  const c = Array(nf).fill(0);
  for (let i = nf - 1; i >= 0; i--) { let s = b[i]; for (let j = i + 1; j < nf; j++) s -= A[i][j] * c[j]; c[i] = s / A[i][i]; }
  return c;
}
const err = (S, pred) => { let e = 0, big = 0; for (const s of S) { const p = pred(s), d = Math.hypot(s.d[0] - p[0], s.d[1] - p[1]); e += d; if (d > 40) big++; } return { e: e / (S.length || 1), big: big / (S.length || 1) }; };

const t0 = Date.now(); let TR = [], TE = [];
for (let s = 1; s <= NTR; s++) TR = TR.concat(samples(play(s, s % 2 ? 6 : 4)));
for (let s = 1; s <= NTE; s++) TE = TE.concat(samples(play(1000 + s, s % 2 ? 6 : 4)));
console.log(`${NTR} matchs d'apprentissage (${TR.length} exemples), ${NTE} matchs de test (${TE.length} exemples), ${Math.round((Date.now() - t0) / 1000)} s`);
const W = {};
for (const cls of FC.CLASSES) { W[cls] = []; HS.forEach((T, hi) => { const S = TR.filter((s) => s.cls === cls && s.h === hi); W[cls][hi] = S.length > 50 ? fit(S, FC.NF).map((x) => +x.toFixed(4)) : null; }); }
const predW = (s) => { const c = W[s.cls][s.h]; if (!c) return s.v; let x = 0, y = 0; for (let i = 0; i < c.length; i++) { x += c[i] * s.f[i][0]; y += c[i] * s.f[i][1]; } return [x, y]; };
console.log('\nErreur moyenne sur les matchs de test (px ; entre parenthèses : part des cas à plus de 40 px)');
const row = (name, S) => name.padEnd(34) + HS.map((T, hi) => { const X = S.filter((s) => s.h === hi); const a = err(X, () => [0, 0]), b = err(X, (s) => s.v), c = err(X, predW); return ` | ${(T / 60).toFixed(2)} s : immobile ${a.e.toFixed(0)} · vitesse ${b.e.toFixed(0)} (${(b.big * 100).toFixed(0)} %) · APPRISE ${c.e.toFixed(0)} (${(c.big * 100).toFixed(0)} %)`; }).join('');
console.log(row('TOUS', TE));
for (const cls of FC.CLASSES) console.log(row(cls + ` (${TE.filter((s) => s.cls === cls && s.h === 0).length})`, TE.filter((s) => s.cls === cls)));
console.log('\nPoids appris (' + FC.FEATURES.join(', ') + ') :');
for (const cls of FC.CLASSES) console.log(' ' + cls.padEnd(22) + HS.map((T, hi) => `${(T / 60).toFixed(2)} s : ${W[cls][hi] ? W[cls][hi].join(' ') : '–'}`).join('  |  '));
if (WRITE) {
  const all = err(TE.filter((s) => s.h === HS.length - 1), predW), mid = err(TE.filter((s) => s.h === 1), predW);
  const src = fs.readFileSync(path.join(DIR, 'js', 'prevoir.js'), 'utf8'), i = src.indexOf('/*POIDS*/'), j = src.indexOf('/*FIN*/');
  fs.writeFileSync(path.join(DIR, 'js', 'prevoir.js'), src.slice(0, i) + '/*POIDS*/ ' + JSON.stringify({ W, matchs: NTR, exemples: TR.length, erreur: { [HS[1]]: +mid.e.toFixed(1), [HS[HS.length - 1]]: +all.e.toFixed(1) } }) + ' ' + src.slice(j));
  console.log('\nPoids écrits dans js/prevoir.js');
}
