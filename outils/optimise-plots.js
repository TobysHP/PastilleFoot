// Optimise la passe sur l'exercice des plots (le niveau 100 doit être parfait). Utilise tous les cœurs de la machine.
// Usage : node outils/optimise-plots.js [minutes=30] [exercices=quatrePlots]
//   ex. : node outils/optimise-plots.js 30
//         node outils/optimise-plots.js 60 quatrePlots,huitPlots
// Reprend là où il s'était arrêté (état dans outils/optim-plots.json) ; supprimer ce fichier pour repartir de zéro.
// À la fin : test sur 40 parcours jamais vus, contrôle par niveau, et les réglages trouvés (à me renvoyer).
const min = process.argv[2] || '30', drills = process.argv[3] || 'quatrePlots';
process.env.OPT_DRILLS = drills;
process.env.OPT_KEYS = 'tolPass,precK,kickCarry,orbitPrec,orbitMax,passOrbit,stuckT,stuckS,ctrlMaxDev,recvOff,recvArrive,passBehind,passThrough';
process.env.OPT_NTRAIN = process.env.OPT_NTRAIN || '24';
process.env.OPT_NTEST = process.env.OPT_NTEST || '40';
process.env.OPT_CHECK = process.env.OPT_CHECK || 'quatrePortes,passeLongue,relais,rondo,murUnDeux,slalom,protection';
process.argv = [process.argv[0], __filename, min, '100', 'optim-plots.json'];
console.log(`Optimisation de la passe sur ${drills}, ${min} min, ${require('os').cpus().length} cœurs`);
require('./optimise-exercices.js');
