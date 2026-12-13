// Fluidité de la conduite du nouveau joueur dans un exercice : vitesse du ballon pendant les conduites, changements de direction,
// durée d'une même direction, part du temps où le ballon est loin d'elle.
// Usage : [ETAPE=2] [GESTE=1] [N=40 passages] [S0=7000000] node fluidite.js poids.json
const fs=require('fs'); const E=require('./env.js'),{PF,F,PO}=E,H=Math.hypot; const ETAPE=+process.env.ETAPE||2, N=+process.env.N||40, S0=+process.env.S0||7000000;
PO.load(JSON.parse(fs.readFileSync(process.argv[2],'utf8')));
let dec=0, same=0, vois=0, gros=0, img=0, dist=0, runs=[], loin=0, tsit=0, nsit=0;
for(let s=S0+1;s<=S0+N;s++){ const ep=E.episode(ETAPE,s), d=ep.d, br=d.brs[ep.aid], q=E.joueuse(d,ep.aid); let last=null, prevA=null, rep=-1, it=0, run=0;
 while(!d.done&&it<80000){ if(d.phase==='play'&&d.rep!==rep){rep=d.rep; prevA=null; last=null; if(run)runs.push(run); run=0;}
  const bx=d.m.ball.x, by=d.m.ball.y; PF.drills.tick(d); it++;
  if(d.phase!=='play') continue;
  if(br.pn&&br.pn!==last){ last=br.pn; if(last.a>=PO.NS){ dec++; if(prevA!=null){ const nd=PO.ND, df=Math.min((last.a-prevA+nd)%nd,(prevA-last.a+nd)%nd)*360/nd; if(df===0){same++;run++;} else { if(run)runs.push(run); run=0; if(df<=45)vois++; else gros++; } } prevA=last.a; } else prevA=null; }
  if(br.pn&&br.pn.a>=PO.NS){ img++; dist+=H(d.m.ball.x-bx,d.m.ball.y-by); if(H(d.m.ball.x-q.x,d.m.ball.y-q.y)>45) loin++; } }
 for(const r of d.results){ tsit+=r.t||0; nsit++; } }
runs.sort((a,b)=>a-b);
console.log(`${process.env.GESTE==='1'?'geste appris':'geste écrit'} · ${nsit} situations, ${(tsit/nsit).toFixed(1)} s chacune · ballon ${(dist/img).toFixed(2)} px par image pendant les conduites · même direction ${(100*same/dec).toFixed(0)} %, voisine ${(100*vois/dec).toFixed(0)} %, virage de 90° ou plus ${(100*gros/dec).toFixed(0)} % · une direction tient ${(runs[Math.floor(runs.length/2)]+1)*10} images (médiane) · ballon à plus de 45 px d'elle ${(100*loin/img).toFixed(1)} % du temps`);
