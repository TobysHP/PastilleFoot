// Comment elle joue le mur (cond4, face à un bord) : la frappe, le rebond, ce qu'elle fait pendant que le ballon revient, où elle le reprend.
//   node jeu-mur.js poids.json [passages=100]
const { joue, reseau, lit, F, H } = require('./imite.js');
const N = lit(process.argv[2]), NG = +process.argv[3] || 100, graines = []; for (let g = 26000001; g <= 26000000 + NG; g++) graines.push(g);
const S = {}, moy = (a, f) => a.length ? a.reduce((s, x) => s + f(x), 0) / a.length : NaN, med = (a) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : NaN; };
const rows = joue('cond4', graines, reseau(N), (c, t) => { const k = c.g + ':' + c.i, p = c.p, b = c.b, B = c.d.B; let s = S[k];
  if (!s) s = S[k] = { d0: H(b.x - B.x, b.y - B.y), frappes: [], rebond: null, reprise: null, lock: false, prev: null, vuMur: false };
  if (p.lock && !s.lock && s.prev) { const q = s.prev, L = H(q.bx - q.px, q.by - q.py) || 1, ax = (q.bx - q.px) / L, ay = (q.by - q.py) / L, horiz = F.W - Math.abs(q.bx) < F.H - Math.abs(q.by), inc = Math.acos(Math.min(1, Math.abs(horiz ? ax : ay))) * 180 / Math.PI;
    s.frappes.push({ img: c.img - 1, f: q.t4, inc, versMur: (horiz ? ax * Math.sign(q.bx) : ay * Math.sign(q.by)) > 0, mur: horiz ? F.W - Math.abs(q.bx) : F.H - Math.abs(q.by) }); }
  s.lock = p.lock;
  const auMur = Math.abs(b.y) >= F.H - 10.01 || Math.abs(b.x) >= F.W - 10.01;
  if (s.frappes.length && auMur && !s.rebond) { const dB = H(B.x - p.x, B.y - p.y) || 1; s.rebond = { img: c.img, vb: H(b.vx, b.vy), versB: (p.vx * (B.x - p.x) + p.vy * (B.y - p.y)) / dB, dpb: H(b.x - p.x, b.y - p.y), vbB: (b.vx * (B.x - b.x) + b.vy * (B.y - b.y)) / (H(B.x - b.x, B.y - b.y) || 1) }; }
  if (s.rebond && !s.reprise && c.img > s.rebond.img + 2 && H(b.x - p.x, b.y - p.y) <= 25.7) { const dB = H(B.x - p.x, B.y - p.y) || 1; s.reprise = { img: c.img, fait: (s.d0 - H(b.x - B.x, b.y - B.y)) / s.d0, versB: (p.vx * (B.x - p.x) + p.vy * (B.y - p.y)) / dB, vb: H(b.vx, b.vy) }; }
  if (s.rebond && !s.reprise) { s.nAtt = (s.nAtt || 0) + 1; const dB = H(B.x - p.x, B.y - p.y) || 1; s.sVersB = (s.sVersB || 0) + (p.vx * (B.x - p.x) + p.vy * (B.y - p.y)) / dB; s.sDpb = Math.max(s.sDpb || 0, H(b.x - p.x, b.y - p.y)); }
  s.prev = { t4: t[4], px: p.x, py: p.y, bx: b.x, by: b.y }; });
const murs = rows.filter((r) => r.fam === 'mur' && r.ok), J = murs.filter((r) => S[r.cle].rebond), sans = murs.filter((r) => !S[r.cle].rebond);
console.log(`${murs.length} trajets arrivés face à un bord · ${J.length} joués par le mur (${moy(J, (r) => r.t).toFixed(0)} images) · ${sans.length} sans le mur (${moy(sans, (r) => r.t).toFixed(0)} images)`);
const s = (r) => S[r.cle], f1 = (r) => s(r).frappes[0];
console.log(`première frappe : à l'image ${med(J.map((r) => f1(r).img))} (médiane) · force moyenne ${(100 * moy(J, (r) => f1(r).f)).toFixed(0)} % · axe à ${moy(J, (r) => f1(r).inc).toFixed(0)}° de la perpendiculaire · ballon alors à ${moy(J, (r) => f1(r).mur).toFixed(0)} px du mur`);
console.log(`au rebond : ballon à ${moy(J, (r) => s(r).rebond.vb).toFixed(1)} px/image, dont ${moy(J, (r) => s(r).rebond.vbB).toFixed(1)} vers B · elle court vers B à ${moy(J, (r) => s(r).rebond.versB).toFixed(2)} px/image (2,75 = à fond vers B ; négatif = elle va encore vers le mur) · elle est à ${moy(J, (r) => s(r).rebond.dpb).toFixed(0)} px du ballon`);
const R = J.filter((r) => s(r).reprise);
console.log(`entre le rebond et la reprise (${R.length} trajets) : ${moy(R, (r) => s(r).reprise.img - s(r).rebond.img).toFixed(0)} images · sa vitesse moyenne vers B pendant ce temps ${moy(R, (r) => s(r).sVersB / Math.max(1, s(r).nAtt)).toFixed(2)} px/image · le ballon s'éloigne d'elle jusqu'à ${moy(R, (r) => s(r).sDpb).toFixed(0)} px`);
console.log(`à la reprise : image ${moy(R, (r) => s(r).reprise.img).toFixed(0)} · le ballon a fait ${(100 * moy(R, (r) => s(r).reprise.fait)).toFixed(0)} % du chemin vers B · ballon à ${moy(R, (r) => s(r).reprise.vb).toFixed(1)} px/image · elle court vers B à ${moy(R, (r) => s(r).reprise.versB).toFixed(2)} px/image`);
console.log(`frappes par trajet joué par le mur : ${moy(J, (r) => s(r).frappes.length).toFixed(1)} · deuxième frappe à ${(100 * moy(J.filter((r) => s(r).frappes[1]), (r) => s(r).frappes[1].f)).toFixed(0)} % dans ${J.filter((r) => s(r).frappes[1]).length} trajets, dont ${J.filter((r) => s(r).frappes[1] && s(r).frappes[1].versMur).length} encore vers le mur`);
for (const D of [150, 250, 400]) { const c = R.filter((r) => r.D === D); console.log(`   B à ${D} px : ${c.length} trajets · ${moy(c, (r) => r.t).toFixed(0)} images · force ${(100 * moy(c, (r) => f1(r).f)).toFixed(0)} % · reprise à l'image ${moy(c, (r) => s(r).reprise.img).toFixed(0)}, à ${(100 * moy(c, (r) => s(r).reprise.fait)).toFixed(0)} % du chemin · course sans ballon ${(D / 2.75).toFixed(0)}`); }
