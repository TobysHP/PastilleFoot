// Usage : node outils/adapt.js 30   → coach adaptation 100 contre 0 (mêmes joueurs, même plan)
global.window=global;const dir=require('path').resolve(__dirname,'..');
require(dir+'/js/engine.js');require(dir+'/js/profiles.js');require(dir+'/js/coach.js');require(dir+'/js/ai.js');require(dir+'/js/gestes.js');
const P=PF.profiles,C=PF.coach;const N=+process.argv[2]||20;let w=[0,0,0],g=[0,0],adj=[0,0];
for(let i=0;i<N;i++){const used=new Set();const ta=P.makeTeam('equilibre',used),tb=P.makeTeam('equilibre',used);ta.forEach(p=>P.setOverall(p,70));tb.forEach((p,k)=>{p.attr={...ta[k].attr}});
 const ca=C.makeCoach('equilibre'),cb=C.makeCoach('equilibre');ca.attr.adaptation=100;cb.attr.adaptation=0;const sw=i%2;
 const m=PF.engine.createMatch(sw?[tb,ta]:[ta,tb],{minutes:2,kickTeam:0});C.attach(m,sw?[cb,ca]:[ca,cb]);
 let s=0;while(!m.over&&s<2*3600*2){PF.engine.step(m,PF.ai.think(m));s++}
 const sa=m.score[sw],sb=m.score[1-sw];g[0]+=sa;g[1]+=sb;w[sa>sb?0:sa<sb?1:2]++;for(const l of m.coachLog)adj[l.team===sw?0:1]++}
console.log(`adaptation 100 vs 0 : V/D/N ${w.join('/')}  buts ${g.join('-')}  ajustements ${adj.join('-')}`);
