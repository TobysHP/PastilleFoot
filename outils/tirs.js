// Usage : node outils/tirs.js [N=12] [exercice] [niveau gardien=60] → buts, coins, temps et causes d'échec par niveau
global.window=global;const dir=require('path').resolve(__dirname,'..');
for(const f of ['engine','profiles','coach','ai','gestes','drills','drills2','drills3'])require(dir+'/js/'+f+'.js');
const P=PF.profiles,N=+process.argv[2]||12,only=process.argv[3],gk=+process.argv[4]||60;
function mulberry(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
for(const key of (PF.drills.ANCIENNES || PF.drills.CATEGORIES).tir.drills){if(only&&key!==only)continue;console.log('== '+PF.drills.DRILLS[key].label+(PF.drills.DRILLS[key].usesDef?` (gardien ${gk})`:''));
 for(const lv of [0,20,40,60,80,100]){let goals=0,n=0,corner=0,perfect=0,t=0,tot=0;const why={};
  for(let s=1;s<=N;s++){Math.random=mulberry(s*7919+17);const prof={name:'T',poste:'',attr:{}};for(const a of P.ATTRS)prof.attr[a.k]=50;P.setOverall(prof,lv);
   const r=PF.drills.runHeadless(key,prof,s*7919,0,{defLevel:gk});goals+=r.goals;n+=r.miss+r.goals;corner+=r.corner||0;perfect+=r.ok?1:0;t+=r.avgT;tot+=r.total;for(const k in r.why)why[k]=(why[k]||0)+r.why[k]}
  console.log(`niveau ${String(lv).padStart(3)} | buts ${goals}/${n} (${(100*goals/n).toFixed(0)}%) | coin ${corner} | parfaits ${perfect}/${N} | temps ${(t/N).toFixed(2)}s | score ${(tot/N).toFixed(1)} | ${JSON.stringify(why)}`)}}
