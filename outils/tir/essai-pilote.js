// pilote simple pour vérifier les règles des paliers de tir (16 décembre) : se placer derrière le ballon dans l'axe du point visé, puis frapper à fond
global.window=global;const LAB=require('path').resolve(__dirname,'../..');for(const f of ['engine','profiles','coach','valeur','ai','gestes','drills','drills2','drills3','decision','drills4','conduite-reseau','passe-reseau'])require(LAB+'/js/'+f+'.js');PF.engine.setField(2);
const DR=PF.drills,P=PF.profiles,H=Math.hypot;const prof=()=>{const pr={name:'T',poste:'',attr:{}};for(const a of P.ATTRS)pr.attr[a.k]=50;P.setOverall(pr,100);return pr;};
const vers=(ux,uy,k)=>[Math.max(-uy,0),Math.max(uy,0),Math.max(-ux,0),Math.max(ux,0),k||0];
function pilote(d){const m=d.m,p=m.players[0],b=m.ball,C=d.B,L=d.L.sits[d.rep];const l=H(C.x-b.x,C.y-b.y)||1,ux=(C.x-b.x)/l,uy=(C.y-b.y)/l,gx=b.x+b.vx*6-ux*25.2,gy=b.y+b.vy*6-uy*25.2,dg=H(gx-p.x,gy-p.y),lb=H(b.x-p.x,b.y-p.y)||1;
 const al=Math.acos(Math.max(-1,Math.min(1,((b.x-p.x)*ux+(b.y-p.y)*uy)/lb))),libre=!L.gk||Math.abs(d.adv.y-C.y)>70;
 if(lb<=29.5&&al<0.05&&!p.lock&&libre)return vers((b.x-p.x)/lb,(b.y-p.y)/lb,1);
 let tx=gx,ty=gy;const dot=((p.x-b.x)*ux+(p.y-b.y)*uy);if(dot>-5&&lb<60){const sx=-uy,sy=ux,sg=((p.x-b.x)*sx+(p.y-b.y)*sy)>=0?1:-1;tx=b.x+sg*sx*34-ux*10;ty=b.y+sg*sy*34-uy*10;}
 const dd=H(tx-p.x,ty-p.y)||1;return dg<1.2?vers(0,0,0):vers((tx-p.x)/dd,(ty-p.y)/dd,0);}
const NG=+process.argv[2]||60;
for(const k of ['tir1','tir2','tir3','tir4','tir5','tir6','tir7']){const R={};let n=0,ok=0,st=0,sD=0,sV=0;const t0=Date.now();
 for(let g=1;g<=NG;g++){const d=DR.create(k,prof(),g*7919,{});let gd=0;while(!d.done&&gd++<8*700){d.impose=d.phase==='play'?pilote(d):[0,0,0,0,0];DR.tick(d);}
  for(const r of d.results){n++;R[r.out]=(R[r.out]||0)+1;sD+=r.D;if(r.ok){ok++;st+=r.t;sV+=r.vol;}}}
 console.log(k,'·',n,'tirs · point visé à',(sD/n).toFixed(0),'px · pilote :',ok,'réussis,',(st/(ok||1)).toFixed(0),'images (vol seul',(sV/(ok||1)).toFixed(0)+') ·',JSON.stringify(R),'·',Date.now()-t0,'ms');}
