// Round de validation « Possession » : conduite (slalom, étoile, portes, navette), protection, contrôle orienté.
// Une étape après l'autre, sur tous les cœurs. Chaque étape affiche sa progression ici ET l'écrit dans outils/optim-<étape>.log,
// s'arrête d'elle-même quand elle a convergé, et n'applique ses réglages que s'ils progressent sans rien dégrader.
// Usage : node outils/possession.js   (lancé par lancer-possession.cmd)
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path');
const DIR = path.resolve(__dirname, '..'), LOG = path.join(__dirname, 'possession.log');
const log = (s) => { const line = `[${new Date().toLocaleTimeString('fr-BE')}] ${s}`; console.log('\n' + line); fs.appendFileSync(LOG, line + '\n'); };
const STAGES = [
  { name: 'conduite', min: 60, drills: 'slalom,etoile,portes,navette', keys: '', guard: '', ntrain: 8, ntest: 16, check: 'protection,controleOriente,quatrePlots,relais,passeSuit' },
  { name: 'protection', min: 40, drills: 'protection', keys: 'protOpp,protRange,protOut,protMargin,protTouch', guard: 'slalom', ntrain: 24, ntest: 48, check: 'etoile,controleOriente,quatrePlots' },
  { name: 'controleOriente', min: 40, drills: 'controleOriente', keys: 'orientDist,orientQ,orientSpeed,orientBack,orientLead', guard: 'quatrePlots,passeSuit', ntrain: 16, ntest: 32, check: 'slalom,protection,controleTir,relais' }
];
(async () => {
  if (process.platform === 'win32') {   // pas de mise en veille pendant le calcul (aucun réglage modifié)
    const ps = `Add-Type -Name P -Namespace W -MemberDefinition '[DllImport(\\"kernel32.dll\\")] public static extern uint SetThreadExecutionState(uint f);'; while (Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue) { [W.P]::SetThreadExecutionState(0x80000001) | Out-Null; Start-Sleep 30 }`;
    require('child_process').spawn('powershell', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', ps], { detached: true, stdio: 'ignore' }).unref();
  }
  log('Round Possession : ' + STAGES.map((s) => s.name).join(' → '));
  // si l'optimisation de la passe en profondeur tourne encore, on attend sa fin (pour ne pas partager les cœurs)
  const pl = path.join(__dirname, 'optim-profondeur.log');
  for (let i = 0; i < 180 && fs.existsSync(pl) && !/Réglages trouvés|Error/.test(fs.readFileSync(pl, 'utf8')); i++) {
    if (i === 0) log('Attente de la fin de l’optimisation de la passe en profondeur…');
    await new Promise((r) => setTimeout(r, 20000));
  }
  for (const s of STAGES) {
    const env = { ...process.env, OPT_DRILLS: s.drills, OPT_NTRAIN: String(s.ntrain), OPT_NTEST: String(s.ntest), OPT_CHECK: s.check, OPT_APPLY: '1',
      OPT_LOG: path.join(__dirname, `optim-${s.name}.log`) };
    if (s.keys) env.OPT_KEYS = s.keys; else delete env.OPT_KEYS;
    if (s.guard) env.OPT_GUARD = s.guard; else delete env.OPT_GUARD;
    log(`▶ ${s.name} (max ${s.min} min) — exercices : ${s.drills}`);
    const t0 = Date.now();
    spawnSync(process.execPath, [path.join(__dirname, 'optimise-exercices.js'), String(s.min), '100', `possession-${s.name}.json`], { cwd: DIR, env, stdio: 'inherit' });
    const txt = fs.existsSync(env.OPT_LOG) ? fs.readFileSync(env.OPT_LOG, 'utf8') : '';
    const verdict = (txt.split('\n').find((l) => /APPLIQUÉ/.test(l)) || 'pas de verdict').trim();
    log(`■ ${s.name} terminé en ${((Date.now() - t0) / 60000).toFixed(0)} min — ${verdict}`);
  }
  log('Round Possession terminé. Détail : outils/optim-conduite.log, optim-protection.log, optim-controleOriente.log');
})();
