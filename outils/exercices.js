// Usage : node outils/exercices.js slalom 8   → score moyen par niveau (0 à 100) sur 8 parcours tirés au hasard
global.window=global;const dir=require('path').resolve(__dirname,'..');
for(const f of ['engine','profiles','coach','ai','gestes','drills'])require(dir+'/js/'+f+'.js');
const P=PF.profiles,key=process.argv[2]||'slalom',N=+process.argv[3]||8;
console.log(`${PF.drills.DRILLS[key].label} — moyenne sur ${N} parcours`);
for(const lv of [0,20,40,60,80,100]){let t=0,tot=0,lost=0,touch=0,miss=0,ok=0,pr=0,wh=0;
 for(let s=1;s<=N;s++){const prof=P.makePlayer('Testeur',3,lv,0);P.setOverall(prof,lv);const r=PF.drills.runHeadless(key,prof,s*7919);t+=r.time;tot+=r.total;lost+=r.lost;touch+=r.touch;miss+=r.miss;ok+=r.ok?1:0;pr+=r.prog;wh+=r.whip}
 console.log(`niveau ${String(lv).padStart(3)} | réussis ${ok}/${N} | temps ${(t/N).toFixed(1)}s | pertes ${(lost/N).toFixed(1)} | plots touchés ${(touch/N).toFixed(1)} | manqués ${(miss/N).toFixed(1)} | progression ${(100*pr/N).toFixed(0)}% | zigzag ${(wh/N/6.283).toFixed(2)} tour | score ${(tot/N).toFixed(1)}`)}
