// Round « Tir » : précision, tir après conduite, centre en une touche, contrôle puis tir, face-à-face.
// Une étape après l'autre, sur tous les cœurs ; progression affichée ici ET écrite dans outils/optim-<étape>.log.
// Chaque étape ne touche QUE des réglages propres au tir (pas les réglages de passe ou de contrôle partagés),
// s'arrête après 30 générations sans progrès, et n'applique ses réglages que s'ils progressent sans rien dégrader.
// Usage : node outils/tir.js   (lancé par lancer-tir.cmd)
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path');
const DIR = path.resolve(__dirname, '..'), LOG = path.join(__dirname, 'tir.log');
const log = (s) => { const line = `[${new Date().toLocaleTimeString('fr-BE')}] ${s}`; console.log('\n' + line); fs.appendFileSync(LOG, line + '\n'); };
const OTHERS = 'quatrePlots,relais,passeSuit,profondeur,controleOriente,slalom';
const STAGES = [
  { name: 'tirPrecision', min: 40, drills: 'tirPrecision', keys: 'shotTol,shotPrecK', guard: '', check: 'tirConduite,controleTir,faceAFace,' + OTHERS },
  { name: 'tirConduite', min: 40, drills: 'tirConduite', keys: 'shotPrep', guard: 'tirPrecision', check: 'faceAFace,' + OTHERS },
  { name: 'tirCentre', min: 40, drills: 'tirCentre', keys: 'oneTouchBack,oneTouchLead,oneTouchTol,readBack,readSide,readWait,crossVEnd', guard: 'tirPrecision', check: 'controleTir,' + OTHERS },
  { name: 'faceAFace', min: 40, drills: 'faceAFace', keys: 'ffDist,ffKeeper', guard: 'tirPrecision', check: 'tirConduite,' + OTHERS },
  { name: 'controleTir', min: 40, drills: 'controleTir', keys: 'shotTol,shotPrecK,gkReact,postSafe,postK', guard: 'tirPrecision,faceAFace', check: 'tirConduite,tirCentre,' + OTHERS }
];
(async () => {
  if (process.platform === 'win32') {   // pas de mise en veille pendant le calcul (aucun réglage modifié)
    const ps = `Add-Type -Name P -Namespace W -MemberDefinition '[DllImport(\\"kernel32.dll\\")] public static extern uint SetThreadExecutionState(uint f);'; while (Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue) { [W.P]::SetThreadExecutionState(0x80000001) | Out-Null; Start-Sleep 30 }`;
    require('child_process').spawn('powershell', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', ps], { detached: true, stdio: 'ignore' }).unref();
  }
  log('Round Tir : ' + STAGES.map((s) => s.name).join(' → '));
  // si le round Possession tourne encore, on attend sa fin (pour ne pas partager les cœurs)
  const pl = path.join(__dirname, 'possession.log');
  for (let i = 0; i < 540 && fs.existsSync(pl) && !/Round Possession terminé/.test(fs.readFileSync(pl, 'utf8')); i++) {
    if (i === 0) log('Attente de la fin du round Possession…');
    await new Promise((r) => setTimeout(r, 20000));
  }
  for (const s of STAGES) {
    const env = { ...process.env, OPT_DRILLS: s.drills, OPT_KEYS: s.keys, OPT_NTRAIN: '16', OPT_NTEST: '32', OPT_CHECK: s.check, OPT_APPLY: '1',
      OPT_LOG: path.join(__dirname, `optim-${s.name}.log`) };
    if (s.guard) env.OPT_GUARD = s.guard; else delete env.OPT_GUARD;
    log(`▶ ${s.name} (max ${s.min} min) — réglages : ${s.keys}`);
    const t0 = Date.now();
    spawnSync(process.execPath, [path.join(__dirname, 'optimise-exercices.js'), String(s.min), '100', `tir-${s.name}.json`], { cwd: DIR, env, stdio: 'inherit' });
    const txt = fs.existsSync(env.OPT_LOG) ? fs.readFileSync(env.OPT_LOG, 'utf8') : '';
    log(`■ ${s.name} terminé en ${((Date.now() - t0) / 60000).toFixed(0)} min — ${(txt.split('\n').find((l) => /APPLIQUÉ/.test(l)) || 'pas de verdict').trim()}`);
  }
  log('Round Tir terminé. Détail : outils/optim-tir*.log, optim-faceAFace.log, optim-controleTir.log');
})();
