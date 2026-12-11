// Nuit 3 — « sens du jeu ». Lancée par la file d'attente (outils/attente.js) ou : node outils/nuit3.js [heure de fin de l'optimisation, ex. 06:40]
//  1) carte de valeur du terrain recalculée sur 320 matchs (8 processus) avec l'IA actuelle
//  2) optimisation des réglages de décision (carte de valeur, passe / conduite, démarquage, choix sans ballon) sur les
//     4 exercices de décision joués jusqu'au but + de vrais matchs contre les réglages de départ (poids double)
//  3) grand duel en match (réglages trouvés contre ceux d'avant la nuit) : si la nouvelle version perd, on revient en arrière
// Journal : outils/nuit3.log
const { spawnSync, spawn } = require('child_process'), fs = require('fs'), path = require('path');
const DIR = path.resolve(__dirname, '..'), LOG = path.join(__dirname, 'nuit3.log'), AI = path.join(DIR, 'js', 'ai.js'), VAL = path.join(DIR, 'js', 'valeur.js');
const log = (s) => { const line = `[${new Date().toLocaleTimeString('fr-BE')}] ${s}`; console.log(line); fs.appendFileSync(LOG, line + '\n'); };
const node = (args, env) => spawnSync(process.execPath, args, { encoding: 'utf8', cwd: DIR, env: { ...process.env, ...(env || {}) }, maxBuffer: 1 << 26 });
const END = (process.argv[2] || '06:40').split(':').map(Number);
const KEYS = 'xtK,xtGain,xtCarry,xtRisk,cLook,carryH,shootBase,pBase,pVal,pRisk,pFree,cBase,progK,look,dmBase,dmProg,dmVal,dmFree,dmClose,dmNear,dmCrowd,givego,supportBase,runBase';
(async () => {
  log('Nuit 3 : carte de valeur → optimisation du sens du jeu → grand duel en match');
  fs.copyFileSync(AI, AI + '.avant-nuit3'); if (fs.existsSync(VAL)) fs.copyFileSync(VAL, VAL + '.avant-nuit3');

  // 1) carte de valeur
  try {
    const t0 = Date.now(), NP = 8, PER = 40, tmp = path.join(__dirname, 'tmp'); if (!fs.existsSync(tmp)) fs.mkdirSync(tmp);
    const files = Array.from({ length: NP }, (_, i) => path.join(tmp, `carte-${i}.json`));
    log(`▶ Carte de valeur : ${NP * PER} matchs (6 contre 6, niveau 100)…`);
    await Promise.all(files.map((f, i) => new Promise((res) => { try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch (e) {} spawn(process.execPath, [path.join(__dirname, 'carte-valeur.js'), 'sim', String(PER), String(20000 + i * 1000), f], { cwd: DIR, stdio: 'ignore' }).on('exit', res).on('error', res); })));
    const ok = files.filter((f) => fs.existsSync(f));
    if (ok.length >= 4) { const r = node([path.join(__dirname, 'carte-valeur.js'), 'carte', ...ok]); log(`■ Carte de valeur refaite en ${Math.round((Date.now() - t0) / 60000)} min — ` + (r.stdout || '').split('\n')[0]); fs.writeFileSync(path.join(__dirname, 'nuit3-carte.log'), r.stdout || ''); }
    else log('■ Carte de valeur : échec des simulations, on garde l’ancienne.');
  } catch (e) { log('■ Carte de valeur : erreur (' + e.message + '), on garde l’ancienne.'); }

  // 2) optimisation
  const end = new Date(); end.setHours(END[0], END[1], 0, 0); if (end < new Date()) end.setDate(end.getDate() + 1);
  const min = Math.max(20, Math.round((end - Date.now()) / 60000)), out = path.join(__dirname, 'nuit3-jeu.log');
  log(`▶ Optimisation du sens du jeu (max ${min} min, fin vers ${String(END[0]).padStart(2, '0')}:${String(END[1]).padStart(2, '0')})`);
  const t1 = Date.now();
  spawnSync(process.execPath, [path.join(__dirname, 'optimise-exercices.js'), String(min), '100', 'nuit3-jeu.json'], { cwd: DIR, stdio: 'inherit', env: { ...process.env,
    OPT_DRILLS: 'relance,uneSolution,seDemarquer,deuxContreUn,matchDuel', OPT_W: 'matchDuel:2', OPT_KEYS: KEYS, OPT_NTRAIN: '10', OPT_MATCHN: '8', OPT_NTEST: '20', OPT_DEF: '100',
    OPT_LEVELS: '', OPT_CHECK: 'conduiteAdversaires,uneTouche', OPT_PATIENCE: '40', OPT_APPLY: '1', OPT_LOG: out } });
  const txt = fs.existsSync(out) ? fs.readFileSync(out, 'utf8').replace(/\0/g, '') : '', v = txt.match(/(NON APPLIQUÉ[^\n]*|APPLIQUÉ dans[^\n]*)/);
  log(`■ Optimisation terminée en ${Math.round((Date.now() - t1) / 60000)} min — ${v ? v[1] : '?'}`);
  const applied = v && v[1].startsWith('APPLIQUÉ');

  // 3) grand duel : réglages de la nuit contre ceux d'avant la nuit (même code, même carte)
  if (applied) {
    log('▶ Grand duel en match : après la nuit contre avant la nuit');
    const d4 = node([path.join(__dirname, 'duel.js'), '120', 'avant=js/ai.js.avant-nuit3']), s4 = (d4.stdout || d4.stderr || '').trim(); log('   ' + s4.replace(/\n/g, '\n   '));
    const mm = s4.match(/APRÈS (\d+) victoires · (\d+) nuls · AVANT (\d+) victoires/);
    if (mm && +mm[1] < +mm[3]) { fs.copyFileSync(AI, AI + '.nuit3-refuse'); fs.copyFileSync(AI + '.avant-nuit3', AI); log('■ ANNULÉ : la nouvelle version perd le duel en match → réglages d’avant la nuit remis (les réglages refusés sont gardés dans js/ai.js.nuit3-refuse).'); }
    else {
      log('■ GARDÉ : la nouvelle version ne perd pas le duel en match.');
      const d6 = node([path.join(__dirname, 'duel.js'), '15', 'avant=js/ai.js.avant-nuit3', 'fmt=6']); log('   6 contre 6 : ' + (d6.stdout || d6.stderr || '').trim().replace(/\n/g, '\n   '));
    }
  }
  // pour mémoire : la version finale contre l'IA d'hier soir (sans carte de valeur ni les nouveautés de cette nuit)
  const dOld = node([path.join(__dirname, 'duel.js'), '60', 'xtOn=0', 'cLook=0', 'dmFree=0', 'dmClose=0', 'dmFar=0', 'dmCrowd=0', 'dmGG=0', 'dmVal=0']);
  log('▶ Version finale contre l’IA d’hier soir : ' + (dOld.stdout || dOld.stderr || '').trim().replace(/\n/g, '\n   '));
  log('Nuit 3 terminée.');
})();
