// Usage : [EX=auPiedEspace] node outils/lignes.js [N=12] [niveau défenseurs=60] → exercice « Lignes de passe » par niveau
global.window=global;const dir=require('path').resolve(__dirname,'..');
for(const f of ['engine','profiles','coach','ai','gestes','drills','drills2','drills3','decision','drills4'])require(dir+'/js/'+f+'.js');if(process.env.W)Object.assign(PF.aiParams,JSON.parse(process.env.W));
const EX=process.env.EX||'lignesPasse';const P=PF.profiles,N=+process.argv[2]||12,dl=+process.argv[3]||60,lvs=process.argv[4]?process.argv[4].split(',').map(Number):[0,20,40,60,80,100];
function mulberry(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
for(const lv of lvs){const S={open:0,closed:0,noPass:0,recv:0,best:0,tDec:0,n:0,agree:0,judged:0,mg:0,inst:0},why={},conf={oo:0,oc:0,co:0,cc:0};
 for(let s=1;s<=N;s++){Math.random=mulberry(s*7919+17);const prof={name:'T',poste:'',attr:{}};for(const a of P.ATTRS)prof.attr[a.k]=50;P.setOverall(prof,lv);
  const d=PF.drills.create(EX,prof,s*7919,{defLevel:dl});while(!d.done)PF.drills.tick(d);const r=PF.drills.DRILLS[EX].score(d);S.sp=(S.sp||0)+r.spaceN;
  for(const k of ['open','closed','noPass','recv','best','n','agree','judged'])S[k]+=r[k];S.tDec+=r.tDec/N;S.mg+=r.mg/N;for(const k in r.why)why[k]=(why[k]||0)+r.why[k];
  for(const x of d.results){if(x.instinct)S.inst++;}for(const x of d.results)if(!x.noPass&&!x.reflex)conf[(x.open?'o':'c')+(x.recv?'o':'c')]++}
 console.log(`niveau ${String(lv).padStart(3)} | ouvertes ${S.open}/${S.n} | fermées ${S.closed} | sans passe ${S.noPass} | meilleure ${S.best} | reçues ${S.recv} | espace ${S.sp} | instinct ${S.inst} | décision ${S.tDec.toFixed(2)}s | marge ${S.mg.toFixed(0)} im. | juge≈réalité ${S.agree}/${S.judged} (ouverte&reçue ${conf.oo}, ouverte&perdue ${conf.oc}, fermée&reçue ${conf.co}, fermée&perdue ${conf.cc}) | ${JSON.stringify(why)}`)}
