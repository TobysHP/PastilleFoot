// Calcul sur les machines de GitHub (voir .github/workflows/calcul.yml et calcul/demande.json).
//   node outils/ci.js plan        → la liste des recherches à lancer en parallèle (une par machine)
//   node outils/ci.js job <n>     → une recherche (optimise-exercices.js) avec son propre hasard de départ
//   node outils/ci.js bilan       → compare toutes les recherches sur des parcours jamais vus, garde-fous compris,
//                                   et écrit calcul/resultats/<nom>/bilan.md et bilan.json
// Rien n'est appliqué automatiquement : le bilan propose des réglages, on décide ensuite.
const fs = require('fs'), path = require('path'), DIR = path.resolve(__dirname, '..');
const D = JSON.parse(fs.readFileSync(path.join(DIR, 'calcul', 'demande.json'), 'utf8'));
if (D.type === '4c2' || D.type === 'echelle') { require('./ci-4c2.js'); return; }   // recherche sur le quatre contre deux : voir outils/ci-4c2.js
const OUT = path.join(DIR, 'calcul', 'out');
const jobs = []; for (const g of D.groupes) for (let i = 0; i < g.jobs; i++) jobs.push({ id: jobs.length, groupe: g.nom, keys: g.keys });
const cmd = process.argv[2];

if (cmd === 'plan') {
  const line = 'matrix=' + JSON.stringify({ job: jobs.map((j) => j.id) });
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, line + '\n');
  console.log(`${D.nom} : ${jobs.length} recherches de ${D.minutes} min — ` + D.groupes.map((g) => `${g.jobs} × ${g.nom} (${g.keys.split(',').length} réglages)`).join(', '));
} else if (cmd === 'job') {
  const j = jobs[+process.argv[3]]; if (!j) { console.error('recherche inconnue'); process.exit(1); }
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, `job-${j.id}.meta.json`), JSON.stringify({ id: j.id, groupe: j.groupe, keys: j.keys }));
  Object.assign(process.env, { OPT_DRILLS: D.exercices.join(','), OPT_KEYS: j.keys, OPT_GUARD: (D.gardeFous || []).join(','), OPT_NTRAIN: String(D.parcours || 6), OPT_NTEST: '4',
    OPT_LEVELS: '', OPT_PATIENCE: String(D.patience || 60), OPT_SEED: String(1000 + 7919 * j.id), OPT_LOG: path.join(OUT, `job-${j.id}.log`) });
  if (D.poids) process.env.OPT_W = D.poids;
  if (D.fixe) process.env.OPT_FIX = Object.entries(D.fixe).map(([k, x]) => k + ':' + x).join(',');   // réglages imposés (ex. un interrupteur allumé)
  delete process.env.OPT_APPLY; delete process.env.OPT_CHECK;
  process.argv = [process.argv[0], path.join(__dirname, 'optimise-exercices.js'), String(D.minutes), '100', path.join('..', 'calcul', 'out', `job-${j.id}.json`)];
  require('./optimise-exercices.js');
} else if (cmd === 'bilan') {
  process.env.OPT_MATCHN = String((D.bilan && D.bilan.matchs) || 24);
  global.window = global;
  for (const f of ['engine', 'profiles', 'coach', 'ai']) require(DIR + '/js/' + f + '.js');
  const { Worker } = require('worker_threads'), DEF = { ...PF.aiDefaults };
  const NW = Math.max(1, require('os').cpus().length), pool = Array.from({ length: NW }, () => new Worker(path.join(__dirname, 'eval-exercices-worker.js')));
  let jid = 0;
  const evalMany = (ws, seeds, drills) => new Promise((res) => {   // un jeu de réglages par cœur
    const out = Array(ws.length); let next = 0, done = 0; if (!ws.length) return res(out);
    const feed = (wk) => { if (next >= ws.length) return; const i = next++, id = jid++;
      const h = (msg) => { if (msg.id !== id) return; wk.off('message', h); out[i] = msg.out; if (++done === ws.length) res(out); else feed(wk); };
      wk.on('message', h); wk.postMessage({ id, w: ws[i], seeds, drills, level: 100 }); };
    pool.forEach(feed);
  });
  (async () => {
    const B = D.bilan || {}, NT = B.parcours || 24, TEST = Array.from({ length: NT }, (_, i) => (i + 101) * 15485863 % 2147483647);
    const files = fs.existsSync(OUT) ? fs.readdirSync(OUT).filter((f) => /^job-\d+\.json$/.test(f)) : [];
    const cands = [];
    for (const f of files) {
      const st = JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8')), id = +f.match(/\d+/)[0];
      let meta = {}; try { meta = JSON.parse(fs.readFileSync(path.join(OUT, `job-${id}.meta.json`), 'utf8')); } catch (e) {}
      if (st.bestW) cands.push({ id, groupe: meta.groupe || '?', gen: st.gen, fit: st.best && st.best.fit, w: { ...(D.fixe || {}), ...st.bestW } });
    }
    cands.sort((a, b) => a.id - b.id);
    const EX = D.exercices, GF = D.gardeFous || [], T0 = Date.now();
    console.log(`Bilan « ${D.nom} » : ${cands.length} recherches abouties sur ${jobs.length}, ${NT} parcours jamais vus, ${NW} cœurs`);
    // 1) tous les candidats : l'exercice et les garde-fous de la recherche
    const r1 = await evalMany([DEF, ...cands.map((c) => ({ ...DEF, ...c.w }))], TEST, [...EX, ...GF]), base = r1[0];
    const sc = (r) => EX.reduce((a, k) => a + r[k].score, 0) / EX.length, tol = (x, b) => x <= b * 1.05 + 0.2;
    cands.forEach((c, i) => { c.r = r1[i + 1]; c.score = sc(c.r); c.gain = 1 - (c.score + 0.5) / (sc(base) + 0.5); c.bad = GF.filter((k) => !tol(c.r[k].score, base[k].score)); });
    // 2) les meilleurs qui respectent les garde-fous : toutes les situations, les autres exercices et un duel de match
    const fin = cands.filter((c) => !c.bad.length && c.gain > 0).sort((a, b) => a.score - b.score).slice(0, B.finalistes || 4);
    const AUT = (B.autres || []).filter((k) => !EX.includes(k) && !GF.includes(k)), DU = B.duel === false ? [] : ['matchDuel'];
    const ws2 = [DEF, ...fin.map((c) => ({ ...DEF, ...c.w }))], r2 = await evalMany(ws2, TEST.slice(0, B.parcoursAutres || 12), AUT);
    // le duel a ses propres graines, autant que de matchs demandés (avant le 11 déc. il n'en recevait que 12 : 24 matchs, trop peu)
    if (DU.length) { const NM = +process.env.OPT_MATCHN, rd = await evalMany(ws2, Array.from({ length: NM }, (_, i) => (i + 501) * 32452843 % 2147483647), DU); rd.forEach((r, i) => Object.assign(r2[i], r)); }
    fin.forEach((c, i) => { c.r2 = r2[i + 1]; c.bad2 = AUT.filter((k) => c.r2[k].score > r2[0][k].score * 1.10 + 0.3); if (DU.length && c.r2.matchDuel.score > 5.2) c.bad2.push('duel'); });
    const ok = fin.filter((c) => !c.bad2.length), best = ok.find((c) => c.gain >= 0.02) || null;
    // 3) le bilan
    const f1 = (x) => x.toFixed(2), pc = (x) => (x >= 0 ? '−' : '+') + Math.abs(x * 100).toFixed(1) + ' %';
    let md = `# Bilan « ${D.nom} »\n\n${cands.length} recherches abouties sur ${jobs.length} (${D.minutes} min chacune), comparées sur ${NT} parcours jamais vus, niveau 100. Score : plus bas = mieux.\n\n`;
    md += best ? `**Proposition : recherche n° ${best.id} (${best.groupe})**, ${pc(best.gain)} sur ${EX.join(', ')}, garde-fous et duel respectés.\n\n` : `**Aucune proposition** : aucun réglage ne progresse d'au moins 2 % en respectant les garde-fous.\n\n`;
    md += `## Tous les candidats\n\n| n° | groupe | générations | ${EX.map((k) => k).join(' | ')} | ${GF.join(' | ')} | écart | garde-fous |\n|---|---|---|${EX.map(() => '---').join('|')}|${GF.map(() => '---').join('|')}|---|---|\n`;
    md += `| départ | – | – | ${EX.map((k) => f1(base[k].score)).join(' | ')} | ${GF.map((k) => f1(base[k].score)).join(' | ')} | – | – |\n`;
    for (const c of cands.slice().sort((a, b) => a.score - b.score)) md += `| ${c.id} | ${c.groupe} | ${c.gen} | ${EX.map((k) => f1(c.r[k].score)).join(' | ')} | ${GF.map((k) => f1(c.r[k].score)).join(' | ')} | ${pc(c.gain)} | ${c.bad.length ? 'dégrade ' + c.bad.join(', ') : 'ok'} |\n`;
    if (fin.length) {
      md += `\n## Finalistes : autres exercices et duel de match\n\nDuel : ${2 * +process.env.OPT_MATCHN} matchs à 4 contre 4 contre les réglages de départ ; 5,00 = même force, plus bas = plus fort.\n\n| n° | ${[...AUT, ...DU].join(' | ')} | verdict |\n|---|${[...AUT, ...DU].map(() => '---').join('|')}|---|\n`;
      md += `| départ | ${[...AUT, ...DU].map((k) => f1(r2[0][k].score)).join(' | ')} | – |\n`;
      for (const c of fin) md += `| ${c.id} | ${[...AUT, ...DU].map((k) => f1(c.r2[k].score)).join(' | ')} | ${c.bad2.length ? 'dégrade ' + c.bad2.join(', ') : 'ok'} |\n`;
    }
    if (best) md += `\n## Réglages proposés (recherche n° ${best.id})\n\n| réglage | départ | proposé |\n|---|---|---|\n` + Object.keys(best.w).map((k) => `| ${k} | ${DEF[k]} | ${best.w[k]} |`).join('\n') + '\n';
    md += `\nCalcul du bilan : ${Math.round((Date.now() - T0) / 1000)} s.\n`;
    const dir = path.join(DIR, 'calcul', 'resultats', D.nom + (process.env.CALCUL_RUN ? '-' + process.env.CALCUL_RUN : '')); fs.mkdirSync(dir, { recursive: true });   // un dossier par calcul lancé
    fs.writeFileSync(path.join(dir, 'bilan.md'), md);
    fs.writeFileSync(path.join(dir, 'bilan.json'), JSON.stringify({ nom: D.nom, date: new Date().toISOString(), demande: D, base, base2: r2[0], propose: best ? { id: best.id, groupe: best.groupe, gain: best.gain, w: best.w } : null,
      candidats: cands.map((c) => ({ id: c.id, groupe: c.groupe, gen: c.gen, score: c.score, gain: c.gain, bad: c.bad, bad2: c.bad2 || null, r: c.r, r2: c.r2 || null, w: c.w })) }, null, 1));
    for (const f of fs.readdirSync(OUT).filter((x) => /\.log$/.test(x))) { const t = fs.readFileSync(path.join(OUT, f), 'utf8').split('\n'); fs.writeFileSync(path.join(dir, f), t.filter((l, i) => !/^\[/.test(l) || i % 5 === 0).join('\n')); }   // journaux allégés
    console.log(md);
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
    pool.forEach((w) => w.terminate());
  })();
} else { console.log('Usage : node outils/ci.js plan | job <n> | bilan'); process.exit(1); }
