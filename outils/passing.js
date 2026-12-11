// Usage : node outils/passing.js 8   → quatre portes : passes réussies, temps contrôle→passe, précision, par niveau
global.window=global;const dir=require('path').resolve(__dirname,'..');
for(const f of ['engine','profiles','coach','ai','gestes','drills'])require(dir+'/js/'+f+'.js');
const P=PF.profiles,N=+process.argv[2]||8;
for(const lv of [20,60,100]){let hits=0,reps=0,play=0,acc=0,np=0;const why={};
 for(let s=1;s<=N;s++){const prof={name:'T',poste:'',attr:{}};for(const a of P.ATTRS)prof.attr[a.k]=50;P.setOverall(prof,lv);
  const d=PF.drills.create('quatrePortes',prof,s*7919);while(!d.done)PF.drills.tick(d);const r=PF.drills.score(d);
  hits+=r.hits;reps+=r.reps;if(r.hits){acc+=r.acc*r.hits}for(const x of d.results){if(x.play!=null){play+=x.play/60;np++}if(!x.ok)why[x.why]=(why[x.why]||0)+1}}
 console.log(`niveau ${String(lv).padStart(3)} | passes réussies ${hits}/${reps} (${(100*hits/reps).toFixed(0)}%) | contrôle→passe ${(play/np).toFixed(2)}s | écart au centre ${(acc/(hits||1)).toFixed(0)}px | échecs ${JSON.stringify(why)}`)}
