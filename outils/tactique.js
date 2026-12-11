// Usage : node outils/tactique.js "pressing,contre;direct,equilibre" 30   → plan contre plan, joueurs identiques (niveau 70)
global.window=global;const dir=require('path').resolve(__dirname,'..');
require(dir+'/js/engine.js');require(dir+'/js/profiles.js');require(dir+'/js/coach.js');require(dir+'/js/ai.js');require(dir+'/js/gestes.js');
const P=PF.profiles,C=PF.coach;const N=+process.argv[3]||20,LV=+process.argv[4]||70;
for(const pair of process.argv[2].split(';')){const [a,b]=pair.split(',');let w=[0,0,0],g=[0,0],sh=[0,0],pa=[0,0],poss=[0,0],adj=0;
 for(let i=0;i<N;i++){const used=new Set();const ta=P.makeTeam('equilibre',used),tb=P.makeTeam('equilibre',used);
  ta.forEach((p,k)=>{P.setOverall(p,LV)});tb.forEach((p,k)=>{p.attr={...ta[k].attr}});   // joueurs strictement identiques
  const ca=C.makeCoach(a),cb=C.makeCoach(b);const sw=i%2;
  const m=PF.engine.createMatch(sw?[tb,ta]:[ta,tb],{minutes:2,kickTeam:0});C.attach(m,sw?[cb,ca]:[ca,cb]);
  let s=0;while(!m.over&&s<2*3600*2){PF.engine.step(m,PF.ai.think(m));s++}
  const ia=sw,ib=1-sw;g[0]+=m.score[ia];g[1]+=m.score[ib];w[m.score[ia]>m.score[ib]?0:m.score[ia]<m.score[ib]?1:2]++;poss[0]+=m.poss[ia];poss[1]+=m.poss[ib];adj+=m.coachLog.length;
  for(const p of m.players){const k=p.team===ia?0:1;sh[k]+=p.st.shots;pa[k]+=p.st.passes}}
 const tp=poss[0]+poss[1];
 console.log(`${a} vs ${b}: V/D/N ${w.join('/')} | buts ${g.join('-')} | tirs ${sh.map(x=>(x/N).toFixed(1)).join('-')} | passes ${pa.map(x=>(x/N).toFixed(1)).join('-')} | poss ${(100*poss[0]/tp).toFixed(0)}% | ajustements ${adj}`)}
