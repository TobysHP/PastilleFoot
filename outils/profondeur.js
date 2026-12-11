// Usage : node outils/passesuit.js [N=16] → passer-suivre par niveau
global.window=global;const dir=require('path').resolve(__dirname,'..');
for(const f of ['engine','profiles','coach','ai','gestes','drills','drills2'])require(dir+'/js/'+f+'.js');
const P=PF.profiles,N=+process.argv[2]||16;
function mulberry(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
for(const lv of [0,20,40,60,80,100]){let good=0,fails=0,perfect=0,time=0,tot=0,out=0,dev=0;const why={};
 for(let s=1;s<=N;s++){Math.random=mulberry(s*7919+17);const prof={name:'T',poste:'',attr:{}};for(const a of P.ATTRS)prof.attr[a.k]=50;P.setOverall(prof,lv);
  const r=PF.drills.runHeadless('profondeur',prof,s*7919);good+=r.hits;fails+=6-r.hits;perfect+=r.ok?1:0;time+=r.time;tot+=r.total;out+=r.avgSp;dev+=r.avgDev;for(const k in r.why)why[k]=(why[k]||0)+r.why[k]}
 console.log(`niveau ${String(lv).padStart(3)} | portes ${good}/${6*N} | sans faute ${perfect}/${N} | ${(time/N).toFixed(1)}s  | vitesse gardée ${(100*out/N).toFixed(0)}% | écart ligne ${(dev/N).toFixed(0)}px | score ${(tot/N).toFixed(1)} | ${JSON.stringify(why)}`)}
