// Session de nuit n°2 : conduite face aux adversaires → passes en une touche → démarquage → décision (4 exercices ensemble)
// → validation en match (avant / après). Chaque étape attend la fin de la précédente, applique ses réglages seulement
// s'ils progressent sans dégrader les garde-fous (sauvegarde de ai.js avant). Journal : outils/nuit2.log
// Usage : node outils/nuit2.js   (lancé par lancer-nuit2.cmd)
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path');
const DIR = path.resolve(__dirname, '..'), LOG = path.join(__dirname, 'nuit2.log'), AI = path.join(DIR, 'js', 'ai.js');
const log = (s) => { const line = `[${new Date().toLocaleTimeString('fr-BE')}] ${s}`; console.log(line); fs.appendFileSync(LOG, line + '\n'); };
const DEC = 'holdU,pBase,pVal,pRisk,pFree,freeT,pMargin,pScale,turnT,readNoise,cBase,progK,hystCarry,tempOpt,psBonus,look,spaceDist,otMinP,otMaxAng';
const STAGES = [
  { name: 'conduiteAdversaires', min: 90, state: 'optim-conduiteAdversaires.json', drills: 'conduiteAdversaires', keys: 'avScan,avH,avProg,avRisk,avHyst,avEvery,avReact,avClear,avR,avP,avK,avTouch,avChaseD', guard: 'slalom,etoile,portes,navette', ntrain: 10, ntest: 24, check: 'relance,uneSolution,deuxContreUn,quatrePlots' },
  { name: 'uneTouche', min: 60, drills: 'uneTouche', keys: 'oneTouchBack,oneTouchLead,oneTouchTol,otPow', guard: 'tirCentre,quatrePlots', ntrain: 16, ntest: 32, check: 'quatrePortes,relais,deuxContreUn,faceAFace' },
  { name: 'seDemarquer', min: 90, drills: 'seDemarquer', keys: 'dmT,dmBase,dmProg,dmBeyond,dmBack,dmRun,dmHyst,holdU', guard: 'deuxContreUn,relance', ntrain: 8, ntest: 16, check: 'uneSolution,quatrePlots,slalom' },
  { name: 'decision', min: 180, drills: 'relance,uneSolution,seDemarquer,deuxContreUn', keys: DEC, guard: 'quatrePlots,slalom', ntrain: 8, ntest: 16, check: 'conduiteAdversaires,uneTouche,quatrePortes,relais' }
];
(async () => {
  if (process.platform === 'win32') {   // pas de mise en veille tant que la session tourne
    const ps = `Add-Type -Name P -Namespace W -MemberDefinition '[DllImport(\"kernel32.dll\")] public static extern uint SetThreadExecutionState(uint f);'; while (Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue) { [W.P]::SetThreadExecutionState(0x80000001) | Out-Null; Start-Sleep 30 }`;
    require('child_process').spawn('powershell', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', ps], { detached: true, stdio: 'ignore' }).unref();
  }
  log('Session de nuit n°2 : ' + STAGES.map((s) => s.name).join(' → ') + ' → validation en match');
  // attendre la fin de l'optimisation de la conduite face aux adversaires lancée en fin d'après-midi
  const cl = path.join(__dirname, 'optim-conduiteAdversaires.log');
  for (let i = 0; i < 120 && fs.existsSync(cl) && !/APPLIQUÉ/.test(fs.readFileSync(cl, 'utf8').replace(/\0/g, '')); i++) {
    if (i === 0) log('Attente de la fin de l’optimisation de la conduite en cours…');
    await new Promise((r) => setTimeout(r, 20000));
  }
  fs.copyFileSync(AI, AI + '.avant-nuit2');
  for (const s of STAGES) {
    const out = path.join(__dirname, `nuit2-${s.name}.log`);
    const env = { ...process.env, OPT_DRILLS: s.drills, OPT_KEYS: s.keys, OPT_GUARD: s.guard, OPT_NTRAIN: String(s.ntrain), OPT_NTEST: String(s.ntest), OPT_CHECK: s.check, OPT_APPLY: '1', OPT_LOG: out };
    log(`▶ ${s.name} (max ${s.min} min) — exercices : ${s.drills}`);
    const t0 = Date.now();
    spawnSync(process.execPath, [path.join(__dirname, 'optimise-exercices.js'), String(s.min), '100', s.state || `nuit2-${s.name}.json`], { env, stdio: 'inherit' });
    const txt = fs.existsSync(out) ? fs.readFileSync(out, 'utf8').replace(/\0/g, '') : '', v = txt.match(/(NON APPLIQUÉ[^\n]*|APPLIQUÉ dans[^\n]*)/);
    log(`■ ${s.name} terminé en ${Math.round((Date.now() - t0) / 60000)} min — ${v ? v[1] : '?'}`);
  }
  log('▶ Validation en match (avant la nuit / après)');
  for (const f of ['js/ai.js.avant-nuit2', 'js/ai.js']) {
    const r = spawnSync(process.execPath, [path.join(__dirname, 'valide-match.js'), f, '16'], { encoding: 'utf8' });
    log('   ' + (r.stdout || r.stderr || '').trim());
  }
  log('Session de nuit n°2 terminée.');
})();
