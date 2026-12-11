// Session du soir (≈ 2 h 45) : se rendre disponible + 2 contre 1 (ensemble) → passes en une touche → validation en match
// → validation en match (avant / après). Chaque étape attend la fin de la précédente, applique ses réglages seulement
// s'ils progressent sans dégrader les garde-fous (sauvegarde de ai.js avant). Journal : outils/soir.log
// Usage : node outils/soir.js   (lancé par lancer-soir.cmd)
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path');
const DIR = path.resolve(__dirname, '..'), LOG = path.join(__dirname, 'soir.log'), AI = path.join(DIR, 'js', 'ai.js');
const log = (s) => { const line = `[${new Date().toLocaleTimeString('fr-BE')}] ${s}`; console.log(line); fs.appendFileSync(LOG, line + '\n'); };
const DEC = 'holdU,pBase,pVal,pRisk,pFree,freeT,pMargin,pScale,turnT,readNoise,cBase,progK,hystCarry,tempOpt,psBonus,look,spaceDist,otMinP,otMaxAng';
const STAGES = [
  { name: 'disponible', min: 120, drills: 'seDemarquer,deuxContreUn', keys: 'dmT,dmBase,dmProg,dmBeyond,dmBack,dmRun,dmHyst,holdU,otMinP,otMaxAng,psBonus,look,cBase,pRisk,pFree', guard: 'relance,uneSolution', ntrain: 10, ntest: 20, check: 'conduiteAdversaires,quatrePlots,slalom,uneTouche' },
  { name: 'uneTouche', min: 45, drills: 'uneTouche', keys: 'oneTouchBack,oneTouchLead,oneTouchTol,otPow', guard: 'tirCentre,quatrePlots', ntrain: 16, ntest: 32, check: 'quatrePortes,relais,deuxContreUn,faceAFace' }
];
(async () => {
  if (process.platform === 'win32') {   // pas de mise en veille tant que la session tourne
    const ps = `Add-Type -Name P -Namespace W -MemberDefinition '[DllImport(\"kernel32.dll\")] public static extern uint SetThreadExecutionState(uint f);'; while (Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue) { [W.P]::SetThreadExecutionState(0x80000001) | Out-Null; Start-Sleep 30 }`;
    require('child_process').spawn('powershell', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', ps], { detached: true, stdio: 'ignore' }).unref();
  }
  log('Session du soir : ' + STAGES.map((s) => s.name).join(' → ') + ' → validation en match');
  fs.copyFileSync(AI, AI + '.avant-soir');
  for (const s of STAGES) {
    const out = path.join(__dirname, `soir-${s.name}.log`);
    const env = { ...process.env, OPT_DRILLS: s.drills, OPT_KEYS: s.keys, OPT_GUARD: s.guard, OPT_NTRAIN: String(s.ntrain), OPT_NTEST: String(s.ntest), OPT_CHECK: s.check, OPT_APPLY: '1', OPT_LOG: out };
    log(`▶ ${s.name} (max ${s.min} min) — exercices : ${s.drills}`);
    const t0 = Date.now();
    spawnSync(process.execPath, [path.join(__dirname, 'optimise-exercices.js'), String(s.min), '100', s.state || `soir-${s.name}.json`], { env, stdio: 'inherit' });
    const txt = fs.existsSync(out) ? fs.readFileSync(out, 'utf8').replace(/\0/g, '') : '', v = txt.match(/(NON APPLIQUÉ[^\n]*|APPLIQUÉ dans[^\n]*)/);
    log(`■ ${s.name} terminé en ${Math.round((Date.now() - t0) / 60000)} min — ${v ? v[1] : '?'}`);
  }
  log('▶ Validation en match (avant la session / après)');
  for (const f of ['js/ai.js.avant-soir', 'js/ai.js']) {
    const r = spawnSync(process.execPath, [path.join(__dirname, 'valide-match.js'), f, '16'], { encoding: 'utf8' });
    log('   ' + (r.stdout || r.stderr || '').trim());
  }
  log('Session du soir terminée.');
})();
