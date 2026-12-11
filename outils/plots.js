// Usage : node outils/plots.js [N=16] [quatrePlots|huitPlots] → plots touchés, temps contrôle→passe, précision, causes d'échec, par niveau
global.window=global;const dir=require('path').resolve(__dirname,'..');
for(const f of ['engine','profiles','coach','ai','gestes','drills','drills2'])require(dir+'/js/'+f+'.js');
const P=PF.profiles,N=+process.argv[2]||16,key=process.argv[3]||'quatrePlots';
function mulberry(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
console.log('== '+PF.drills.DRILLS[key].label+` (${N} parcours de 8 ballons)`);
for(const lv of [0,20,40,60,80,100]){let hits=0,reps=0,play=0,np=0,acc=0,tot=0,perfect=0;const why={};
 for(let s=1;s<=N;s++){Math.random=mulberry(s*7919+17);const prof={name:'T',poste:'',attr:{}};for(const a of P.ATTRS)prof.attr[a.k]=50;P.setOverall(prof,lv);
  const r=PF.drills.runHeadless(key,prof,s*7919);hits+=r.hits;reps+=r.reps;tot+=r.total;if(r.ok)perfect++;acc+=r.acc*r.hits;
  if(r.avgPlay){play+=r.avgPlay;np++}for(const k in r.why)why[k]=(why[k]||0)+r.why[k]}
 console.log(`niveau ${String(lv).padStart(3)} | touchés ${hits}/${reps} (${(100*hits/reps).toFixed(0)}%) | sans faute ${perfect}/${N} | contrôle→passe ${(play/(np||1)).toFixed(2)}s | écart ${(acc/(hits||1)).toFixed(1)}px | score ${(tot/N).toFixed(1)} | échecs ${JSON.stringify(why)}`)}
