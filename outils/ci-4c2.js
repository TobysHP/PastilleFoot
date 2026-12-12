// Calcul GitHub pour le quatre contre deux (demande.json avec "type": "4c2") : plusieurs recherches optimise-4c2.js en parallèle,
// puis un bilan qui rejoue les réglages trouvés par chacune sur des essais jamais vus, à côté des réglages de départ.
//   node outils/ci.js plan | job <n> | bilan     (ci.js délègue ici quand la demande est de type 4c2)
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), DIR = path.resolve(__dirname, '..');
const D = JSON.parse(fs.readFileSync(path.join(DIR, 'calcul', 'demande.json'), 'utf8')), OUT = path.join(DIR, 'calcul', 'out'), cmd = process.argv[2];
if (D.type === 'echelle') { process.env.OPT_MODE = 'echelle'; if (D.barreaux) process.env.OPT_RUNGS = D.barreaux; }   // recherche des réglages du joueur en possession sur l'échelle des supériorités numériques
if (D.exercice) process.env.OPT_DRILL = D.exercice;   // quatreDeux (par défaut) ou quatreDeuxOriente
const ORIENTE = D.exercice === 'quatreDeuxOriente', ECH = D.type === 'echelle';
const jobs = []; for (const g of D.groupes) for (let i = 0; i < g.jobs; i++) jobs.push({ id: jobs.length, groupe: g.nom, keys: g.keys || '', essais: g.essais || 48, candidats: g.candidats || 20 });
if (cmd === 'plan') {
  const line = 'matrix=' + JSON.stringify({ job: jobs.map((j) => j.id) });
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, line + '\n');
  console.log(`${D.nom} : ${jobs.length} recherches « quatre contre deux » de ${D.minutes} min — ` + D.groupes.map((g) => `${g.jobs} × ${g.nom}`).join(', '));
} else if (cmd === 'job') {
  const j = jobs[+process.argv[3]]; if (!j) { console.error('recherche inconnue'); process.exit(1); }
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, `job-${j.id}.meta.json`), JSON.stringify(j));
  const env = { ...process.env, OPT_OUT: path.join(OUT, `job-${j.id}.json`), OPT_LOG: path.join(OUT, `job-${j.id}.log`), OPT_CORES: String(os.cpus().length) };
  if (j.keys) env.OPT_KEYS = j.keys; else delete env.OPT_KEYS;
  if (D.fixe) env.OPT_FIX = JSON.stringify(D.fixe); if (D.depart) env.OPT_START = JSON.stringify(D.depart);
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, 'optimise-4c2.js'), String(D.minutes), String(j.essais), String(j.candidats)], { stdio: 'inherit', cwd: DIR, env });
  process.exit(r.status || 0);
} else if (cmd === 'bilan') {
  const NS = (D.bilan && D.bilan.essais) || 300, NW = Math.max(1, os.cpus().length), workers = Array.from({ length: NW }, () => cp.fork(path.join(__dirname, 'optimise-4c2.js'), ['worker']));
  const cands = [{ nom: 'réglages de départ', params: {} }];
  for (const j of jobs) { const f = path.join(OUT, `job-${j.id}.json`); if (!fs.existsSync(f)) continue; const st = JSON.parse(fs.readFileSync(f, 'utf8')); cands.push({ nom: `recherche ${j.id} (${j.groupe}, ${st.gen} générations)`, job: j.id, groupe: j.groupe, gen: st.gen, params: { ...(D.fixe || {}), ...st.mean }, hist: st.hist }); }
  const seeds = Array.from({ length: NS }, (_, i) => 500000 + i), chunk = Math.ceil(NS / 4), tasks = [];
  cands.forEach((c, ci) => { for (let k = 0; k < NS; k += chunk) tasks.push({ ci, params: c.params, seeds: seeds.slice(k, k + chunk) }); });
  let next = 0, done = 0; const acc = cands.map(() => ({ losses: 0, passes: 0, clean: 0, n: 0 }));
  const finish = () => {
    cands.forEach((c, i) => { const a = acc[i]; c.pertes = +(a.losses / a.n).toFixed(3); c.passes = +(a.passes / a.n).toFixed(1); c.propres = +(a.clean / a.n).toFixed(3); });
    const rank = cands.slice().sort((a, b) => a.pertes - b.pertes), dir = path.join(DIR, 'calcul', 'resultats', D.nom); fs.mkdirSync(dir, { recursive: true });
    const md = [`# Bilan ${D.nom}` + (process.env.CALCUL_RUN ? ` (calcul n° ${process.env.CALCUL_RUN})` : ''), '', (ECH ? `Échelle des supériorités numériques (${process.env.OPT_RUNGS || 'sup21,sup31,sup32'}), tout le monde joué par le cerveau du match, joueur en possession allumé. Chaque jeu de réglages est rejoué sur ${NS} passages jamais vus. « Coût » : 0 si but, sinon 1 moins la moitié du chemin parcouru ; « Buts » : part de situations qui finissent par un but.` : ORIENTE ? `Quatre contre deux orienté (8 ballons à amener dans la zone), défenseurs en paire niveau 100. Chaque jeu de réglages est rejoué sur ${NS} passages jamais vus pendant les recherches. « Perdus » compte les ballons non amenés dans la zone sur 8, plus 0,05 par seconde mise en moyenne.` : `Quatre contre deux, défenseurs en paire niveau 100. Chaque jeu de réglages est rejoué sur ${NS} essais de 20 s jamais vus pendant les recherches.`), '',
      (ECH ? '| Réglages | Coût | Buts (part) | Passages à 8 buts sur 8 |' : ORIENTE ? '| Réglages | Ballons perdus sur 8 | (sans objet) | Passages à 8 sur 8 |' : '| Réglages | Ballons perdus par 20 s | Passes | Essais sans perte |'), '|---|---|---|---|', ...rank.map((c) => `| ${c.nom} | ${c.pertes.toFixed(2)} | ${c.passes} | ${(100 * c.propres).toFixed(0)} % |`), '',
      '## Meilleurs réglages', '', '```', JSON.stringify(Object.fromEntries(Object.entries(rank[0].params).map(([k, v]) => [k, +(+v).toFixed(3)]))), '```', ''].join('\n');
    fs.writeFileSync(path.join(dir, 'bilan.md'), md); fs.writeFileSync(path.join(dir, 'bilan.json'), JSON.stringify({ nom: D.nom, essais: NS, classement: rank.map((c) => ({ nom: c.nom, job: c.job, groupe: c.groupe, gen: c.gen, pertes: c.pertes, passes: c.passes, propres: c.propres, params: c.params, hist: c.hist })) }, null, 1));
    console.log(md); for (const w of workers) w.kill(); process.exit(0);
  };
  const feed = (w) => { if (next >= tasks.length) return; const id = next++; w.send({ id, params: tasks[id].params, seeds: tasks[id].seeds }); };
  for (const w of workers) { w.on('message', (r) => { const t = tasks[r.id], a = acc[t.ci], n = t.seeds.length; a.losses += r.losses * n; a.passes += r.passes * n; a.clean += r.clean * n; a.n += n; if (++done === tasks.length) finish(); else feed(w); }); feed(w); }
}
