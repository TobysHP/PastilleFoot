// Pastille Foot · un lot de TAS sur une machine de GitHub : calcule, pendant le temps demandé, le meilleur trajet trouvé pour le plus de situations possible d'un palier.
//   CONF=calcul/tas.json node outils/conduite/tas-lot.js <n° de tâche>
// calcul/tas.json : { nom, minutes, essais, graine0, taches: [{ exo, poids }, …] }. La tâche n° k prend taches[k − 1], lance un processus par cœur, chacun enchaîne les
// parcours (8 situations par parcours, graines propres à la tâche et au cœur) avec outils/conduite/tas.js, puis tout est réuni dans calcul/out/<nom>/<exo>-tache<k>.json.gz.
const fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib'), { spawn } = require('child_process');
const conf = JSON.parse(fs.readFileSync(process.env.CONF || 'calcul/tas.json', 'utf8')), k = +process.argv[2], T = conf.taches[k - 1]; if (!T) { console.log('pas de tâche n° ' + k); process.exit(0); }
const fin = Date.now() + (+process.env.MINUTES || conf.minutes) * 60000, NC = +process.env.COEURS || os.cpus().length, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-')), res = [];
const ouvrier = (c) => new Promise((ok) => { let n = 0; const suivant = () => { if (Date.now() + 5 * 60000 > fin) return ok();   // on ne commence pas un parcours qui ne finirait pas
  const g0 = conf.graine0 + k * 1000000 + c * 100000 + n++, f = path.join(tmp, `${c}-${n}.json`), p = spawn(process.execPath, [path.join(__dirname, 'tas.js'), T.exo, T.poids, f, '1', String(conf.essais), String(g0)], { env: { ...process.env, SEQ: '1' }, stdio: 'ignore' });
  p.on('exit', () => { try { for (const r of JSON.parse(fs.readFileSync(f, 'utf8')).res) res.push(r); } catch (e) { /* parcours perdu */ } suivant(); }); }; suivant(); });
Promise.all(Array.from({ length: NC }, (_, c) => ouvrier(c))).then(() => { const dir = path.join('calcul', 'out', conf.nom); fs.mkdirSync(dir, { recursive: true });
  const ok = res.filter((r) => r.reseau && r.tas), m = (f) => Math.round(ok.reduce((s, r) => s + f(r), 0) / (ok.length || 1));
  fs.writeFileSync(path.join(dir, `${T.exo}-tache${k}.json.gz`), zlib.gzipSync(JSON.stringify({ exo: T.exo, poids: T.poids, essais: conf.essais, graine0: conf.graine0, tache: k, res })));
  fs.writeFileSync(path.join(dir, `${T.exo}-tache${k}.txt`), `${T.exo} · tâche ${k} · ${res.length} situations · réseau ${m((r) => r.reseau)} images · meilleur trouvé ${m((r) => r.tas)} · ${NC} cœurs\n`);
  console.log(fs.readFileSync(path.join(dir, `${T.exo}-tache${k}.txt`), 'utf8')); });
