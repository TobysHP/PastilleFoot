// Usage : node outils/protection.js 10   → protection sous pression : porteur (niveaux) contre défenseur (niveaux)
global.window=global;const dir=require('path').resolve(__dirname,'..');
for(const f of ['engine','profiles','coach','ai','gestes','drills'])require(dir+'/js/'+f+'.js');
const P=PF.profiles,N=+process.argv[2]||10;
console.log('Secondes tenues (sur 10) et réussites — lignes : porteur, colonnes : défenseur');
console.log('porteur \\ déf.   20            60            100');
for(const la of [20,60,100]){const row=[];
 for(const ld of [20,60,100]){let h=0,ok=0;const why={};
  for(let s=1;s<=N;s++){const prof={name:'T',poste:'',attr:{}};for(const a of P.ATTRS)prof.attr[a.k]=50;P.setOverall(prof,la);
   const r=PF.drills.runHeadless('protection',prof,s*7919,0,{defLevel:ld});h+=r.held;ok+=r.ok?1:0;if(r.why)why[r.why]=(why[r.why]||0)+1}
  row.push(`${(h/N).toFixed(1)}s ${ok}/${N}`.padEnd(14))}
 console.log(`niveau ${String(la).padStart(3)}       ${row.join('')}`)}
