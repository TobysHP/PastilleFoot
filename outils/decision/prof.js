/* Professeur de décision par simulation (jalon « but vide », 19 décembre 2026). Aucun apprentissage ici : il sert à savoir si, avec les trois gestes appris,
   choisir en simulant suffit à marquer, et il servira de modèle au réseau de décision.
   Toutes les PAS images, le joueur copie le jeu et essaie chaque option : tirer vers un point du but (les réseaux de geste jouent dans la copie jusqu'au but),
   ou conduire PAS images vers un point à 150 px dans une de 8 directions, puis tirer au mieux de là. Il garde la meilleure ; un tir choisi est mené au bout.
   Note : un but vaut 1 − images ÷ 600 ; sans but en vue, la note suit la distance du ballon au but.
   Usage : node outils/decision/prof.js N [G0]   (N situations à partir de la graine G0, seul face au but vide, départs de net1) */
const path = require('path'); global.window = global; const LAB = path.resolve(__dirname, '../..');
for (const f of ['engine', 'profiles', 'coach', 'valeur', 'ai', 'gestes', 'drills', 'drills2', 'drills3', 'decision', 'drills4', 'conduite-reseau', 'conduite-poids', 'passe-reseau', 'passe-poids', 'tir-reseau', 'tir-poids', 'gardien']) require(LAB + '/js/' + f + '.js');
const DR = PF.drills, P = PF.profiles, EN = PF.engine, F = PF.F || PF.field || EN.format(), H = Math.hypot, Z = [0, 0, 0, 0, 0];
const N = +process.argv[2] || 16, G0 = +process.argv[3] || 9000000, PAS = +(process.env.PAS || 20), TMAX = 900;
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const pr = { name: 'T', poste: '', attr: {} }; for (const a of P.ATTRS) pr.attr[a.k] = 50; P.setOverall(pr, 100);
const QS = []; for (let y = -72; y <= 72; y += 8) QS.push({ x: F.W, y });          // 19 points visés, tous les 8 px
const QR = QS.filter((_, i) => i % 3 === 0);                                       // 7 points pour le coup d'après
const DIRS = Array.from({ length: 8 }, (_, k) => k * Math.PI / 4);
const GK = +(process.env.GK || 0); let GI = -1;   // GK=1 : un gardien écrit (js/gardien.js) garde le but ; GI : sa place dans m.players
const gk = (m) => (GK ? m.players[GI] : null);
const pas = (m, T) => { const inp = []; for (const q of m.players) inp[q.id] = { t: Z }; inp[m.players[0].id] = { t: T }; if (GK) inp[m.players[GI].id] = { t: PF.gardien.touches(m, m.players[GI], 1) }; EN.step(m, inp); };
const arrete = (m) => GK && m.lastTouch === m.players[GI];
const but = (m) => m.phase === 'goal' && m.ball.x > 0;
// joue un tir vers Q dans m jusqu'au but ou à l'arrêt ; renvoie le nombre d'images, ou −1
function tire(m, Q, max) { const p = m.players[0], b = m.ball; let frappe = 0; for (let t = 1; t <= max; t++) { pas(m, PF.tir.touches(m, p, Q, gk(m))); if (but(m)) return t; if (m.phase !== 'play' || arrete(m)) return -1; if (p.lock) frappe = t; if (frappe && t - frappe > 12 && H(b.vx, b.vy) < 0.25) return -1; } return -1; }
const cibleB = (m, a) => { const b = m.ball; return { x: Math.max(-F.W + 30, Math.min(F.W - 30, b.x + Math.cos(a) * 150)), y: Math.max(-F.H + 30, Math.min(F.H - 30, b.y + Math.sin(a) * 150)) }; };
const loin = (m) => -0.5 - H(F.W - m.ball.x, m.ball.y) / 2000;
function decide(m) { let best = { v: -9 };
  for (const Q of QS) { const c = structuredClone(m), t = tire(c, Q, 320); if (t > 0) { const v = 1 - t / 600; if (v > best.v) best = { v, tir: Q }; } }
  for (const a of DIRS) { const c = structuredClone(m), B = cibleB(c, a), p = c.players[0]; let mort = false; for (let i = 0; i < PAS && !mort; i++) { pas(c, PF.conduite.touches(c, p, B, gk(c))); if (c.phase !== 'play' || arrete(c)) mort = true; }
    let v = but(c) ? 1 - PAS / 600 : mort ? -9 : loin(c); if (!mort) for (const Q of QR) { const c2 = structuredClone(c), t = tire(c2, Q, 320); if (t > 0) v = Math.max(v, 1 - (t + PAS) / 600); }
    if (v > best.v) best = { v, B, a }; }
  return best; }
let buts = 0, img = 0, tirs = 0, dec = 0, arr = 0; const t0 = Date.now(), ech = [];
for (let g = G0 + 1; g <= G0 + N; g++) { const rng = mulberry(g * 31 + 5); Math.random = mulberry(g + 17);
  const d = DR.create('tir1', pr, g * 7919, {}), m = d.m, p = m.players[0], b = m.ball;
  const dist = GK ? (rng() < 0.6 ? 80 + rng() * 240 : 320 + rng() * 430) : 120 + rng() * 630, an = (rng() - 0.5) * 2.6, bx = Math.max(-F.W + 80, F.W - Math.cos(an) * dist), by = Math.max(-F.H + 40, Math.min(F.H - 40, Math.sin(an) * dist)), th = rng() < 0.5 ? Math.atan2(-by, F.W - bx) + (rng() - 0.5) : rng() * 6.2832, v0 = rng() < 0.5 ? 0 : rng() * 1.8;
  p.x = bx - Math.cos(th) * 25; p.y = by - Math.sin(th) * 25; p.vx = Math.cos(th) * v0; p.vy = Math.sin(th) * v0; p.lock = false; p.kicking = false; b.x = bx; b.y = by; b.vx = 0; b.vy = 0; m.phase = 'play'; m.goalT = 0; m.lastTouch = null;
  if (GK) { GI = m.players.indexOf(d.adv); const q = d.adv; q.x = F.W - 12; q.y = 0; q.vx = 0; q.vy = 0; }
  let t = 0, ok = false, tir = null, B = null, nd = 0;
  while (t < TMAX) { if (!tir && (t % PAS === 0 || !B)) { const c = decide(m); nd++; if (c.tir) tir = c.tir; else B = c.B || { x: m.ball.x, y: m.ball.y }; }
    pas(m, tir ? PF.tir.touches(m, p, tir, gk(m)) : PF.conduite.touches(m, p, B, gk(m))); t++; if (but(m)) { ok = true; break; } if (m.phase !== 'play') break; if (arrete(m)) { arr++; break; }
    if (tir && H(b.vx, b.vy) < 0.2 && t > 40 && H(b.x - p.x, b.y - p.y) > 40) tir = null; }
  dec += nd; if (ok) { buts++; img += t; } else ech.push(`graine ${g} : départ à ${dist.toFixed(0)} px, angle ${(an * 57.3).toFixed(0)}°, fin à l'image ${t}`); }
console.log(`${buts} buts sur ${N} · ${buts ? (img / buts).toFixed(0) : '-'} images par but · ${(dec / N).toFixed(1)} décisions par situation · ${((Date.now() - t0) / 1000 / N).toFixed(1)} s par situation${GK ? ' · ' + arr + ' tirs arrêtés par le gardien' : ''}`); for (const e of ech.slice(0, 12)) console.log('  manqué, ' + e);
