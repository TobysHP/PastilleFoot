global.window=global;const dir=require('path').resolve(__dirname,'..');process.argv.splice(2,0,'');
// Usage : node outils/lvl2.js "80,60;60,40" 30   → niveau global contre niveau global
require(dir+'/js/engine.js');require(dir+'/js/profiles.js');require(dir+'/js/coach.js');require(dir+'/js/ai.js');require(dir+'/js/gestes.js');
const P=PF.profiles;const N=+process.argv[4]||40;
for(const pair of process.argv[3].split(';')){const [a,b]=pair.split(',').map(Number);let w=[0,0,0],g=[0,0];
 for(let i=0;i<N;i++){const used=new Set();const ta=P.makeTeam('equilibre',used),tb=P.makeTeam('equilibre',used);
  ta.forEach(p=>P.setOverall(p,a));tb.forEach(p=>P.setOverall(p,b));const sw=i%2;
  const m=PF.engine.createMatch(sw?[tb,ta]:[ta,tb],{minutes:2,kickTeam:0});PF.coach.attach(m,[PF.coach.makeCoach('equilibre'),PF.coach.makeCoach('equilibre')]);let s=0;
  while(!m.over&&s<2*3600*2){PF.engine.step(m,PF.ai.think(m));s++}
  const sa=m.score[sw],sb=m.score[1-sw];g[0]+=sa;g[1]+=sb;w[sa>sb?0:sa<sb?1:2]++}
 console.log(`${a} vs ${b}: V/D/N ${w.join('/')}  buts ${g.join('-')}`)}
