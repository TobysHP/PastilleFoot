// L'exercice « conduire le ballon de A à B » : on impose un point B à la joueuse, seule sur le terrain standard, et on chronomètre.
// Il sert à mesurer le geste écrit de conduite (le chiffre à battre) puis, plus tard, à entraîner et juger un geste appris. Le réseau de décision n'y joue pas.
//   node conduite-ab.js [mode] [N=4000] [sortie.json]
//     mode « trace » : le point B est donné une fois, avec le tracé ballon → B fixé à ce moment-là (une destination tenue)
//     mode « point » : le point B est donné une fois, le geste refait son tracé depuis le ballon à chaque image
//     mode « dir10 » : comme aujourd'hui dans le labo : toutes les 10 images, un nouveau point à 150 px du ballon dans la direction de B
// Les situations (graine S0 + n°, S0 = 7 000 000 par défaut ; l'entraînement d'un geste appris prendra des graines sous 1 000 000) :
//   lancée (6 sur 10) : elle conduit d'abord tout droit pendant 40 à 100 images, puis B apparaît ; l'angle est compté par rapport au sens où roule le ballon
//   arrêt  (2 sur 10) : à l'arrêt, ballon devant elle ; l'angle est compté par rapport à l'axe joueuse → ballon
//   libre  (1 sur 10) : ballon n'importe où autour d'elle (au contact ou jusqu'à 11 px), elle et le ballon lancés ou non
//   mur    (1 sur 10) : comme « lancée », avec B à moins de 45 px d'un bord
//   B est à 60, 150, 250 ou 400 px du ballon, à 0, 30, 60, 90, 120, 150 ou 180° (à gauche ou à droite).
// La note : le nombre d'images entre l'apparition de B et l'arrivée. Arrivée = ballon à moins de ARR px de B et à moins de PRES px d'elle (ballon jouable).
// Les limites : ballon à plus de LOST px d'elle = perdu ; pas arrivée après TMAX images = hors temps. Le reste est affiché, pas noté.
const path = require('path'), fs = require('fs'); global.window = global;
const LAB = process.env.LAB || path.resolve(__dirname, '../..');
for (const f of ['engine', 'profiles', 'coach', 'valeur', 'ai', 'gestes', 'possession']) require(LAB + '/js/' + f + '.js');
PF.engine.setField(2);                                         // le terrain standard, 1 520 × 680 px
const P = PF.profiles, H = Math.hypot, F = PF.F, ARR = +process.env.ARR || 25, PRES = +process.env.PRES || 45, LOST = +process.env.LOST || 60, TMAX = +process.env.TMAX || 600, S0 = +process.env.S0 || 7000000;
const DIST = [60, 150, 250, 400], ANG = [0, 30, 60, 90, 120, 150, 180];
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const mk = (n) => { const p = { name: n, poste: '', attr: {} }; for (const a of P.ATTRS) p.attr[a.k] = 50; P.setOverall(p, 100); return p; };
const COIN = () => ({ x: F.W - 20, y: F.H - 40 });             // le coin où sont rangées les deux adversaires : aucun trajet ne passe à moins de 330 px
function monde() { Math.random = mulberry(7); const m = PF.engine.createMatch([[mk('A'), mk('A2')], [mk('G'), mk('D')]], { minutes: 3 }); const [a, a2, k, d] = m.players; k.slot = 0; a.slot = 3; a2.slot = 2; d.slot = 1; m.phase = 'play'; m.kickoff = false;
  a2.x = -F.W + 40; a2.y = F.H - 40; k.x = F.W - 20; k.y = F.H - 40; d.x = F.W - 20; d.y = F.H - 90; for (const q of [a2, k, d]) q.vx = q.vy = 0;
  PF.ai.think(m); const br = m.ai.brains[a.id]; for (const q of m.players) if (q !== a) m.ai.brains[q.id].force = { type: 'support', spot: { x: q.x, y: q.y }, label: '' };
  return { m, a, br, autres: [a2, k, d].map((q) => [q, q.x, q.y]) }; }
const dedans = (p, mg) => Math.abs(p.x) <= F.W - mg && Math.abs(p.y) <= F.H - mg && H(p.x - COIN().x, p.y - COIN().y) > 330;
const bord = (p) => Math.min(F.W - Math.abs(p.x), F.H - Math.abs(p.y));   // distance au bord le plus proche
function pose(W, px, py, pvx, pvy, bx, by, bvx, bvy) { const { m, a, br } = W, b = m.ball; a.x = px; a.y = py; a.vx = pvx; a.vy = pvy; a.lock = false; a.kicking = false; b.x = bx; b.y = by; b.vx = bvx; b.vy = bvy; m.lastTouch = null;
  for (const [q, x, y] of W.autres) { q.x = x; q.y = y; q.vx = q.vy = 0; } br.mpcPlan = null; br.anc = null; br.unstick = 0; m.phase = 'play'; }
const pas = (W) => PF.engine.step(W.m, PF.ai.think(W.m));
// la situation n° s : pose la joueuse et le ballon, joue l'élan s'il y en a un, renvoie le point B (ou null si la situation tirée ne tient pas dans le terrain)
function situation(W, s) { const R = mulberry(s * 7919 + 11), f = s % 10, fam = f < 6 ? 'lancée' : f < 8 ? 'arrêt' : f < 9 ? 'libre' : 'mur', b = W.m.ball, a = W.a;
  const D = DIST[Math.floor(R() * 4)], ang = ANG[Math.floor(R() * 7)], sg = R() < 0.5 ? 1 : -1, th = sg * ang * Math.PI / 180;
  for (let essai = 0; essai < 300; essai++) {
    let B; if (fam === 'mur') { const e = 14 + R() * 30, c = R(); B = c < 0.5 ? { x: (R() * 2 - 1) * (F.W - 60), y: (c < 0.25 ? -1 : 1) * (F.H - e) } : { x: (c < 0.75 ? -1 : 1) * (F.W - e), y: (R() < 0.5 ? -1 : 1) * (130 + R() * (F.H - 190)) }; }
    else B = { x: (R() * 2 - 1) * (F.W - 60), y: (R() * 2 - 1) * (F.H - 60) };
    const h = R() * 6.2832, wf = 40 + Math.floor(R() * 60), ux = Math.cos(h + th), uy = Math.sin(h + th), S = { x: B.x - D * ux, y: B.y - D * uy };
    if (!dedans(B, 12) || !dedans(S, 60)) continue;
    if (fam === 'arrêt') { pose(W, S.x - Math.cos(h) * 26, S.y - Math.sin(h) * 26, 0, 0, S.x, S.y, 0, 0); return { fam, D, ang, B }; }
    if (fam === 'libre') { const sp = R() < 0.25 ? 0 : R() * 2.75, ba = R() * 6.2832, bd = 25.5 + R() * 10.5, va = sp > 0.3 ? h : ba, px = S.x - Math.cos(ba) * bd, py = S.y - Math.sin(ba) * bd;   // l'angle se compte depuis sa course, ou depuis l'axe joueuse → ballon si elle est à l'arrêt
      const B2 = { x: S.x + D * Math.cos(va + th), y: S.y + D * Math.sin(va + th) }; if (!dedans(B2, 60) || !dedans({ x: px, y: py }, 60)) continue;
      pose(W, px, py, Math.cos(h) * sp, Math.sin(h) * sp, S.x, S.y, Math.cos(h) * sp + (R() - 0.5), Math.sin(h) * sp + (R() - 0.5)); return { fam, D, ang, B: B2 }; }
    // lancée, mur : un élan tout droit de wf images dans le sens h, puis B à l'angle voulu du sens où roule le ballon
    const L = 2.1 * wf, W0 = { x: S.x - Math.cos(h) * L, y: S.y - Math.sin(h) * L }, far = { x: W0.x + Math.cos(h) * (L + 260), y: W0.y + Math.sin(h) * (L + 260) };
    if (!dedans(W0, 60) || !dedans({ x: W0.x - Math.cos(h) * 26, y: W0.y - Math.sin(h) * 26 }, 45) || Math.abs(far.x) > F.W - 20 || Math.abs(far.y) > F.H - 20) continue;
    pose(W, W0.x - Math.cos(h) * 26, W0.y - Math.sin(h) * 26, 0, 0, W0.x, W0.y, 0, 0); W.br.force = { type: 'carry', T: far, path: [{ x: W0.x, y: W0.y }, far], label: '' };
    let ko = false; for (let t = 0; t < wf && !ko; t++) { pas(W); ko = H(b.x - a.x, b.y - a.y) > LOST; } if (ko) continue;
    const v = H(b.vx, b.vy), dir = v > 0.3 ? Math.atan2(b.vy, b.vx) : Math.atan2(b.y - a.y, b.x - a.x), B2 = { x: b.x + D * Math.cos(dir + th), y: b.y + D * Math.sin(dir + th) };
    if (!dedans(B2, 12) || (fam === 'mur' ? bord(B2) > 45 : bord(B2) < 60)) continue;
    return { fam, D, ang, B: B2 };
  }
  return null; }
// un trajet : la consigne « va en B » donnée selon le mode, jusqu'à l'arrivée, la perte ou la fin du temps
function trajet(W, st, mode) { const { m, a, br } = W, b = m.ball, B = st.B; let loin = 0, dmax = 0, chemin = 0;
  if (mode === 'trace') br.force = { type: 'carry', T: B, path: [{ x: b.x, y: b.y }, B], label: '' }; else if (mode === 'point') br.force = { type: 'carry', T: B, label: '' };
  br.mpcPlan = null;
  for (let t = 1; t <= TMAX; t++) {
    if (mode === 'dir10' && (t - 1) % 10 === 0) { const d = H(B.x - b.x, B.y - b.y) || 1, T = { x: b.x + (B.x - b.x) / d * 150, y: b.y + (B.y - b.y) / d * 150 }; br.force = { type: 'carry', T, path: [{ x: b.x, y: b.y }, T], label: '' }; }
    const x0 = b.x, y0 = b.y; pas(W); chemin += H(b.x - x0, b.y - y0); const d = H(b.x - a.x, b.y - a.y); if (d > dmax) dmax = d; if (d > PRES) loin++;
    if (d > LOST) return { fin: 'perdu', t, loin: loin / t, dmax };
    if (m.phase !== 'play') return { fin: 'autre', t, loin: loin / t, dmax };
    if (H(b.x - B.x, b.y - B.y) <= ARR && d <= PRES) return { fin: 'ok', t, loin: loin / t, dmax, dArr: d, vArr: H(b.vx, b.vy), chemin };
  }
  return { fin: 'temps', t: TMAX, loin: loin / TMAX, dmax }; }
const med = (v, q = 0.5) => { if (!v.length) return NaN; const s = v.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

if (require.main === module) {
  const mode = process.argv[2] || 'trace', N = +process.argv[3] || 4000, out = process.argv[4], W = monde(), rows = []; let sautees = 0;
  for (let n = 1; n <= N; n++) { const s = S0 + n; Math.random = mulberry(s); const st = situation(W, s); if (!st) { sautees++; continue; } const r = trajet(W, st, mode); rows.push({ s, fam: st.fam, D: st.D, ang: st.ang, ...r }); }
  const ok = rows.filter((r) => r.fin === 'ok'), pc = (x, n) => n ? (100 * x / n).toFixed(1) + ' %' : '–', cnt = (f) => rows.filter((r) => r.fin === f).length;
  console.log(`geste écrit, mode « ${mode} » · ${rows.length} trajets (${sautees} situations sautées) · arrivées ${pc(ok.length, rows.length)} · ballons perdus ${pc(cnt('perdu'), rows.length)} · hors temps ${pc(cnt('temps'), rows.length)} · autre ${cnt('autre')}`);
  console.log(`   ballon à plus de ${PRES} px d'elle : ${(100 * rows.reduce((x, r) => x + r.loin, 0) / rows.length).toFixed(1)} % du temps · à l'arrivée : ballon à ${med(ok.map((r) => r.dArr)).toFixed(0)} px d'elle (médiane), vitesse du ballon ${med(ok.map((r) => r.vArr)).toFixed(2)} px par image`);
  const tab = {}, fams = ['lancée', 'arrêt', 'libre', 'mur'];
  for (const fam of fams) { const R = rows.filter((r) => r.fam === fam); if (!R.length) continue; tab[fam] = {};
    console.log(`\n${fam} · ${R.length} trajets · arrivées ${pc(R.filter((r) => r.fin === 'ok').length, R.length)} · perdus ${pc(R.filter((r) => r.fin === 'perdu').length, R.length)} · hors temps ${pc(R.filter((r) => r.fin === 'temps').length, R.length)}`);
    console.log('   images (médiane | 9 trajets sur 10 en moins de | ratés/essais)   ' + ANG.map((x) => (x + '°').padStart(16)).join(''));
    for (const D of DIST) { let line = `   B à ${String(D).padStart(3)} px                                                   `.slice(0, 68); tab[fam][D] = {};
      for (const ang of ANG) { const c = R.filter((r) => r.D === D && r.ang === ang), o = c.filter((r) => r.fin === 'ok').map((r) => r.t); tab[fam][D][ang] = { n: c.length, ok: o.length, med: med(o), p90: med(o, 0.9), perdus: c.filter((r) => r.fin === 'perdu').length };
        line += (c.length ? `${isNaN(med(o)) ? '–' : med(o)} | ${isNaN(med(o)) ? '–' : med(o, 0.9)} | ${c.length - o.length}/${c.length}` : '–').padStart(16); }
      console.log(line); } }
  if (out) fs.writeFileSync(out, JSON.stringify({ mode, N: rows.length, ARR, PRES, LOST, TMAX, S0, tab, rows: rows.map((r) => [r.s, r.fam, r.D, r.ang, r.fin, r.t, +(r.loin || 0).toFixed(3), +(r.dmax || 0).toFixed(1)]) }));
}
module.exports = { monde, situation, trajet, DIST, ANG, mulberry };
