// Session de nuit : enchaîne toutes les optimisations (passing puis conduite), l'une après l'autre, sur tous les cœurs.
// Chaque étape s'arrête d'elle-même quand elle a convergé (sinon à sa durée maximale), puis applique ses réglages
// dans js/ai.js SEULEMENT s'ils progressent sur des parcours jamais vus sans dégrader les autres exercices
// (sauvegarde de ai.js avant chaque modification). Journal : outils/nuit.log ; détail de chaque étape : outils/nuit-<étape>.log
// Usage : node outils/nuit.js   (lancé par lancer-nuit.cmd)
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path');
const DIR = path.resolve(__dirname, '..'), LOG = path.join(__dirname, 'nuit.log');
const log = (s) => { const line = `[${new Date().toLocaleTimeString('fr-BE')}] ${s}`; console.log(line); fs.appendFileSync(LOG, line + '\n'); };

const PASSK = 'tolPass,precK,kickCarry,kickComp,orbitPrec,orbitMax,passOrbit,stuckT,stuckS,recvOff,recvArrive,passBehind,passThrough,leadTrigger,leadAhead,leadVEnd';
const PASSING = ['quatrePlots', 'huitPlots', 'quatrePortes', 'relais', 'passeLongue', 'rondo', 'murUnDeux'];
const others = (...not) => PASSING.filter((k) => !not.includes(k)).concat(['slalom', 'protection']).join(',');
const STAGES = [
  { name: 'relais', min: 15, state: 'optim-relais.json', drills: 'relais', keys: PASSK, guard: 'quatrePlots', ntrain: 12, ntest: 24 },
  { name: 'huitPlots', min: 60, drills: 'huitPlots', keys: PASSK + ',ctrlMaxDev', guard: 'quatrePlots,relais', ntrain: 24, ntest: 40 },
  { name: 'passeLongue', min: 40, drills: 'passeLongue', keys: PASSK, guard: 'quatrePlots,relais', ntrain: 16, ntest: 32 },
  { name: 'quatrePortes', min: 30, drills: 'quatrePortes', keys: PASSK + ',ctrlMaxDev', guard: 'quatrePlots,relais', ntrain: 24, ntest: 40 },
  { name: 'murUnDeux', min: 60, drills: 'murUnDeux', keys: PASSK, guard: 'quatrePlots,relais', ntrain: 12, ntest: 24 },
  { name: 'rondo', min: 60, drills: 'rondo', keys: PASSK + ',instinctCos', guard: 'quatrePlots,relais', ntrain: 12, ntest: 24 },
  { name: 'conduite', min: 90, drills: 'slalom,etoile,portes,navette', keys: '', guard: '', ntrain: 5, ntest: 10, check: 'protection,quatrePlots,relais' },
  { name: 'protection', min: 40, drills: 'protection', keys: 'protOpp,protRange,protOut,protMargin,protTouch', guard: 'slalom', ntrain: 12, ntest: 24, check: 'quatrePlots,relais' }
];

(async () => {
  // Empêche la mise en veille de Windows tant que la session tourne (comme un lecteur vidéo ; aucun réglage modifié)
  if (process.platform === 'win32') {
    const ps = `Add-Type -Name P -Namespace W -MemberDefinition '[DllImport(\"kernel32.dll\")] public static extern uint SetThreadExecutionState(uint f);'; while (Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue) { [W.P]::SetThreadExecutionState(0x80000001) | Out-Null; Start-Sleep 30 }`;
    require('child_process').spawn('powershell', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', ps], { detached: true, stdio: 'ignore' }).unref();
  }
  log('Session de nuit : ' + STAGES.map((s) => s.name).join(' → '));
  // Attendre la fin de l'optimisation du relais lancée plus tôt (si elle tourne encore)
  const rl = path.join(__dirname, 'optim-relais.log');
  for (let i = 0; i < 90 && fs.existsSync(rl) && !/Réglages trouvés/.test(fs.readFileSync(rl, 'utf8')); i++) {
    if (i === 0) log('Attente de la fin de l’optimisation du relais en cours…');
    await new Promise((r) => setTimeout(r, 20000));
  }
  for (const s of STAGES) {
    const state = s.state || `nuit-${s.name}.json`, out = path.join(__dirname, `nuit-${s.name}.log`);
    const env = { ...process.env, OPT_DRILLS: s.drills, OPT_GUARD: s.guard, OPT_NTRAIN: String(s.ntrain), OPT_NTEST: String(s.ntest),
      OPT_CHECK: s.check || others(...s.drills.split(',')), OPT_APPLY: '1' };
    if (s.keys) env.OPT_KEYS = s.keys; else delete env.OPT_KEYS;
    if (!s.guard) delete env.OPT_GUARD;
    log(`▶ ${s.name} (max ${s.min} min)`);
    const fd = fs.openSync(out, 'w'), t0 = Date.now();
    spawnSync(process.execPath, [path.join(__dirname, 'optimise-exercices.js'), String(s.min), '100', state], { cwd: DIR, env, stdio: ['ignore', fd, fd] });
    fs.closeSync(fd);
    const txt = fs.readFileSync(out, 'utf8'), lines = txt.split('\n');
    const test = lines.filter((l) => /départ .* → optimisé/.test(l) && !/^niveau/.test(l)).slice(0, 3).join(' | ');
    const verdict = lines.find((l) => /APPLIQUÉ|NON APPLIQUÉ/.test(l)) || (/Error|error/.test(txt) ? 'ERREUR (voir le détail)' : 'pas de verdict');
    log(`  ${s.name} terminé en ${((Date.now() - t0) / 60000).toFixed(0)} min — ${test.trim()} — ${verdict.trim()}`);
  }
  log('Session de nuit terminée.');
})();
