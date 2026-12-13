// Collecte d'exemples pour le geste appris « amener le ballon vers un point B » (js/geste-vers.js), dans l'exercice du labo « De A à B » (condAB).
//   node geste-ab.js sortie [N=8000] [poids.json] [EPS=0.12]      → sortie.q.bin (et sortie.v.bin si VW=1)
// On joue l'exercice. À chaque décision (toutes les 3 images), une situation sur PREC est enregistrée : on en fait 54 copies, une par touche possible,
// on joue la touche pendant 3 images et on note où elle mène (situation d'arrivée, ou fin : arrivée en B = 1, ballon perdu ou hors temps = 0).
// Qui fait avancer l'exercice entre deux enregistrements : le geste écrit (une fois sur PW, toujours s'il n'y a pas de poids) ou le geste appris,
// avec de temps en temps (EPS) une touche au hasard tenue 1 à 5 décisions, pour visiter des situations que ni l'un ni l'autre ne produit.
// VW=1 : on mesure aussi ce que vaut le geste écrit. Depuis la situation enregistrée, et depuis l'arrivée de 4 touches tirées au hasard, on laisse le
// geste écrit finir le trajet : chaque situation traversée reçoit la note GAMMA^(décisions avant l'arrivée), 0 s'il n'arrive pas. C'est le point de
// départ de l'apprentissage : le réseau commence par chercher, à chaque instant, une touche qui mène à une situation meilleure pour le geste écrit.
// Graines : S0 + n° de passage ; l'entraînement prend S0 < 1 000 000, les mesures 1 000 000 (suivi) et 7 000 000 (bilan).
const path = require('path'), fs = require('fs'); global.window = global;
const LAB = process.env.LAB || path.resolve(__dirname, '../..');
for (const f of ['engine', 'profiles', 'coach', 'valeur', 'ai', 'gestes', 'drills', 'drills2', 'drills3', 'decision', 'drills4', 'possession', 'policy', 'geste-vers']) require(LAB + '/js/' + f + '.js');
PF.engine.setField(2);
const P = PF.profiles, DR = PF.drills, EXO = DR.DRILLS.condAB, G = PF.gesteVers, NO = G.NO, NA = G.NA, REP = G.REP;
const GAMMA = +process.env.GAMMA || 0.985, PREC = +process.env.PREC || 0.3, PW = process.env.PW != null ? +process.env.PW : 0.25, S0 = +process.env.S0 || 0, VW = process.env.VW === '1', NV = +process.env.NV || 4;
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function copie(o, seen) { if (!seen) seen = new Map(); if (o === null || typeof o !== 'object') return o; const h = seen.get(o); if (h) return h; let c;
  if (Array.isArray(o)) { c = new Array(o.length); seen.set(o, c); for (let i = 0; i < o.length; i++) c[i] = copie(o[i], seen); return c; }
  if (ArrayBuffer.isView(o)) { c = o.slice(); seen.set(o, c); return c; }
  if (o instanceof Map) { c = new Map(); seen.set(o, c); for (const [k, v] of o) c.set(copie(k, seen), copie(v, seen)); return c; }
  if (o instanceof Set) { c = new Set(); seen.set(o, c); for (const v of o) c.add(copie(v, seen)); return c; }
  c = Object.create(Object.getPrototypeOf(o)); seen.set(o, c); for (const k of Object.keys(o)) c[k] = copie(o[k], seen); return c; }
const prof = () => { const pr = { name: 'T', poste: '', attr: {} }; for (const a of P.ATTRS) pr.attr[a.k] = 50; P.setOverall(pr, 100); return pr; };
const vue = (d) => G.obs(d.m.players[0], d.m.ball, d.B), axe = (d) => G.axe(d.m.ball, d.B);
// joue la touche a sur la copie c pendant une décision ; renvoie le résultat du trajet s'il s'est fini, sinon null
function essai(c, a) { const n0 = c.results.length; c.impose = G.touche(a, axe(c)); for (let i = 0; i < REP; i++) { DR.tick(c); if (c.results.length > n0) return c.results[n0]; } return null; }

if (require.main === module) {
  const out = process.argv[2], N = +process.argv[3] || 8000, wf = process.argv[4] && process.argv[4] !== '-' ? process.argv[4] : null, EPS = process.argv[5] != null ? +process.argv[5] : 0.12;
  const net = wf ? JSON.parse(fs.readFileSync(wf, 'utf8')) : null; if (net) G.load(net);
  EXO.after = 1; EXO.mode = 'point';
  const RECQ = NO + NA * (NO + 2), bq = new Float32Array(N * RECQ), bv = []; let nq = 0, s = S0, trajets = 0, t0 = Date.now();
  while (nq < N) { s++; Math.random = mulberry(s + 17); const d = DR.create('condAB', prof(), s * 7919, {}), R = mulberry(s * 31 + 7);
    let nres = -1, k = 0, burst = 0, cur = -1, ecrit = true, garde = 0;
    while (!d.done && nq < N && garde++ < 30000) {
      if (d.results.length !== nres) { nres = d.results.length; k = 0; burst = 0; cur = -1; ecrit = !net || R() < PW; trajets++; }
      if (d.phase !== 'play') { d.impose = null; d.appris = false; DR.tick(d); continue; }
      if (k % REP === 0) {
        if (burst > 0) burst--; else if (R() < EPS) { burst = Math.floor(R() * 5); cur = Math.floor(R() * NA); } else cur = -1;
        if (R() < PREC) {                                      // on enregistre cette situation : les 54 touches essayées chacune sur une copie
          let off = nq * RECQ; bq.set(vue(d), off); off += NO;
          for (let a = 0; a < NA; a++) { const c = copie(d), r = essai(c, a); if (r) { bq[off + NO] = 1; bq[off + NO + 1] = r.ok ? 1 : 0; } else bq.set(vue(c), off); off += NO + 2; }
          nq++;
          if (VW) for (let j = 0; j <= NV; j++) {              // ce que vaut le geste écrit depuis ici (j = 0) et depuis l'arrivée de NV touches au hasard
            const c = copie(d), n0 = c.results.length; if (j > 0 && essai(c, Math.floor(R() * NA))) continue;
            c.impose = null; c.appris = false; c.brs[0].mpcPlan = null; const st = [[vue(c), 0]]; let t = 0, r = null;
            while (!r && t < 700) { DR.tick(c); t++; if (c.results.length > n0) r = c.results[n0]; else if (t % REP === 0) st.push([vue(c), t]); }
            st.forEach(([o, ti], i) => { if (i === 0 || i % 2 === 1) bv.push(...o, r && r.ok ? Math.pow(GAMMA, Math.ceil((t - ti) / REP) - 1) : 0); });
          }
        }
        d.impose = cur >= 0 ? G.touche(cur, axe(d)) : null; d.appris = cur < 0 && !ecrit;
      }
      DR.tick(d); k++;
    }
  }
  fs.writeFileSync(out + '.q.bin', Buffer.from(bq.buffer)); if (VW) fs.writeFileSync(out + '.v.bin', Buffer.from(new Float32Array(bv).buffer));
  console.log(`${nq} situations × ${NA} touches (${trajets} trajets, ${s - S0} passages)` + (VW ? ` · ${bv.length / (NO + 1)} notes du geste écrit` : '') + ` · ${Math.round((Date.now() - t0) / 1000)} s → ${out}`);
}
module.exports = { copie, vue, essai, GAMMA };
