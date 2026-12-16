// Pastille Foot · marche 1 (Pierre, 16 décembre, 13 h 57) : préparer les départs « au milieu d'un trajet du TAS » pour l'entraînement de la passe.
//   node outils/conduite/tas-departs.js sortie.json.gz [exos=passe4,passe5] [gain=10]
// Lit tous les trajets de calcul/tas/*/<exo>-tache*.json.gz, rejoue chacun dans l'exercice du labo et garde ceux où le TAS passe en une seule frappe
// et arrive au moins « gain » images avant le réseau. Pour chacun : k, l'image de la frappe, et les touches du TAS des images 0 à k.
// À l'entraînement (es.js, TAS_DEPART=ce fichier), le TAS joue les images 0 à k − 1 − recul et le réseau prend la suite : au recul 0 il n'a plus qu'à frapper,
// puis le recul grandit jusqu'à ce qu'il joue tout le trajet. Ce n'est pas une règle du jeu : c'est une façon de choisir d'où partent les essais.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), I = require('./imite.js'); require('../../js/passe-reseau.js');
const { joue } = I, out = process.argv[2], EX = (process.argv[3] || 'passe4,passe5').split(','), GAIN = +process.argv[4] || 10, base = path.resolve(__dirname, '../../calcul/tas'), res = {};
for (const exo of EX) { const parG = {}; let lus = 0;
  for (const lot of fs.readdirSync(base)) { const dir = path.join(base, lot); if (!fs.statSync(dir).isDirectory()) continue;
    for (const f of fs.readdirSync(dir)) if (f.startsWith(exo + '-tache') && f.endsWith('.json.gz')) for (const r of JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, f)))).res) { lus++;
      if (!r.tas || !r.seq || (r.reseau && r.reseau - r.tas < GAIN)) continue; const [g, i] = r.cle.split(':').map(Number); (parG[g] || (parG[g] = {}))[i] = r; } }
  const garde = {}; let n = 0, sR = 0, sT = 0, sK = 0, rejeu = 0;
  for (const g of Object.keys(parG).map(Number)) { const S = parG[g], E = {};
    // rejeu : le TAS où on a son trajet, rien ailleurs ; on note l'image de chaque frappe réelle (le verrou ne se pose que si le ballon est frappé)
    const rows = joue(exo, [g], (c) => { const s = S[c.i]; return (s && s.seq[c.img]) || [0, 0, 0, 0, 0]; }, (c) => { const e = E[c.i] || (E[c.i] = { k: [], lock: false }); if (c.p.lock && !e.lock) e.k.push(c.img - 1); e.lock = !!c.p.lock; });
    for (const r of rows) { const s = S[r.i], e = E[r.i]; if (!s) continue; if (r.ok && r.t === s.tas) rejeu++;
      if (!r.ok || r.t !== s.tas || !e || e.k.length !== 1 || e.k[0] < 1) continue;   // une seule frappe dans tout le trajet, rejeu identique au temps enregistré
      (garde[g] || (garde[g] = {}))[r.i] = { k: e.k[0], t: s.tas, r: s.reseau || null, seq: s.seq.slice(0, e.k[0] + 1) }; n++; sR += s.reseau || 600; sT += s.tas; sK += e.k[0]; } }
  res[exo] = garde;
  console.log(`${exo} · ${lus} trajets lus · ${Object.values(parG).reduce((s, x) => s + Object.keys(x).length, 0)} où le TAS gagne au moins ${GAIN} images · rejeu identique ${rejeu} · gardés (une seule frappe) ${n} sur ${Object.keys(garde).length} parcours · réseau ${(sR / n).toFixed(0)} images → TAS ${(sT / n).toFixed(0)} · frappe à l'image ${(sK / n).toFixed(0)} en moyenne`);
}
fs.writeFileSync(out, zlib.gzipSync(JSON.stringify({ date: new Date().toISOString().slice(0, 16), gain: GAIN, exos: res })));
console.log('écrit', out, (fs.statSync(out).size / 1e6).toFixed(1), 'Mo');
