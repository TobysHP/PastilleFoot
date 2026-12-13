// La mesure de l'exercice « conduire le ballon de A à B ». L'exercice lui-même est celui du labo (js/drills4.js, « condAB », onglet « Nouveau joueur ») :
// ce qui est mesuré ici est exactement ce qu'on y voit. Il sert à mesurer le geste écrit de conduite (le chiffre à battre) puis, plus tard, à juger un geste appris.
// Le réseau de décision n'y joue pas : l'exercice impose le point B.
//   node conduite-ab.js [mode] [N=1000] [sortie.json]      N = nombre de passages de 8 trajets
//     mode « point » : le point B est donné une fois, le geste refait son tracé depuis le ballon à chaque image (ce que joue le labo)
//     mode « trace » : le point B est donné une fois, avec le tracé ballon → B fixé à ce moment-là
//     mode « dir10 » : comme le réseau de décision d'aujourd'hui : toutes les 10 images, un nouveau point à 150 px du ballon dans la direction de B
//     mode « appris » : le geste appris (js/geste-vers.js) ; ses poids sont ceux du labo (js/geste-vers-poids.js), ou le fichier donné en 4e argument
//   node conduite-ab.js compare a.json b.json            → les deux mesures trajet par trajet (mêmes graines)
// Graines : S0 + n° de passage (S0 = 7 000 000 par défaut ; l'entraînement d'un geste appris prendra des graines sous 1 000 000).
// La note : le nombre d'images entre l'apparition de B et l'arrivée (ballon à moins de 25 px de B et à moins de 45 px d'elle).
// Les limites : ballon à plus de 60 px d'elle = perdu ; 600 images = hors temps. Le reste est affiché, pas noté.
// (La première version de cet outil, du 13 décembre à midi, avait ses propres situations : dépôt 739e7a0. Ses résultats sont dans mesures/conduite-ab-ecrit-*.json.)
const path = require('path'), fs = require('fs'); global.window = global;
const LAB = process.env.LAB || path.resolve(__dirname, '../..');
for (const f of ['engine', 'profiles', 'coach', 'valeur', 'ai', 'gestes', 'drills', 'drills2', 'drills3', 'decision', 'drills4', 'possession', 'policy', 'geste-vers']) require(LAB + '/js/' + f + '.js');
PF.engine.setField(2);                                         // le terrain standard, 1 520 × 680 px
if (process.env.REBOND) { const [e, lat] = process.env.REBOND.split(',').map(Number); PF.config.rebond = { e, lat: lat || 0 }; }   // REBOND=e[,lat] : essayer un rebond fixe joueuse-ballon (mesure du 13 décembre)
const P = PF.profiles, EXO = PF.drills.DRILLS.condAB, AB = EXO.AB, S0 = +process.env.S0 || 7000000;
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// un passage : l'exercice du labo créé avec cette graine, joué jusqu'au bout ; renvoie ses 8 trajets
function passage(graine, mode) {
  EXO.mode = mode === 'appris' ? 'point' : mode; EXO.after = 1; // pas de pause entre deux trajets : elle ne sert qu'à l'affichage
  Math.random = mulberry(graine + 17); const pr = { name: 'T', poste: '', attr: {} }; for (const a of P.ATTRS) pr.attr[a.k] = 50; P.setOverall(pr, 100);
  const d = PF.drills.create('condAB', pr, graine * 7919, {}); d.appris = mode === 'appris'; let n = 0; while (!d.done && n++ < 20000) PF.drills.tick(d);
  return d.results.map((r) => ({ s: graine, ...r })); }
const med = (v, q = 0.5) => { if (!v.length) return NaN; const s = v.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

if (require.main === module && process.argv[2] === 'compare') {
  const lit = (f) => { const J = JSON.parse(fs.readFileSync(f, 'utf8')), M = new Map(), n = {}; for (const r of J.rows) { n[r[0]] = (n[r[0]] || 0) + 1; M.set(r[0] + ':' + n[r[0]], r); } return M; };
  const A = lit(process.argv[3]), B = lit(process.argv[4]), fams = {}; let na = 0, nb = 0, n = 0;
  for (const [k, a] of A) { const b = B.get(k); if (!b || a[4] === 'sauté' || a[1] !== b[1] || a[2] !== b[2] || a[3] !== b[3]) continue; n++; if (a[4] === 'ok') na++; if (b[4] === 'ok') nb++;
    if (a[4] === 'ok' && b[4] === 'ok') { const g = a[1] + ' ' + (Math.abs(a[3]) === 0 ? 'tout droit' : Math.abs(a[3]) <= 60 ? '30 à 60°' : Math.abs(a[3]) <= 120 ? '90 à 120°' : '150 à 180°'); (fams[g] = fams[g] || []).push([a[5], b[5]]); } }
  console.log(`${n} trajets communs · arrivées : ${na} pour le premier, ${nb} pour le second`);
  let ta = 0, tb = 0, nn = 0; for (const g of Object.keys(fams).sort()) { const v = fams[g], sa = v.reduce((s, x) => s + x[0], 0) / v.length, sb = v.reduce((s, x) => s + x[1], 0) / v.length; ta += sa * v.length; tb += sb * v.length; nn += v.length;
    console.log(`   ${g.padEnd(22)} ${String(v.length).padStart(5)} trajets · ${sa.toFixed(0).padStart(4)} images → ${sb.toFixed(0).padStart(4)} (${sb > sa ? '+' : ''}${(100 * (sb / sa - 1)).toFixed(0)} %) · second plus rapide ${Math.round(100 * v.filter((x) => x[1] < x[0]).length / v.length)} % des fois`); }
  console.log(`   ${'tous'.padEnd(22)} ${String(nn).padStart(5)} trajets · ${(ta / nn).toFixed(0).padStart(4)} images → ${(tb / nn).toFixed(0).padStart(4)} (${tb > ta ? '+' : ''}${(100 * (tb / ta - 1)).toFixed(1)} %)`);
} else if (require.main === module) {
  const mode = process.argv[2] || 'point', N = +process.argv[3] || 1000, out = process.argv[4] && process.argv[4] !== '-' ? process.argv[4] : null; let all = [];
  if (mode === 'appris' && process.env.MARGE) PF.gesteVers.setMarge(+process.env.MARGE);   // MARGE : avantage qu'une touche doit avoir sur le geste écrit pour être prise (0,02 par défaut)
  if (mode === 'appris') { if (process.argv[5]) PF.gesteVers.load(JSON.parse(fs.readFileSync(process.argv[5], 'utf8'))); else require(LAB + '/js/geste-vers-poids.js'); }
  for (let n = 1; n <= N; n++) all = all.concat(passage(S0 + n, mode));
  const rows = all.filter((r) => !r.saute), ok = rows.filter((r) => r.ok), pc = (x, n) => n ? (100 * x / n).toFixed(1) + ' %' : '–', cnt = (f) => rows.filter(f).length;
  console.log(`${mode === 'appris' ? 'geste appris' : 'geste écrit, mode « ' + mode + ' »'} · ${rows.length} trajets (${all.length - rows.length} sautés) · arrivées ${ok.length} (${pc(ok.length, rows.length)}) · ballons perdus ${cnt((r) => r.lost)} · hors temps ${cnt((r) => !r.ok && !r.lost)}`);
  console.log(`   ballon à plus de ${AB.PRES} px d'elle : ${(100 * rows.reduce((x, r) => x + r.loin, 0) / rows.length).toFixed(1)} % du temps · au plus loin ${Math.max(...rows.map((r) => r.dmax)).toFixed(0)} px · à l'arrivée : ballon à ${med(ok.map((r) => r.dArr)).toFixed(0)} px d'elle (médiane), vitesse du ballon ${med(ok.map((r) => r.vArr)).toFixed(2)} px par image`);
  const tab = {};
  for (const fam of ['lancée', 'arrêt', 'libre', 'mur']) { const R = rows.filter((r) => r.fam === fam); if (!R.length) continue; tab[fam] = {};
    console.log(`\n${fam} · ${R.length} trajets · arrivées ${pc(R.filter((r) => r.ok).length, R.length)} · perdus ${R.filter((r) => r.lost).length}`);
    console.log('   images : médiane / 9 trajets sur 10 en moins de (essais)     ' + AB.ANG.map((x) => (x + '°').padStart(15)).join(''));
    for (const D of AB.DIST) { let line = ('   B à ' + String(D).padStart(3) + ' px').padEnd(64); tab[fam][D] = {};
      for (const ang of AB.ANG) { const c = R.filter((r) => r.D === D && r.ang === ang), o = c.filter((r) => r.ok).map((r) => r.t); tab[fam][D][ang] = { n: c.length, ok: o.length, med: med(o), p90: med(o, 0.9), perdus: c.filter((r) => r.lost).length };
        line += (o.length ? `${med(o)}/${med(o, 0.9)} (${c.length})` : c.length ? `– (${c.length})` : '–').padStart(15); }
      console.log(line); }
    console.log('   coût du virage (images de plus que tout droit, moyenne des distances 150 à 400 px) : ' + AB.ANG.slice(1).map((a) => { let s = 0, k = 0; for (const D of [150, 250, 400]) { const x = tab[fam][D][a].med - tab[fam][D][0].med; if (!isNaN(x)) { s += x; k++; } } return a + '° ' + (k ? '+' + Math.round(s / k) : '–'); }).join(' · ')); }
  if (out) fs.writeFileSync(out, JSON.stringify({ mode, N: rows.length, ...AB, S0, tab, rows: all.map((r) => [r.s, r.fam, r.D, r.ang * r.sg, r.ok ? 'ok' : r.lost ? 'perdu' : r.saute ? 'sauté' : 'temps', r.t, +r.loin.toFixed(3), +r.dmax.toFixed(1)]) }));
}
module.exports = { passage, AB, mulberry };
