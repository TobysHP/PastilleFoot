// Le geste « amener le ballon dans une direction » : son exercice, la mesure du geste écrit, et la collecte d'exemples pour un geste appris.
// L'exercice : une joueuse et un ballon, départ quelconque (lancée ou non, ballon devant, sur le côté ou derrière). On lui demande une direction
// pendant 60 images, puis une autre (la même 4 fois sur 10, sinon un virage de 45° à 180°) pendant 60 images. Note : le chemin gagné par le ballon
// dans la direction demandée (px), moins 0,3 × l'écart sur le côté. Si le ballon s'éloigne à plus de 60 px d'elle, il est perdu (note arrêtée, −30 px).
//   node geste-conduite.js ecrit [N=400]                      → le geste écrit (action « carry » du cerveau, redemandée toutes les 10 images comme le fait le réseau de décision)
//   node geste-conduite.js reseau poids.json [N=400]          → le geste appris
//   node geste-conduite.js collecte sortie.bin [N] [poids] [EPS] → exemples : pour chaque situation visitée, les 54 touches possibles essayées pendant une décision (3 images)
// Le geste appris choisit toutes les 3 images une course (8 directions ou rien) et une façon de toucher le ballon :
//   0 contact simple · 1 contact amorti · 2 et 3 contact orienté vers la direction demandée (poussée 2 ou 3 px par image) · 4 et 5 frappe dosée (35 % ou 60 %).
// Ce sont les commandes du moteur, avec les mêmes limites que les gestes écrits (amorti 1, qualité du contrôle orienté 0,9945).
const path = require('path'), fs = require('fs'); global.window = global;
const LAB = process.env.LAB || path.resolve(__dirname, '../..');
for (const f of ['engine', 'profiles', 'coach', 'valeur', 'ai', 'gestes', 'possession']) require(LAB + '/js/' + f + '.js');
PF.engine.setField(3);                                         // grand terrain : les bords ne comptent pas dans cet exercice
const P = PF.profiles, H = Math.hypot, F = PF.F, NM = 9, NK = 6, NA = NM * NK, NO = 7, LOST = +process.env.LOST || 60, PRES = +process.env.PRES || 0, PRES0 = +process.env.PRES0 || 32, T1 = 60, TT = 120, REP = 3;   // LOST : distance où le ballon est perdu ; PRES : coût par décision et par px au-delà de PRES0 (ballon gardé près d'elle)
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const mk = (n) => { const p = { name: n, poste: '', attr: {} }; for (const a of P.ATTRS) p.attr[a.k] = 50; P.setOverall(p, 100); return p; };
function monde() { Math.random = mulberry(7); const m = PF.engine.createMatch([[mk('A'), mk('A2')], [mk('G'), mk('D')]], { minutes: 3 }); const [a, a2, k, d] = m.players; k.slot = 0; a.slot = 3; a2.slot = 2; d.slot = 1; m.phase = 'play'; m.kickoff = false;
  a2.x = -F.W + 40; a2.y = -F.H + 40; k.x = F.W - 20; k.y = F.H - 40; d.x = -F.W + 40; d.y = F.H - 40; for (const q of [a2, k, d]) q.vx = q.vy = 0; return { m, a }; }
// situation de départ n° s : vitesse de la joueuse, place et vitesse du ballon, les deux directions demandées
function depart(s) { if (process.env.DROIT) { const t1 = (s % 8) * Math.PI / 4; return { pvx: 0, pvy: 0, bx: Math.cos(t1) * 26, by: Math.sin(t1) * 26, bvx: 0, bvy: 0, t1, t2: t1, dl: 0 }; }   // DROIT=1 : cas d'école, à l'arrêt, ballon devant, tout droit
  const R = mulberry(s * 7919 + 11), sp = R() < 0.25 ? 0 : R() * 2.75, va = R() * 6.2832, ba = R() * 6.2832, bd = 25.5 + R() * 10, t1 = R() * 6.2832, dl = R() < 0.4 ? 0 : [45, 90, 135, 180][Math.floor(R() * 4)] * (R() < 0.5 ? 1 : -1);
  return { pvx: Math.cos(va) * sp, pvy: Math.sin(va) * sp, bx: Math.cos(ba) * bd, by: Math.sin(ba) * bd, bvx: Math.cos(va) * sp + (R() - 0.5), bvy: Math.sin(va) * sp + (R() - 0.5), t1, t2: t1 + dl * Math.PI / 180, dl: Math.abs(dl) }; }
function pose(W, st) { const { m, a } = W, b = m.ball; a.x = 0; a.y = 0; a.vx = st.pvx; a.vy = st.pvy; a.lock = false; a.kicking = false; b.x = st.bx; b.y = st.by; b.vx = st.bvx; b.vy = st.bvy; m.lastTouch = null; }
const obs = (W, th) => { const { m, a } = W, b = m.ball, c = Math.cos(th), s = Math.sin(th), r = (x, y) => [x * c + y * s, -x * s + y * c];
  return [...r(a.vx, a.vy).map((v) => v / 3), ...r(b.x - a.x, b.y - a.y).map((v) => v / 30), ...r(b.vx, b.vy).map((v) => v / 3), a.lock ? 1 : 0]; };
// la touche n° act, pour une direction demandée th
function touche(act, th) { const mv = act % NM, k = Math.floor(act / NM), an = th + mv * Math.PI / 4, o = { dx: mv === 8 ? 0 : Math.cos(an), dy: mv === 8 ? 0 : Math.sin(an), k: false, power: 1, ctrl: 0 };
  if (k === 1) o.ctrl = 1; else if (k === 2 || k === 3) { o.ctrl = 1; o.orient = { x: Math.cos(th), y: Math.sin(th) }; o.orientQ = 0.9945; o.orientS = k === 2 ? 2 : 3; } else if (k >= 4) { o.k = true; o.power = k === 4 ? 0.35 : 0.6; }
  return o; }
const snap = (W) => { const { m, a } = W, b = m.ball; return [a.x, a.y, a.vx, a.vy, a.lock, a.kicking, b.x, b.y, b.vx, b.vy, m.tick, m.lastTouch, a.lastTouchTick]; };
const back = (W, s) => { const { m, a } = W, b = m.ball; [a.x, a.y, a.vx, a.vy, a.lock, a.kicking, b.x, b.y, b.vx, b.vy, m.tick, m.lastTouch, a.lastTouchTick] = s; };
// une image avec la touche donnée ; renvoie le chemin gagné (px, dans la direction th) et si le ballon est perdu
// une décision = la touche donnée tenue REP images ; renvoie le chemin gagné (px, dans la direction th) et si le ballon est perdu
function image(W, inp, th) { const { m, a } = W, b = m.ball, x0 = b.x, y0 = b.y, I = {}; I[a.id] = inp; let perdu = false;
  for (let i = 0; i < REP && !perdu; i++) { PF.engine.step(m, I); perdu = H(b.x - a.x, b.y - a.y) > LOST; }
  const dx = b.x - x0, dy = b.y - y0, c = Math.cos(th), s = Math.sin(th); return { gain: dx * c + dy * s - 0.3 * Math.abs(-dx * s + dy * c), perdu, d: H(b.x - a.x, b.y - a.y) }; }

// --- le réseau du geste (calcul sans dépendance) ---
function charge(f) { const N = JSON.parse(fs.readFileSync(f, 'utf8')); return (x) => { for (let l = 0; l < N.L.length; l++) { const Wl = N.L[l].W, B = N.L[l].b, o = new Array(B.length); for (let j = 0; j < B.length; j++) { let s = B[j]; const w = Wl[j]; for (let i = 0; i < x.length; i++) s += w[i] * x[i]; o[j] = l < N.L.length - 1 && s < 0 ? 0 : s; } x = o; } return x; }; }
const argmax = (q) => { let b = 0; for (let i = 1; i < q.length; i++) if (q[i] > q[b]) b = i; return b; };

const mode = process.argv[2];
if (mode === 'ecrit' || mode === 'reseau') {
  const net = mode === 'reseau' ? charge(process.argv[3]) : null, N = +process.argv[mode === 'reseau' ? 4 : 3] || 400, W = monde(), par = {}; let tot = 0, perdus = 0, vd = 0, nd = 0, nimg = 0, nloin = 0;
  let br = null; if (!net) { PF.ai.think(W.m); br = W.m.ai.brains[W.a.id]; for (const q of W.m.players) if (q !== W.a) W.m.ai.brains[q.id].force = { type: 'support', spot: { x: q.x, y: q.y }, label: '' }; }
  for (let s = 1000001; s <= 1000000 + N; s++) { const st = depart(s); pose(W, st); Math.random = mulberry(s); let note = 0, perdu = false, T = null; const b = W.m.ball;
    for (let t = 0; t < TT && !perdu; t += net ? REP : 1) { const th = t < T1 ? st.t1 : st.t2; let r;
      if (net) r = image(W, touche(argmax(net(obs(W, th))), th), th);
      else { if (t % 10 === 0) T = { x: b.x + Math.cos(th) * 150, y: b.y + Math.sin(th) * 150 }; br.force = { type: 'carry', T, path: [{ x: b.x, y: b.y }, T], label: '' };
        const x0 = b.x, y0 = b.y; PF.engine.step(W.m, PF.ai.think(W.m)); const dx = b.x - x0, dy = b.y - y0, c = Math.cos(th), sn = Math.sin(th); r = { gain: dx * c + dy * sn - 0.3 * Math.abs(-dx * sn + dy * c), perdu: H(b.x - W.a.x, b.y - W.a.y) > LOST, d: H(b.x - W.a.x, b.y - W.a.y) }; }
      note += r.gain; nimg++; if (r.d > 35) nloin++; if (r.perdu) { perdu = true; note -= 30; } if (t >= (process.env.DROIT ? 90 : 21) && (process.env.DROIT || t < T1) && !perdu) { vd += r.gain; nd += net ? REP : 1; } }
    tot += note; if (perdu) perdus++; const k = st.dl === 0 ? 'tout droit' : 'virage ' + st.dl + '°'; (par[k] = par[k] || [0, 0])[0] += note; par[k][1]++; }
  console.log(`${net ? 'geste appris' : 'geste écrit'} · ${N} départs : ${(tot / N).toFixed(0)} px gagnés en 2 s en moyenne · ballon perdu ${perdus} fois · vitesse en régime (${process.env.DROIT ? 'images 90 à 120' : 'images 20 à 60'}) ${(vd / nd).toFixed(2)} px par image · ballon à plus de 35 px d'elle ${(100 * nloin / nimg).toFixed(0)} % du temps`);
  console.log('   ' + Object.entries(par).sort().map(([k, v]) => `${k} : ${(v[0] / v[1]).toFixed(0)} px`).join(' · '));
} else if (mode === 'collecte') {
  const out = process.argv[3], N = +process.argv[4] || 20000, net = process.argv[5] ? charge(process.argv[5]) : null, EPS = +process.argv[6] || 0.3, S0 = +process.env.S0 || 0, W = monde(), R = mulberry(991 + S0), REC = NO + NA * (NO + 2), buf = new Float32Array(N * REC); let n = 0, s = S0;
  while (n < N) { s++; const st = depart(s); pose(W, st); let cur = Math.floor(R() * NA), keep = 0;
    for (let t = 0; t < TT && n < N; t += REP) { const th = t < T1 ? st.t1 : st.t2, o = obs(W, th), sv = snap(W); let off = n * REC; buf.set(o, off); off += NO;
      for (let a = 0; a < NA; a++) { const r = image(W, touche(a, th), th); buf.set(obs(W, th), off); buf[off + NO] = r.gain / 3 - (r.perdu ? 10 : 0) - PRES * Math.max(0, r.d - PRES0); buf[off + NO + 1] = r.perdu ? 1 : 0; off += NO + 2; back(W, sv); }
      n++;
      let a; if (net && R() >= EPS) a = argmax(net(o)); else { if (keep-- <= 0) { cur = Math.floor(R() * NA); keep = Math.floor(R() * 6); } a = cur; }
      if (image(W, touche(a, th), th).perdu) break; } }
  fs.writeFileSync(out, Buffer.from(buf.buffer)); console.log(`${n} situations × ${NA} touches écrites dans ${out} (${Math.round(buf.byteLength / 1e6)} Mo)`);
}
