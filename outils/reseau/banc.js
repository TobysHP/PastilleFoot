// Banc de mesure du nouveau joueur, en une commande : le réseau joue seul l'exercice du labo, tel que le labo le joue (aucun geste imposé),
// sur des situations jamais vues à l'entraînement (graines à partir de 1 000 000).
// Usage : [ETAPE=2 | EXO=fin10] [N=40 passages de 8 situations] [S0=1000000] [V=1 | V=tout] node banc.js poids.json
//   → buts, durée, fins, selon la distance de départ, et « annoncé contre réel » (valeur annoncée au départ, et à chaque décision).
const fs = require('fs'), E = require('./env.js'), { PF, F, PO } = E, H = Math.hypot;
PO.load(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')));
const ETAPE = +process.env.ETAPE || 1, N = +process.env.N || 40, S0 = +process.env.S0 || 1000000, V = process.env.V;
let buts = 0, n = 0, T = 0; const fins = {}, dec = [], dep = [], tdec = [], gest = { tir: 0, conduite: 0 }, parDist = {}; const t0 = Date.now();
for (let s = S0 + 1; s <= S0 + N; s++) {
  const ep = E.episode(ETAPE, s), d = ep.d, br = d.brs[ep.aid]; let it = 0, rep = -1, last = null, vs = [], tr = [], tirs = [], d0 = 0;
  while (!d.done && it < 80000) {
    if (d.phase === 'play' && d.rep !== rep) { rep = d.rep; vs = []; tr = []; tirs = []; last = null; d0 = H(F.W - d.m.ball.x, d.m.ball.y); }
    const nr = d.results.length; PF.drills.tick(d); it++;
    if (br.pn && br.pn !== last && d.phase === 'play') { last = br.pn; vs.push(last.v); if (last.a < PO.NS) tirs.push(last.v); gest[last.a < PO.NS ? 'tir' : 'conduite']++;
      if (V) tr.push(`${last.a < PO.NS ? 'tir vers ' + PO.aimY(last.a) : 'conduite ' + Math.round((last.a - PO.NS) * 360 / PO.ND) + '°'} (${last.v.toFixed(2)}) · ballon à ${Math.round(F.W - d.m.ball.x)} px de la ligne, y ${Math.round(d.m.ball.y)}`); }
    if (d.results.length > nr) { const r = d.results[d.results.length - 1], ok = r.goal ? 1 : 0, f = r.goal ? 'But' : r.out; n++; buts += ok; T += r.t || 0; fins[f] = (fins[f] || 0) + 1;
      if (vs.length) { dep.push([vs[0], ok]); for (const v of vs) dec.push([v, ok]); } if (tirs.length) tdec.push([tirs[tirs.length - 1], ok]);
      const k = d0 < 250 ? 'moins de 250 px' : d0 < 500 ? '250 à 500 px' : 'plus de 500 px'; (parDist[k] = parDist[k] || [0, 0])[0] += ok; parDist[k][1]++;
      if (V && (V === 'tout' || !ok)) console.log(`passage ${s}, situation ${rep + 1} → ${f}\n   ` + tr.join('\n   ')); }
  }
}
const cal = (L, nom) => { console.log(nom); const bins = [0, .1, .3, .5, .7, .9, 1.01]; for (let i = 0; i < bins.length - 1; i++) { const a = L.filter((x) => x[0] >= bins[i] && x[0] < bins[i + 1]); if (a.length) console.log(`   annoncé ${Math.round(bins[i] * 100)} à ${Math.round(bins[i + 1] * 100)} % : ${a.length}, réel ${(100 * a.reduce((x, y) => x + y[1], 0) / a.length).toFixed(0)} %`); } };
console.log(`${process.env.EXO || 'étape ' + ETAPE} · ${buts} buts sur ${n} (${(100 * buts / n).toFixed(1)} %) · ${(T / n).toFixed(1)} s par situation · fins ${JSON.stringify(fins)} · gestes ${JSON.stringify(gest)} · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
console.log('   selon la distance de départ : ' + Object.entries(parDist).map(([k, v]) => `${k} ${v[0]}/${v[1]}`).join(' · '));
cal(dep, 'Valeur annoncée au départ contre résultat :'); cal(tdec, 'Chance annoncée pour le tir joué contre résultat :');
