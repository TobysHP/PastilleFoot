// Carte de valeur du terrain (« menace attendue »), apprise sur NOS matchs simulés au niveau 100.
// 1) node outils/carte-valeur.js sim <nb matchs> <graine de départ> <fichier.json>   → compte les transitions
// 2) node outils/carte-valeur.js carte <a.json> <b.json> …                           → résout et écrit js/valeur.js
// Modèle : toutes les DT images, l'état = (équipe qui a le ballon, case où il est). D'un état, le ballon reste chez nous
// dans une autre case, passe à l'adversaire, ou il y a but (pour ou contre). On en tire deux cartes, vues de l'équipe
// qui attaque vers la droite, symétriques haut/bas :
//   att[c] = chance de marquer avant de perdre le ballon (possession en cours)
//   net[c] = (buts pour − buts contre) attendus dans les ~15 s qui suivent : perdre le ballon près de son but coûte cher
global.window = global;
const fs = require('fs'), path = require('path'), dir = path.resolve(__dirname, '..');
const NX = 16, NY = 12, DT = 20, GAMMA = Math.pow(0.5, DT / (10 * 60));   // demi-vie de 10 s
const mode = process.argv[2];

if (mode === 'sim') {
  for (const f of ['engine', 'profiles', 'coach', 'ai', 'gestes', 'decision']) require(dir + '/js/' + f + '.js');
  const P = PF.profiles, E = PF.engine, F = PF.F, N = +process.argv[3] || 20, S0 = +process.argv[4] || 1, out = process.argv[5];
  const NC = NX * NY, C = { n: new Float64Array(NC), keep: new Float64Array(NC * NC), lose: new Float64Array(NC * NC), gf: new Float64Array(NC), ga: new Float64Array(NC), matches: 0, goals: 0 };
  function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  // case vue de l'équipe « team » (elle attaque vers +x dans son repère)
  const cell = (b, team) => { const s = team === 0 ? 1 : -1, x = Math.max(0, Math.min(NX - 1, Math.floor((b.x * s + F.W) / (2 * F.W) * NX))), y = Math.max(0, Math.min(NY - 1, Math.floor((b.y * s + F.H) / (2 * F.H) * NY))); return y * NX + x; };
  for (let k = 0; k < N; k++) {
    Math.random = mulberry(S0 + k);
    const mk = (n) => { const p = { name: n, poste: '', attr: {} }; for (const a of P.ATTRS) p.attr[a.k] = 50; P.setOverall(p, 100); return p; };
    // format : CARTE_FMT="5,0" = 5 contre 5 sans gardien (format de référence depuis le 11 déc.) ; par défaut l'ancien 6 contre 6 avec gardiens
    const [NPL, GK, TER] = (process.env.CARTE_FMT || '6,1,1').split(',').map(Number), ids = Array.from({ length: NPL }, (_, i) => i);
    E.setField(TER || 1);
    const m = E.createMatch([ids.map((i) => mk('A' + i)), ids.map((i) => mk('B' + i))], { minutes: 3, roles: E.format(NPL, !!GK) });
    let prev = null, goal = null, koT = 0;        // prev = { team, c } à l'échantillon précédent ; koT = image du dernier coup d'envoi
    while (!m.over && m.tick < 3 * 3600 + 600) {
      E.step(m, PF.ai.think(m));
      for (const e of m.events) if (e.type === 'goal') goal = e.team;
      if (goal != null) { if (prev) { (goal === prev.team ? C.gf : C.ga)[prev.c]++; C.n[prev.c]++; } C.goals++; prev = null; goal = null; continue; }
      if (m.phase !== 'play' || m.kickoff || !m.lastTouch) { prev = null; koT = m.tick; continue; }
      if (m.tick - koT < 360) { prev = null; continue; }   // les 6 s après un coup d'envoi ne comptent pas (situation à part)
      if (m.tick % DT) continue;
      const team = m.lastTouch.team, c = cell(m.ball, team);
      if (prev) { C.n[prev.c]++; if (team === prev.team) C.keep[prev.c * NC + c]++; else C.lose[prev.c * NC + c]++; }   // « lose » : case vue du NOUVEAU possesseur
      prev = { team, c };
    }
    C.matches++;
  }
  fs.writeFileSync(out, JSON.stringify({ NX, NY, DT, n: [...C.n], keep: [...C.keep], lose: [...C.lose], gf: [...C.gf], ga: [...C.ga], matches: C.matches, goals: C.goals, koSkip: true }));
  console.log(`${C.matches} matchs, ${C.goals} buts → ${out}`);
} else if (mode === 'carte') {
  const NC = NX * NY, n = new Float64Array(NC), keep = new Float64Array(NC * NC), lose = new Float64Array(NC * NC), gf = new Float64Array(NC), ga = new Float64Array(NC); let matches = 0, goals = 0;
  let koFix = false;
  for (const f of process.argv.slice(3)) { const d = JSON.parse(fs.readFileSync(f)); if (!d.koSkip) koFix = true; matches += d.matches; goals += d.goals; for (let i = 0; i < NC; i++) { n[i] += d.n[i]; gf[i] += d.gf[i]; ga[i] += d.ga[i]; } for (let i = 0; i < NC * NC; i++) { keep[i] += d.keep[i]; lose[i] += d.lose[i]; } }
  // symétrie haut/bas : on additionne chaque case et son miroir
  const my = (c) => (NY - 1 - Math.floor(c / NX)) * NX + (c % NX);
  const sym1 = (a) => { const o = new Float64Array(NC); for (let c = 0; c < NC; c++) o[c] = a[c] + a[my(c)]; return o; };
  const sym2 = (a) => { const o = new Float64Array(NC * NC); for (let c = 0; c < NC; c++) for (let d = 0; d < NC; d++) o[c * NC + d] = a[c * NC + d] + a[my(c) * NC + my(d)]; return o; };
  const N1 = sym1(n), K = sym2(keep), L = sym2(lose), GF = sym1(gf), GA = sym1(ga);
  let att = new Float64Array(NC), net = new Float64Array(NC);
  for (let it = 0; it < 400; it++) {
    const a2 = new Float64Array(NC), n2 = new Float64Array(NC);
    for (let c = 0; c < NC; c++) {
      if (!N1[c]) continue;
      let sa = GF[c], sn = GF[c] - GA[c];
      for (let d = 0; d < NC; d++) { const k = K[c * NC + d], l = L[c * NC + d]; if (k) { sa += k * att[d]; sn += GAMMA * k * net[d]; } if (l) sn -= GAMMA * l * net[d]; }
      a2[c] = sa / N1[c]; n2[c] = sn / N1[c];
    }
    att = a2; net = n2;
  }
  // cases jamais visitées : valeur de la voisine la plus proche qui en a une
  const fill = (a) => { for (let c = 0; c < NC; c++) if (!N1[c]) { let bd = 1e9; for (let d = 0; d < NC; d++) if (N1[d]) { const dd = Math.hypot((c % NX) - (d % NX), Math.floor(c / NX) - Math.floor(d / NX)); if (dd < bd) { bd = dd; a[c] = a[d]; } } } return a; };
  fill(att); fill(net);
  // anciens comptages (coups d'envoi inclus) : les 4 cases autour du point central sont faussées par les engagements
  // → on les remplace par une interpolation entre leurs voisines de gauche et de droite
  if (koFix) for (const a of [att, net]) for (const y of [NY / 2 - 1, NY / 2]) { const l = a[y * NX + NX / 2 - 2], r2 = a[y * NX + NX / 2 + 1]; a[y * NX + NX / 2 - 1] = l + (r2 - l) / 3; a[y * NX + NX / 2] = l + 2 * (r2 - l) / 3; }
  const r = (a) => '[' + [...a].map((x) => +x.toFixed(4)).join(',') + ']';
  const js = `/* Carte de valeur du terrain, apprise sur ${matches} matchs simulés (6 contre 6, niveau 100, ${goals} buts). Fichier généré par outils/carte-valeur.js.
   Vue de l'équipe qui attaque vers la droite ; ${NX} colonnes × ${NY} lignes.
   att = chance de marquer avant de perdre le ballon ; net = buts pour − contre attendus dans les ~15 s. */
(function () {
  const PF = (window.PF = window.PF || {});
  const M = { NX: ${NX}, NY: ${NY}, matches: ${matches}, goals: ${goals},
    att: ${r(att)},
    net: ${r(net)},
    n: ${'[' + [...N1].join(',') + ']'} };
  PF.valueMap = M;
})();
`;
  const cible = process.env.CARTE_OUT || 'js/valeur.js';   // CARTE_OUT=js/valeur-essai.js : écrire à côté, sans toucher au jeu
  fs.writeFileSync(path.join(dir, cible), js);
  console.log(`${matches} matchs, ${goals} buts → ${cible}`);
  const show = (a, k) => { for (let y = 0; y < NY / 2; y++) console.log([...a.slice(y * NX, y * NX + NX)].map((x) => (x * k).toFixed(1).padStart(6)).join('')); };
  console.log('att (% de marquer avant de perdre le ballon), moitié haute :'); show(att, 100);
  console.log('net (×100) :'); show(net, 100);
  console.log('échantillons :'); show(N1, 1);
}
