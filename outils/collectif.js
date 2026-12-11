// Usage : node outils/collectif.js 70 8   → mesures du jeu collectif à un niveau donné (8 matchs de 2 min)
global.window=global;const dir=require('path').resolve(__dirname,'..');
for(const f of ['engine','profiles','coach','ai','gestes'])require(dir+'/js/'+f+'.js');
const P=PF.profiles;const lv=+process.argv[2]||70,N=+process.argv[3]||8;
let passes=0,ok=0,back=0,chains=[],chain=0,lostPress=0,poss=0,goals=0,shots=0;
for(let g=0;g<N;g++){const used=new Set();const ta=P.makeTeam('equilibre',used),tb=P.makeTeam('equilibre',used);ta.forEach(p=>P.setOverall(p,lv));tb.forEach(p=>P.setOverall(p,lv));
 const m=PF.engine.createMatch([ta,tb],{minutes:2});if(PF.config&&PF.config.coach)PF.coach.attach(m,[PF.coach.makeCoach('equilibre'),PF.coach.makeCoach('equilibre')]);
 let lastTeam=null;
 for(let s=0;s<7200&&!m.over;s++){const before=m.lastTouch;PF.engine.step(m,PF.ai.think(m));
  for(const e of m.events){if(e.type==='kick'&&(e.p.intent==='pass'||e.p.intent==='bank')){if((m.ball.vx)*(e.p.team===0?1:-1)<0)back++}if(e.type==='goal')goals++}
  const L=m.lastTouch;
  if(L&&L!==before){                       // nouveau toucheur
   if(lastTeam===L.team){if(before&&before!==L)chain++}
   else{if(lastTeam!==null){chains.push(chain);poss++;
     // perte sous pression : le perdant avait un adversaire à moins de 50 px
     if(before){let near=1e9;for(const q of m.players)if(q.team!==before.team)near=Math.min(near,Math.hypot(q.x-before.x,q.y-before.y));if(near<60)lostPress++}}
    chain=0;lastTeam=L.team}}}
 for(const p of m.players){passes+=p.st.passes;ok+=p.st.passOk;shots+=p.st.shots}}
const avg=a=>a.reduce((s,x)=>s+x,0)/(a.length||1);
console.log(`niveau ${lv} | passes/match ${(passes/N).toFixed(1)} (réussies ${(100*ok/(passes||1)).toFixed(0)}%, en retrait ${(100*back/(passes||1)).toFixed(0)}%) | passes par possession ${avg(chains).toFixed(2)} | possessions à 3+ passes ${(100*chains.filter(c=>c>=3).length/(chains.length||1)).toFixed(1)}% | pertes sous pression ${(100*lostPress/(poss||1)).toFixed(0)}% | tirs/match ${(shots/N).toFixed(1)} | buts/match ${(goals/N).toFixed(1)}`);
