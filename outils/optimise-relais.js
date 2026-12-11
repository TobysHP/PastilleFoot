// Optimise la passe en mouvement sur le relais (niveau 100), sans dégrader les quatre plots (garde-fou).
// Usage : node outils/optimise-relais.js [minutes=30]   — reprend où il s'était arrêté (outils/optim-relais.json)
const min = process.argv[2] || '30';
process.env.OPT_DRILLS = 'relais';
process.env.OPT_GUARD = process.env.OPT_GUARD || 'quatrePlots';
process.env.OPT_KEYS = 'tolPass,precK,kickCarry,kickComp,orbitPrec,orbitMax,passOrbit,stuckT,stuckS,recvOff,recvArrive,passBehind,passThrough,leadTrigger,leadAhead,leadVEnd';
process.env.OPT_NTRAIN = process.env.OPT_NTRAIN || '12';
process.env.OPT_NTEST = process.env.OPT_NTEST || '24';
process.env.OPT_CHECK = process.env.OPT_CHECK || 'quatrePortes,huitPlots,passeLongue,rondo,murUnDeux,slalom,protection';
process.argv = [process.argv[0], __filename, min, '100', 'optim-relais.json'];
console.log(`Optimisation du relais, ${min} min, ${require('os').cpus().length} cœurs`);
require('./optimise-exercices.js');
