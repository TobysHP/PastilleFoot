// Entraînement du nouveau joueur sur les machines de GitHub (voir .github/workflows/reseau.yml et calcul/reseau.json).
//   node outils/reseau/ci-reseau.js plan      → la liste des variantes à entraîner en parallèle (une par machine)
//   node outils/reseau/ci-reseau.js job <n>   → une variante : des tours (collecte sur tous les cœurs → entraînement → banc) jusqu'à la fin du temps
//   node outils/reseau/ci-reseau.js bilan     → rejoue le meilleur réseau de chaque variante sur des situations jamais vues, écrit calcul/resultats/<nom>/
// calcul/reseau.json : { nom, etape, minutes, episodes (par cœur et par tour), fenetre (tours d'exemples gardés), variantes: [{ nom, etape (facultatif), depart (fichier de poids ou null), env: { GAMMA, LR, HE, HT, DEPTH, EPS, NT, NC, ITERS, PAS } }] }
// Rien n'est appliqué automatiquement : le bilan range les poids dans calcul/resultats/<nom>/, on décide ensuite.
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const DIR = path.resolve(__dirname, '../..'), D = JSON.parse(fs.readFileSync(path.join(DIR, 'calcul', 'reseau.json'), 'utf8')), OUT = path.join(DIR, 'calcul', 'out'), DATA = path.join(DIR, 'calcul', 'data');
const cmd = process.argv[2], here = (f) => path.join(__dirname, f), min = () => (Date.now() - T0) / 60000, T0 = Date.now();
const run = (bin, args, env) => cp.execFileSync(bin, args, { env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'inherit'] });
const banc = (poids, n, s0, env, etape) => { const o = run('node', [here('banc.js'), poids], { ...(env || {}), ETAPE: String(etape || D.etape), N: String(n), S0: String(s0) }), m = /(\d+) buts sur (\d+)/.exec(o); return { buts: +m[1], n: +m[2], texte: o.trim() }; };

if (cmd === 'plan') {
  const line = 'matrix=' + JSON.stringify({ job: D.variantes.map((_, i) => i) });
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, line + '\n');
  console.log(`${D.nom} : étape ${D.etape}, ${D.variantes.length} variantes de ${D.minutes} min — ` + D.variantes.map((v) => v.nom).join(', '));
} else if (cmd === 'job') {
  const n = +process.argv[3], v = D.variantes[n], J = path.join(OUT, 'job-' + n), cores = +process.env.COEURS || os.cpus().length, env = Object.fromEntries(Object.entries(v.env || {}).map(([k, x]) => [k, String(x)]));
  fs.mkdirSync(J, { recursive: true }); fs.mkdirSync(DATA, { recursive: true });
  const ET = v.etape || D.etape;   // une variante peut s'entraîner sur une autre étape que celle de la demande
  let dep = v.depart ? path.join(DIR, v.depart) : null, tour = 0, dernier = 0; const hist = [], tours = []; let best = { buts: -1 };
  const log = (s) => { console.log(s); fs.appendFileSync(path.join(J, 'journal.log'), s + '\n'); };
  log(`${D.nom} · variante ${v.nom} · étape ${ET} · ${cores} cœurs · départ ${v.depart || 'de zéro'} · ${JSON.stringify(v.env || {})}`);
  if (dep) { const b = banc(dep, 40, 1000000, env, ET); log(`départ : ${b.buts} buts sur ${b.n}`); hist.push({ tour: 0, buts: b.buts, n: b.n }); }
  (async () => {
    while (min() + dernier * 1.3 + 2 < D.minutes) {
      const t1 = min(); tour++;
      const eps = tour === 1 ? (dep ? Math.max(+env.EPS || 0.3, 0.5) : 1) : (env.EPS || '0.3'), N = D.episodes * (tour === 1 ? 2 : 1), files = [];
      await Promise.all(Array.from({ length: cores }, (_, c) => new Promise((ok, ko) => { const f = path.join(DATA, `t${tour}-c${c}.jsonl`); files.push(f);
        const p = cp.spawn('node', [here('collecte.js')], { env: { ...process.env, ...env, ETAPE: String(ET), N: String(N), S0: String(tour * 12000 + c * 2500), EPS: String(eps), OUT: f, ...(dep ? { POIDS: dep } : {}) }, stdio: ['ignore', 'pipe', 'inherit'] });
        let o = ''; p.stdout.on('data', (x) => { o += x; }); p.on('exit', (code) => code ? ko(new Error('collecte ' + code)) : ok(o)); })));
      tours.push(files); const garde = tours.slice(-(D.fenetre || 8)).flat(); for (const old of tours.slice(0, -(D.fenetre || 8)).flat()) if (fs.existsSync(old)) fs.unlinkSync(old);
      const poids = path.join(J, `p-${tour}.json`), o = run('python3', [here('train.py'), poids, ...garde], { ...env, DEPART: dep || '', THREADS: String(cores) });
      const cal = (/Tirs mis de côté : .*/.exec(o) || [''])[0]; dep = poids;
      const b = banc(poids, 40, 1000000, env, ET); hist.push({ tour, buts: b.buts, n: b.n, min: Math.round(min()) });
      if (b.buts > best.buts) { best = { buts: b.buts, n: b.n, tour }; fs.copyFileSync(poids, path.join(J, 'meilleur.json')); }
      fs.copyFileSync(poids, path.join(J, 'dernier.json')); const prev = path.join(J, `p-${tour - 2}.json`); if (fs.existsSync(prev)) fs.unlinkSync(prev);
      dernier = min() - t1; log(`tour ${tour} (${dernier.toFixed(1)} min, ${garde.length} fichiers d'exemples) : ${b.buts} buts sur ${b.n} · ${cal} · ${b.texte.split('\n')[1].trim()}`);
    }
    for (const f of fs.readdirSync(J)) if (/^p-\d+\.json$/.test(f)) fs.unlinkSync(path.join(J, f));
    fs.writeFileSync(path.join(J, 'job.json'), JSON.stringify({ id: n, nom: v.nom, etape: ET, depart: v.depart || null, env: v.env || {}, tours: tour, meilleur: best, hist }));
    log(`fini : ${tour} tours, meilleur ${best.buts} sur ${best.n} au tour ${best.tour}`);
  })().catch((e) => { console.error(e); process.exit(1); });
} else if (cmd === 'bilan') {
  const RES = path.join(DIR, 'calcul', 'resultats', D.nom); fs.mkdirSync(RES, { recursive: true }); const rows = [];
  for (const d of fs.existsSync(OUT) ? fs.readdirSync(OUT) : []) { const jf = path.join(OUT, d, 'job.json'); if (!fs.existsSync(jf)) continue; const j = JSON.parse(fs.readFileSync(jf, 'utf8'));
    for (const quoi of ['meilleur', 'dernier']) { const p = path.join(OUT, d, quoi + '.json'); if (!fs.existsSync(p)) continue;
      const b = banc(p, +(D.bilan && D.bilan.passages) || 80, 5000000, Object.fromEntries(Object.entries(j.env || {}).map(([k, x]) => [k, String(x)])), j.etape), dist = b.texte.split('\n')[1].trim(); let exo = '';
      for (const k of (D.bilan && D.bilan.exercices) || []) { const [key, cache] = k.split(':'); exo += run('node', [here('exo.js'), p, key], { ...Object.fromEntries(Object.entries(j.env || {}).map(([k, x]) => [k, String(x)])), ...(cache ? { CACHE: '1' } : {}) }).trim().replace(/ · nouveau joueur seul : /, cache ? ' (défenseur caché) : ' : ' : ').split(' · ')[0] + ' ; '; }
      rows.push({ variante: j.nom, etape: j.etape || D.etape, quoi, tours: j.tours, buts: b.buts, n: b.n, dist, exo, env: j.env, depart: j.depart, hist: j.hist, fichier: `poids-${j.nom}-${quoi}.json` }); fs.copyFileSync(p, path.join(RES, `poids-${j.nom}-${quoi}.json`)); }
    fs.copyFileSync(path.join(OUT, d, 'journal.log'), path.join(RES, `journal-${j.nom}.log`)); }
  rows.sort((a, b) => b.buts / b.n - a.buts / a.n);
  const md = [`# Entraînement ${D.nom}` + (process.env.CALCUL_RUN ? ` (calcul n° ${process.env.CALCUL_RUN})` : ''), '', `Étape ${D.etape} du nouveau joueur. Chaque variante a tourné ${D.minutes} min (collecte, entraînement, banc). Ci-dessous, le meilleur et le dernier réseau de chaque variante, rejoués sur ${(+(D.bilan && D.bilan.passages) || 80) * 8} situations jamais vues.`, '',
    '| Variante | Réseau | Tours | Buts | Selon la distance de départ | Autres exercices |', '|---|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.variante} (étape ${r.etape}) | ${r.quoi} | ${r.tours} | ${r.buts} sur ${r.n} (${(100 * r.buts / r.n).toFixed(1)} %) | ${r.dist.replace('selon la distance de départ : ', '')} | ${r.exo} |`), '',
    '## Progression par tour (buts sur 320 au banc de suivi)', '', ...[...new Set(rows.map((r) => r.variante))].map((v) => `- ${v} : ` + rows.find((r) => r.variante === v).hist.map((h) => h.buts).join(', ')), ''];
  fs.writeFileSync(path.join(RES, 'bilan.md'), md.join('\n')); fs.writeFileSync(path.join(RES, 'bilan.json'), JSON.stringify({ nom: D.nom, etape: D.etape, classement: rows }, null, 1));
  console.log(md.join('\n'));
}
