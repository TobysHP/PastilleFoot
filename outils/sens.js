global.window=global;const dir=require('path').resolve(__dirname,'..');process.argv.splice(2,0,'');
// Usage : node outils/sens.js vision,defense 30   → effet de chaque attribut (100 contre 20, le reste à 60)
require(dir+'/js/engine.js');require(dir+'/js/profiles.js');require(dir+'/js/coach.js');require(dir+'/js/ai.js');require(dir+'/js/gestes.js');
const P=PF.profiles;const only=process.argv[3]?process.argv[3].split(','):P.ATTRS.map(a=>a.k);const N=+process.argv[4]||20;
const mk=(k,v)=>PF.profiles.POSTES.map((_,i)=>{const a={};for(const x of P.ATTRS)a[x.k]=60;if(k)a[k]=v;return{name:'P'+i,poste:'',attr:a}});
for(const k of only){let w=[0,0,0],g=[0,0];
 for(let i=0;i<N;i++){const A=mk(k,100),B=mk(k,20);const sw=i%2;
  const m=PF.engine.createMatch(sw?[B,A]:[A,B],{minutes:2,kickTeam:0});PF.coach.attach(m,[PF.coach.makeCoach('equilibre'),PF.coach.makeCoach('equilibre')]);let s=0;
  while(!m.over&&s<2*3600*2){PF.engine.step(m,PF.ai.think(m));s++}
  const sa=m.score[sw],sb=m.score[1-sw];g[0]+=sa;g[1]+=sb;w[sa>sb?0:sa<sb?1:2]++}
 console.log(`${k.padEnd(13)} 100 vs 20 : V/D/N ${w.join('/')}  buts ${g.join('-')}`)}
