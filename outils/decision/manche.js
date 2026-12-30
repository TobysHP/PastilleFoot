// Les réglages d'une manche, lus dans calcul/manches.json, pour manche.yml.
//   node manche.js plan N          les sorties du travail « plan » : machines (dix-neuf au plus, la vingtième juge la manche d'avant), faire, derniere, chemins (ce que chaque machine prend du dépôt)
//   node manche.js machine N i-k   les variables de la machine k de la famille i. « @famille » : les poids de cette famille à la manche précédente (DEFS, ATTS, ATT, DFS) ; ETAT0 : ce que la note et l'exercice avaient appris, repris à la première manche
//   node manche.js juge            les variables de la moyenne et du juge
const fs = require('fs'), c = JSON.parse(fs.readFileSync('calcul/manches.json', 'utf8')), [, , quoi, N, qui] = process.argv, n = +N, F = Object.fromEntries(c.familles.map((g) => [g.nom, g])), dit = (k, v) => console.log(`export ${k}='${v}'`)
if (quoi === 'plan') {
  const L = [], V = new Set(); c.familles.forEach((f, i) => { for (let k = 0; k < f.machines; k++) L.push(i + '-' + k) }); JSON.stringify(c).replace(/calcul\/(?:resultats|departs)\/[^",]+/g, (x) => { V.add(x); if (x.endsWith('.pt')) V.add(x.slice(0, -3) + '.json'); if (x.endsWith('-attaque.json')) V.add(x.slice(0, -12) + 'etat.pt'); return x })
  if (L.length > 19) throw Error('dix-neuf machines au plus : ' + L.length)
  console.log(`machines=${JSON.stringify(L)}\nfaire=${n <= c.manches ? 'oui' : 'non'}\nderniere=${n === c.manches ? 'oui' : 'non'}\nchemins<<FIN\n/js/\n/outils/\n/calcul/manches.json\n${[...V].map((x) => '/' + x).join('\n')}\nFIN`)
} else if (quoi === 'machine') {
  const [i, k] = qui.split('-').map(Number), f = c.familles[i], v = { ...c.commun, ...f }, avant = n > 1, G = (q, t, d) => { const s = f[q] && f[q][0] === '@' ? f[q].slice(1) : ''; return avant ? 'avant/' + (s || f.nom) + t : s ? F[s][q] || d : f[q] || d }
  for (const [q, t, u] of [['DEFS', '-defense.json', 'DFS'], ['ATTS', '-attaque.json', 'ATT']]) if (v[q]) v[q] = v[q].split(',').map((x) => x[0] !== '@' ? x : avant ? 'avant/' + x.slice(1) + t : F[x.slice(1)][u] || (u === 'DFS' ? c.defense : c.attaque)).join(',')
  for (const q in v) if (!['nom', 'machines', 'ATT', 'DFS', 'ETAT0'].includes(q)) dit(q, v[q])
  dit('MINUTES', c.minutes); dit('SUIVI', c.suivi || 15); dit('FAM', f.nom); dit('GRAINE', 1000 * n + 100 * i + k + (c.graine || 0) * 10000); dit('ATT', G('ATT', '-attaque.json', c.attaque)); dit('DFS', G('DFS', '-defense.json', c.defense)); dit('ETAT', avant ? 'avant/' + f.nom + '-etat.pt' : f.ETAT0 || ''); dit('CHAUFFE', avant ? 1 : 5); if (avant) { dit('BETA', 1); dit('DEPART', 0) }
} else if (quoi === 'juge') { dit('NOM', c.nom); dit('DERNIERE', c.manches); dit('ATT0', c.attaque); dit('DFS0', c.defense); dit('FAMS', c.familles.map((f) => f.nom).join(' ')); if (c.panneau) dit('PANNEAU', c.panneau) }
