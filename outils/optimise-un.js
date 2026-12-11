// Optimise UN exercice de passing/possession au niveau 100, avec garde-fous, arrêt automatique et application
// seulement si ça progresse sans rien dégrader (sauvegarde de js/ai.js avant).
// Usage : node outils/optimise-un.js <exercice> [minutes max=40]
//   exercices prêts : passeSuit, profondeur, controleOriente (et tout autre exercice, avec les réglages de passe)
const ex = process.argv[2], min = process.argv[3] || '40';
const PASSK = 'tolPass,precK,kickCarry,kickComp,orbitPrec,orbitMax,orbitHyst,passOrbit,stuckT,stuckS,recvOff,recvArrive,passBehind,passThrough';
const PRESETS = {
  passeSuit: { keys: PASSK + ',zoneWait', guard: 'quatrePlots,relais', ntrain: 12, ntest: 24 },
  profondeur: { keys: 'throughVEnd,throughLead,throughSide,throughRelease,throughMargin,strideSlack,strideLat,strideNear,strideAhead,strideBrake', guard: 'quatrePlots,relais', ntrain: 16, ntest: 32 },
  tirPrecision: { keys: 'shotPrecK,kickComp,orbitPrec,orbitMax,passOrbit,passBehind,passThrough,stuckT,stuckS', guard: 'quatrePlots,relais', ntrain: 16, ntest: 32 },
  tirConduite: { keys: 'shotPrep,shotPrecK', guard: 'tirPrecision', ntrain: 16, ntest: 32 },
  tirCentre: { keys: 'oneTouchBack,oneTouchLead,oneTouchTol,readBack,readSide,readWait,crossVEnd', guard: 'tirPrecision', ntrain: 16, ntest: 32 },
  controleTir: { keys: 'orientDist,orientQ,orientSpeed,orientBack,orientLead,shotPrecK', guard: 'tirPrecision,controleOriente', ntrain: 16, ntest: 32 },
  faceAFace: { keys: 'ffDist,ffKeeper,shotPrecK', guard: 'tirPrecision', ntrain: 16, ntest: 32 },
  conduiteAdversaires: { keys: 'avScan,avH,avProg,avRisk,avHyst,avEvery,avReact,avClear,avR,avP,avK,avTouch,avChaseD', guard: 'slalom,etoile,portes,navette', ntrain: 12, ntest: 24 },
  controleOriente: { keys: 'orientDist,orientQ,orientSpeed,orientBack,orientLead', guard: 'quatrePlots,passeSuit', ntrain: 16, ntest: 32 }
};
if (!ex) { console.log('Usage : node outils/optimise-un.js <exercice> [minutes]'); process.exit(1); }
const P = PRESETS[ex] || { keys: PASSK, guard: 'quatrePlots,relais', ntrain: 12, ntest: 24 };
const ALL = ['quatrePlots', 'huitPlots', 'passeSuit', 'profondeur', 'quatrePortes', 'relais', 'passeLongue', 'rondo', 'murUnDeux', 'controleOriente', 'tirPrecision', 'tirConduite', 'tirCentre', 'controleTir', 'faceAFace', 'slalom', 'protection', 'conduiteAdversaires'];
const DR = (P.drills || ex).split(',');
Object.assign(process.env, { OPT_DRILLS: DR.join(','), OPT_KEYS: P.keys, OPT_GUARD: P.guard, OPT_NTRAIN: String(P.ntrain), OPT_NTEST: String(P.ntest),
  OPT_CHECK: ALL.filter((k) => !DR.includes(k) && !P.guard.split(',').includes(k)).join(','), OPT_APPLY: '1' });
process.env.OPT_LOG = process.env.OPT_LOG || require('path').join(__dirname, `optim-${ex}.log`);   // journal écrit en plus de l'affichage
process.argv = [process.argv[0], __filename, min, '100', `optim-${ex}.json`];
console.log(`Optimisation de ${ex} (max ${min} min), ${require('os').cpus().length} cœurs`);
require('./optimise-exercices.js');
