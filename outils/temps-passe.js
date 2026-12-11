// Mesure le temps décision → frappe d'une passe selon l'angle (axe joueur→ballon / cible) et la vitesse du ballon conduit,
// au niveau 100, cible à 200 px. C'est la table TX de js/ai.js (« le cerveau connaît son corps », réglage txOn).
// Usage : node outils/temps-passe.js            → affiche la table
//         node outils/temps-passe.js ecrire     → l'écrit dans js/ai.js (entre /*TEMPS*/ et /*FIN*/)
global.window=global;
for(const f of ['engine','profiles','coach','valeur','ai','gestes','drills','drills2','drills3','decision','drills4'])require(require('path').resolve(__dirname,'..','js',f+'.js'));
const ECRIRE=process.argv.includes('ecrire');
const P=PF.profiles, F=PF.F, DR=PF.drills.DRILLS.passeCourse; function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
Math.random=mulberry(5); const pr={name:'T',poste:'',attr:{}}; for(const a of P.ATTRS)pr.attr[a.k]=50; P.setOverall(pr,+process.env.LV||100);
const d=PF.drills.create('passeCourse',pr,4242,{}), m=d.m, p=m.players[0], b=m.ball;
const VS=[0,0.5,1,1.5,2,2.4], AS=[0,20,40,60,80,100,120,140,160,180], DIST=+process.env.DIST||200, out={};
function trial(v, ang, sgn, h){
  const hd={x:Math.cos(h),y:Math.sin(h)}, B={x:-100,y:0}, th=h+sgn*ang*Math.PI/180, tgt={x:B.x+Math.cos(th)*DIST,y:B.y+Math.sin(th)*DIST};
  const L=d.L.balls[0]; Object.assign(L,{hd,B,tgt,s:{x:B.x,y:B.y},sig:0,T:{x:B.x+hd.x*300,y:B.y+hd.y*300},ang,type:'x',label:'x'});
  d.rep=0; d.done=false; d.t=0; d.results.length=0; DR.rep(d);
  b.x=B.x; b.y=B.y; b.vx=hd.x*v; b.vy=hd.y*v; p.x=B.x-hd.x*25.5; p.y=B.y-hd.y*25.5; p.vx=hd.x*v; p.vy=hd.y*v;
  for(let i=0;i<F.HIST;i++){ const hh=m.hist[i]; hh[0]=b.x;hh[1]=b.y;hh[2]=b.vx;hh[3]=b.vy; for(const q of m.players){const o=(q.id+1)*4; hh[o]=q.x;hh[o+1]=q.y;hh[o+2]=q.vx;hh[o+3]=q.vy;} }
  d.phase='play'; d.phaseT=0; d.v0=v; d.vmin=v; d.touches=0; d.inTouch=true; d.brs[0].action=null;
  let it=0; while(!d.results.length&&it<700){ PF.drills.tick(d); it++; }
  const r=d.results[0]||{}; return { tk: r.tk!=null ? r.tk*60 : null, ok: !!r.gate };
}
for(const v of VS){ out[v]={}; for(const ang of AS){ const ts=[]; let ok=0,n=0; for(const sgn of (ang===0||ang===180?[1]:[1,-1])) for(const h of [0,0.35,-0.35]){ const r=trial(v,ang,sgn,h); n++; if(r.tk!=null) ts.push(r.tk); if(r.ok) ok++; }
  out[v][ang]={ t: ts.length?ts.reduce((a,x)=>a+x,0)/ts.length:null, played: ts.length, ok, n }; } }
console.log('images entre la décision et la frappe (60 images = 1 s) — lignes : vitesse du ballon (px/image), colonnes : angle');
console.log('v\\angle '+AS.map(a=>String(a).padStart(6)).join(''));
for(const v of VS) console.log(String(v).padEnd(8)+AS.map(a=>{const c=out[v][a]; return (c.t==null?'  —':c.t.toFixed(0)).padStart(5)+(c.ok<c.n?'*':' ');}).join(''));
console.log('* = au moins une passe jamais jouée ou à côté');
if(ECRIRE){ const fs=require('fs'), f=require('path').resolve(__dirname,'..','js','ai.js'); let src=fs.readFileSync(f,'utf8'); const i=src.indexOf('/*TEMPS*/'), j=src.indexOf('/*FIN*/',i); if(i<0||j<0) throw new Error('repères introuvables dans ai.js');
  const tab='{ V: '+JSON.stringify(VS).replace(/,/g,', ')+', A: '+JSON.stringify(AS).replace(/,/g,', ')+', T: '+JSON.stringify(VS.map(v=>AS.map(a=>Math.round(out[v][a].t??240))))+' }';
  fs.writeFileSync(f, src.slice(0,i+9)+tab+src.slice(j)); console.log('Table écrite dans js/ai.js'); }
