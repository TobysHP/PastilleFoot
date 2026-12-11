// Usage : node outils/passing2.js [N] [exercice]  → relais, passe longue, rondo, une-deux mur : résultats par niveau
global.window=global;const dir=require('path').resolve(__dirname,'..');
for(const f of ['engine','profiles','coach','ai','gestes','drills','drills2'])require(dir+'/js/'+f+'.js');
const P=PF.profiles,N=+process.argv[2]||6,only=process.argv[3];
for(const key of ['relais','passeLongue','rondo','murUnDeux']){if(only&&key!==only)continue;console.log('== '+PF.drills.DRILLS[key].label);
 for(const lv of [20,60,100]){const rows=[];let tot=0,ok=0,time=0;
  for(let s=1;s<=N;s++){const prof={name:'T',poste:'',attr:{}};for(const a of P.ATTRS)prof.attr[a.k]=50;P.setOverall(prof,lv);
   const d=PF.drills.create(key,prof,s*7919,{defLevel:60});while(!d.done)PF.drills.tick(d);const r=PF.drills.score(d);tot+=r.total;ok+=r.ok?1:0;time+=r.time;if(s<=3)rows.push(r.res)}
  console.log(`niveau ${String(lv).padStart(3)} | score ${(tot/N).toFixed(1)} | réussis ${ok}/${N} | temps ${(time/N).toFixed(1)}s | ex: ${rows.join(' ; ')}`)}}
