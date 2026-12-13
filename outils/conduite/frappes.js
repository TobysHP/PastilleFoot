// Combien de fois le réseau frappe, et à quelle intensité il court, par exercice (même boucle que es.js)
const path = require('path'), fs = require('fs'); global.window = global; const LAB = require('path').resolve(__dirname, '../..');
for (const f of ['engine', 'profiles', 'coach', 'valeur', 'ai', 'gestes', 'drills', 'drills2', 'drills3', 'decision', 'drills4', 'conduite-reseau']) require(LAB + '/js/' + f + '.js');
PF.engine.setField(2); const P = PF.profiles, DR = PF.drills, C = PF.conduite, N = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const prof = () => { const pr = { name: 'T', poste: '', attr: {} }; for (const a of P.ATTRS) pr.attr[a.k] = 50; P.setOverall(pr, 100); return pr; };
for (const exo of ['cond1', 'cond2', 'cond3', 'cond4']) { const CT = DR.DRILLS[exo].CT; let traj = 0, img = 0, fr = 0, appuis = 0, trajF = 0, fond = 0, opp = 0, sI = 0;
  for (let g = 14000001; g <= 14000100; g++) { Math.random = mulberry(g + 17); const d = DR.create(exo, prof(), g * 7919, {}); let n = 0, garde = 0, tenu = false, aF = false;
    while (!d.done && garde++ < 8 * (CT.TMAX + 5)) { if (d.phase === 'play') { const t = C.touchesAvec(N.theta, N.tailles, d.m, d.m.players[0], d.B, null); d.impose = t; img++;
        const dx = t[3] - t[2], dy = t[1] - t[0], X = Math.min(1, Math.hypot(dx, dy)); sI += X; if (X > 0.95) fond++; if (Math.min(t[0], t[1]) > 0.3 || Math.min(t[2], t[3]) > 0.3) opp++;
        if (t[4] >= 0.1) { fr++; if (!tenu) { appuis++; aF = true; } tenu = true; } else tenu = false; } else { d.impose = CT.ZERO; tenu = false; }
      DR.tick(d); if (d.results.length > n) { n++; traj++; if (aF) trajF++; aF = false; } } }
  console.log(`${exo} · ${traj} trajets · ${appuis} appuis sur la frappe (${trajF} trajets avec au moins un) · frappe tenue ${(100 * fr / img).toFixed(1)} % des images · course à fond ${(100 * fond / img).toFixed(0)} % des images, intensité moyenne ${(100 * sI / img).toFixed(0)} % · deux touches opposées ${(100 * opp / img).toFixed(0)} % des images`); }
