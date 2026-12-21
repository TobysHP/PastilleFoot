/* Onglet « Exercices » : choix de l'exercice, joueur testé, essai visible, série automatique 0 → 100. */
{
  const { drills: D, profiles: P, render: R } = PF, F = PF.F;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SHOWN = ['reaction', 'technique', 'vitesse', 'anticipation', 'vision'];   // attributs qui comptent en conduite seul
  const X = {
    cat: 'gestesNJ', sub: 'conduite', key: 'cond1', qui: 'reseau', defLevel: 100, seed: 1 + Math.floor(Math.random() * 99999), speed: 1, run: null, hist: [],
    prof: P.makePlayer('Testeur', 3, 100, 0)
  };
  P.setOverall(X.prof, 100);                     // par défaut : joueur parfait (la référence)

  /* ---------- Onglets Match / Exercices ---------- */
  document.querySelectorAll('.tabs [data-tab]').forEach((b) => b.addEventListener('click', () => {
    document.body.dataset.tab = b.dataset.tab;
    document.querySelectorAll('.tabs [data-tab]').forEach((x) => x.classList.toggle('on', x === b));
    if (PF.terrain) { if (b.dataset.tab === 'ex') PF.terrain.std(); else PF.terrain.match(); }   // les exercices se jouent sur le terrain standard
    if (b.dataset.tab === 'ex') { resize(); if (!X.run) newRun(); }
  }));

  /* ---------- Panneau de choix ---------- */
  // Petite icône du type d'exercice (conduite, contrôle, passe, tir, situation de jeu)
  const ICONS = {
    conduite: '<path d="M3 17c3-1 3-5 6-5s3 4 6 3 3-5 5-7"/><circle cx="20" cy="7" r="2" fill="currentColor" stroke="none"/>',
    controle: '<circle cx="12" cy="9" r="3.2" fill="currentColor" stroke="none"/><path d="M5 14c1.5 4 12.5 4 14 0"/><path d="M12 2v2"/>',
    passe: '<circle cx="4.5" cy="12" r="2.6"/><circle cx="19.5" cy="12" r="2.6"/><path d="M9.5 12h5"/><path d="M12.5 9.5 15 12l-2.5 2.5"/>',
    tir: '<path d="M3 19V6h18v13"/><path d="M3 10h18M9 6v13M15 6v13" opacity=".45"/><circle cx="12" cy="14.5" r="2.4" fill="currentColor" stroke="none"/>',
    jeu: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 5v14"/><circle cx="12" cy="12" r="2.6"/>'
  };
  const icon = (t) => (ICONS[t] ? `<svg class="exico" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="${D.TYPES[t]}"><title>${D.TYPES[t]}</title>${ICONS[t]}</svg>` : '');
  function renderPicker() {
    $('exCat').innerHTML = Object.entries(D.CATEGORIES).map(([k, c]) => `<button role="tab" class="${k === X.cat ? 'on' : ''}" data-cat="${k}">${c.label}</button>`).join('');
    // une catégorie peut avoir des onglets (« Gestes » : un onglet par geste) ; la liste montre alors les exercices de l'onglet choisi
    const C = D.CATEGORIES[X.cat], S = C.sous; if (S && !S[X.sub]) X.sub = Object.keys(S)[0];
    $('exSub').hidden = !S; $('exSub').innerHTML = S ? Object.entries(S).map(([k, c]) => `<button role="tab" class="${k === X.sub ? 'on' : ''}" data-sub="${k}">${c.label}</button>`).join('') : '';
    $('exList').innerHTML = (S ? S[X.sub] : C).drills.map((k) => `<button class="${k === X.key || D.DRILLS[k].situation === X.key ? 'on' : ''}" data-ex="${k}">${icon(D.DRILLS[k].geste)}<span>${D.DRILLS[k].label}</span></button>`).join('');
    // version « situation de jeu » du geste choisi (case à cocher), quand elle existe
    const base = D.CATEGORIES[X.cat].drills.find((k) => k === X.key || D.DRILLS[k].situation === X.key), sit = base && D.DRILLS[base].situation;
    $('exSitRow').hidden = !sit; $('exSit').checked = !!sit && X.key === sit; $('exSit').dataset.base = base || ''; $('exSit').dataset.sit = sit || '';
    $('exDesc').textContent = D.DRILLS[X.key].desc;
  }
  $('exCat').addEventListener('click', (e) => { const b = e.target.closest('[data-cat]'); if (!b) return; X.cat = b.dataset.cat; const C = D.CATEGORIES[X.cat]; if (C.sous) X.sub = Object.keys(C.sous)[0]; X.key = (C.sous ? C.sous[X.sub] : C).drills[0]; renderPicker(); newRun(); $('serie').innerHTML = ''; });
  $('exSub').addEventListener('click', (e) => { const b = e.target.closest('[data-sub]'); if (!b) return; X.sub = b.dataset.sub; X.key = D.CATEGORIES[X.cat].sous[X.sub].drills[0]; renderPicker(); newRun(); $('serie').innerHTML = ''; });
  $('exList').addEventListener('click', (e) => { const b = e.target.closest('[data-ex]'); if (!b) return; X.key = b.dataset.ex; renderPicker(); X.seed = 1 + Math.floor(Math.random() * 99999); newRun(); $('serie').innerHTML = ''; });
  $('exQui').addEventListener('click', (e) => { const b = e.target.closest('[data-qui]'); if (!b) return; X.qui = b.dataset.qui; newRun(); });
  $('exNew').addEventListener('click', () => { X.seed = 1 + Math.floor(Math.random() * 99999); newRun(); });
  $('exAgain').addEventListener('click', () => newRun());
  $('exSit').addEventListener('change', (e) => { const t = e.target; X.key = t.checked ? t.dataset.sit : t.dataset.base; renderPicker(); X.seed = 1 + Math.floor(Math.random() * 99999); newRun(); $('serie').innerHTML = ''; });
  $('exValue').addEventListener('change', (e) => (X.valueMap = e.target.value));
  X.aides = true; $('exAides').addEventListener('change', (e) => (X.aides = e.target.checked));
  PF.config.mpc = true;                           // conduite par anticipation (seule façon de conduire proposée)
  $('exSpeed').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; X.speed = +b.dataset.s;
    for (const x of $('exSpeed').children) x.classList.toggle('on', x === b);
  });

  /* ---------- Joueur testé : niveau global + attributs utiles, en direct ---------- */
  function renderPlayer() {
    const row = (k, label, val) => `<div class="arow"><span>${label}</span><input type="range" min="0" max="100" value="${val}" data-px="${k}" aria-label="${label}"><output id="px_${k}">${val}</output></div>`;
    $('exPlayer').innerHTML = row('_ov', '<b>Niveau global</b>', P.overall(X.prof)) +
      SHOWN.map((k) => row(k, P.ATTRS.find((a) => a.k === k).label, X.prof.attr[k])).join('');
  }
  $('exPlayer').addEventListener('input', (e) => {
    const k = e.target.dataset.px; if (!k) return;
    if (k === '_ov') P.setOverall(X.prof, +e.target.value); else X.prof.attr[k] = +e.target.value;
    if (X.run) for (const q of X.run.m.players) if (q.team === 0) {   // partenaires d'exercice : même niveau que le joueur testé
      if (q !== X.run.p) Object.assign(q.prof.attr, X.prof.attr);
      PF.engine.applyPhysicalAttrs(q);
    }
    for (const kk of SHOWN) { $('px_' + kk).textContent = X.prof.attr[kk]; const r = document.querySelector(`[data-px="${kk}"]`); if (r !== e.target) r.value = X.prof.attr[kk]; }
    const ov = P.overall(X.prof); $('px__ov').textContent = ov; if (k !== '_ov') document.querySelector('[data-px="_ov"]').value = ov;
  });

  /* ---------- Revenir en arrière ---------- */
  // Toutes les 30 images on garde une copie complète de l'exercice (et l'état du hasard). Pour revenir à un instant, on
  // repart de la copie précédente et on rejoue jusqu'à l'image voulue : le hasard étant le même, la suite est la même.
  const RNG = { s: (Date.now() ^ 0x9e3779b9) | 0 };
  Math.random = () => { RNG.s |= 0; RNG.s = RNG.s + 0x6D2B79F5 | 0; let t = Math.imul(RNG.s ^ RNG.s >>> 15, 1 | RNG.s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  function deepClone(o, seen = new WeakMap()) {
    if (o === null || typeof o !== 'object') return o;                          // nombres, textes, fonctions : tels quels
    if (seen.has(o)) return seen.get(o);
    if (ArrayBuffer.isView(o)) { const c = o.slice(); seen.set(o, c); return c; }
    if (o instanceof Set) { const c = new Set(); seen.set(o, c); for (const x of o) c.add(deepClone(x, seen)); return c; }
    if (o instanceof Map) { const c = new Map(); seen.set(o, c); for (const [k, x] of o) c.set(k, deepClone(x, seen)); return c; }
    const c = Array.isArray(o) ? [] : {}; seen.set(o, c);
    for (const k of Object.keys(o)) c[k] = k === 'prof' ? o[k] : deepClone(o[k], seen);   // les fiches de joueur restent partagées (les curseurs d'attributs agissent toujours)
    return c;
  }
  const TL = { n: 0, max: 0, cps: [], drag: false };
  const live = () => !!X.run && (!X.run.done || (X.run2 && !X.run2.done));
  function step() {                                                              // une image, sur les deux terrains s'il y en a deux
    if (D.DRILLS[X.key].clavier && !X.run.done && !X.run.reseau && !X.run.exemple) {              // exercice joué au clavier
      const direct = TL.n >= TL.max, T = direct ? touchesClavier() : (X.journal[TL.n] || [0, 0, 0, 0, 0]);   // en direct : le clavier ; en revenant en arrière : ce qui a été joué
      if (direct && X.run.phase === 'play' && X.run.phaseT === 0 && !T.some((v) => v > 0)) return false;     // chaque trajet attend la première touche
      X.journal[TL.n] = T; X.run.clavier = T;
    }
    if (TL.n % 30 === 0 && !TL.cps.some((c) => c.n === TL.n)) {
      TL.cps.push({ n: TL.n, a: deepClone(X.run), b: X.run2 ? deepClone(X.run2) : null, rng: RNG.s });
      if (TL.cps.length > 260) TL.cps = TL.cps.filter((c, i) => i === 0 || i > 130 || i % 2 === 0);   // on éclaircit les plus anciennes
    }
    // deux terrains sur le même exercice à trajets (écrit / appris) : celui qui a fini son trajet attend l'autre, pour que les deux partent ensemble
    const sy = X.run2 && D.DRILLS[X.key].qui, a1 = sy && !X.run2.done && X.run.rep > X.run2.rep, a2 = sy && !X.run.done && X.run2.rep > X.run.rep;
    if (!X.run.done && !a1) D.tick(X.run); if (X.run2 && !X.run2.done && !a2) D.tick(X.run2);
    TL.n++; if (TL.n > TL.max) TL.max = TL.n;
  }
  function seek(n) {
    if (!X.run || !TL.cps.length) return;
    n = Math.max(0, Math.min(TL.max, Math.round(n)));
    let cp = TL.cps[0]; for (const c of TL.cps) if (c.n <= n && c.n >= cp.n) cp = c;
    X.run = deepClone(cp.a); X.run2 = cp.b ? deepClone(cp.b) : null; RNG.s = cp.rng; TL.n = cp.n;
    while (TL.n < n && live()) step();
    X.speed = 0; for (const x of $('exSpeed').children) x.classList.toggle('on', x.dataset.s === '0');   // on s'arrête sur l'image
  }
  $('tlBar').addEventListener('input', (e) => { TL.drag = true; seek(+e.target.value); });
  $('tlBar').addEventListener('change', () => { TL.drag = false; });
  $('tlPrev').addEventListener('click', () => seek(TL.n - 1));
  $('tlNext').addEventListener('click', () => { if (TL.n >= TL.max && live()) { step(); X.speed = 0; for (const x of $('exSpeed').children) x.classList.toggle('on', x.dataset.s === '0'); } else seek(TL.n + 1); });
  $('tlBack').addEventListener('click', () => seek(TL.n - 60));
  $('tlFwd').addEventListener('click', () => seek(Math.min(TL.max, TL.n + 60)));
  addEventListener('keydown', (e) => {   // flèches gauche / droite : une image ; avec Maj : une seconde
    if (document.body.dataset.tab !== 'ex' || /INPUT|SELECT|TEXTAREA/.test((e.target.tagName || '')) || D.DRILLS[X.key].clavier) return;   // exercice joué au clavier : les flèches sont ses touches
    if (e.key === 'ArrowLeft') { seek(TL.n - (e.shiftKey ? 60 : 1)); e.preventDefault(); } else if (e.key === 'ArrowRight') { e.shiftKey ? $('tlFwd').click() : $('tlNext').click(); e.preventDefault(); }
  });

  /* ---------- Le clavier joue (exercices qui le proposent) ----------
     Les cinq touches du jeu : flèches ou ZQSD pour courir, Espace pour frapper. Un clavier ne dose pas : avec Maj, les touches comptent pour 50 %. */
  const KB = { h: 0, b: 0, g: 0, d: 0, f: 0, maj: 0 }, KEY = { ArrowUp: 'h', ArrowDown: 'b', ArrowLeft: 'g', ArrowRight: 'd', z: 'h', w: 'h', s: 'b', q: 'g', a: 'g', d: 'd', ' ': 'f' };
  const kb = (e, v) => {
    if (e.key === 'Shift') { KB.maj = v; return; }
    if (document.body.dataset.tab !== 'ex' || !D.DRILLS[X.key].clavier || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName || '')) return;
    const k = KEY[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (!k) return; KB[k] = v; e.preventDefault();
  };
  addEventListener('keydown', (e) => kb(e, 1)); addEventListener('keyup', (e) => kb(e, 0)); addEventListener('blur', () => { for (const k in KB) KB[k] = 0; });
  const touchesClavier = () => { const i = KB.maj ? 0.5 : 1; return [KB.h * i, KB.b * i, KB.g * i, KB.d * i, KB.f * i]; };

  /* ---------- Essai visible ---------- */
  // Choix du jeu de réglages de l'IA (comparer visuellement un résultat d'optimisation, même refusé)
  X.set = 'actuel';
  function renderSets() {
    $('exSet').innerHTML = PF.paramSets.map((s) => `<button role="tab" class="${s.key === X.set ? 'on' : ''}" data-set="${s.key}">${s.label}</button>`).join('');
    $('exSetNote').textContent = (PF.paramSets.find((s) => s.key === X.set) || {}).note || '';
    $('exSetCard').hidden = PF.paramSets.length < 2;   // carte visible seulement s'il y a des réglages à comparer
    $('exCmp').innerHTML = '<option value="">rien (un seul terrain)</option>' + PF.paramSets.filter((s) => s.key !== X.set).map((s) => `<option value="${s.key}" ${s.key === X.cmp ? 'selected' : ''}>${s.label}</option>`).join('');
    if (X.cmp === X.set) X.cmp = '';
    const on = !!X.cmp, lab = (k) => (PF.paramSets.find((s) => s.key === k) || {}).label || '';
    $('exPitch2').hidden = !on; $('exTag1').hidden = !on; $('exTag1').textContent = lab(X.set); $('exTag2').textContent = lab(X.cmp);
    document.body.classList.toggle('excmp', on); setTimeout(() => resize(), 0);
  }
  X.cmp = '';
  $('exCmp').addEventListener('change', (e) => { X.cmp = e.target.value; renderSets(); newRun(); });
  $('exSet').addEventListener('click', (e) => { const b = e.target.closest('[data-set]'); if (!b) return; X.set = b.dataset.set; PF.applyParamSet(X.set); renderSets(); newRun(); $('serie').innerHTML = ''; });
  renderSets();
  function newRun() {
    { const TD = PF.tasData && PF.tasData[X.key]; if (X.qui === 'tas' && !TD) X.qui = 'reseau'; if (X.qui === 'tas') X.seed = TD.seed; }   // le TAS n'existe que sur un parcours précis
    X.run = D.create(X.key, X.prof, X.seed, { defLevel: X.defLevel }); X.journal = [];
    // comparaison : le même parcours, joué en même temps avec un autre jeu de réglages (réglages propres à ce terrain)
    X.run2 = null;
    if (X.cmp) { const s2 = PF.paramSets.find((s) => s.key === X.cmp); if (s2) { X.run2 = D.create(X.key, X.prof, X.seed, { defLevel: X.defLevel }); const w = { ...PF.paramBase, ...s2.w }; X.run2.m.wt = [w, w]; } }
    // qui joue le geste : écrit, appris, ou les deux sur deux terrains (exercices qui le proposent, quand un geste appris est chargé)
    // qui joue les exercices de conduite et de passe : le réseau du geste (quand ses poids sont chargés) ou le clavier
    { const C = D.DRILLS[X.key].geste === 'finition' ? PF.finition : D.DRILLS[X.key].geste === 'tir' ? PF.tir : D.DRILLS[X.key].geste === 'passe' ? PF.passe : PF.conduite, ok = !!(D.DRILLS[X.key].clavier && C && C.pret());   // le réseau du geste de l'exercice : conduite ou passe
      $('exQuiRow').hidden = !ok; document.querySelectorAll('#exQui [data-qui]').forEach((b) => b.classList.toggle('on', b.dataset.qui === X.qui));
      { const ex = !!D.DRILLS[X.key].exemples; const bx = document.querySelector('#exQui [data-qui="exemple"]'); if (bx) bx.hidden = !ex;
        { const TD = PF.tasData && PF.tasData[X.key], bt = document.querySelector('#exQui [data-qui="tas"]'); if (bt) bt.hidden = !TD; X.run.tas = ok && TD && X.qui === 'tas' ? TD.sits : null; }
        X.run.exemple = ok && ex && X.qui === 'exemple'; X.run.reseau = ok && (X.qui === 'reseau' || X.qui === 'tas' || (X.qui === 'exemple' && !ex));
        if (X.run.exemple) { const E = D.exemplesMur(X.key, X.prof, X.seed, { defLevel: X.defLevel }); X.run.exChoix = E.choix; X.run.exBase = E.base; } }   // les exemples de passe au mur : cherchés ici, sur ce parcours
      if (!X.cmp) { $('exPitch2').hidden = true; $('exTag1').hidden = !ok; $('exTag1').textContent = X.run.tas ? 'Le meilleur trajet trouvé par recherche (TAS)' : X.run.exemple ? 'L\'exemple montré au réseau' : X.run.reseau ? 'Le réseau joue' : 'Tu joues, au clavier'; document.body.classList.remove('excmp'); setTimeout(() => resize(), 0); } }
    $('exDefCard').hidden = !(D.DRILLS[X.key].protect || D.DRILLS[X.key].usesDef);
    { const dl = D.DRILLS[X.key].defLabel; $('exDefTitle').textContent = dl ? dl : 'Défenseur'; $('exDefLab').textContent = 'Niveau du ' + (dl ? dl.toLowerCase() : 'défenseur'); }
    X.logged = false; TL.n = 0; TL.max = 0; TL.cps = [];
    $('exInfo').textContent = `Parcours n° ${X.seed} · ${X.run.L.info}`;
  }
  function logResult() {
    const r = D.score(X.run);
    if (D.DRILLS[X.key].protect) r.res = r.ok ? 'Tenu 10 s' : `${r.why} après ${r.held.toFixed(1)} s`;
    if (D.DRILLS[X.key].pass) r.res = `${r.hits}/${r.reps} passes réussies · contrôle→passe ${r.avgPlay.toFixed(2)} s`;
    X.hist.unshift({ key: X.key, seed: X.seed, lv: P.overall(X.prof), mode: (PF.paramSets.find((s) => s.key === X.set) || {}).label || 'Actuel', ...r });
    X.hist = X.hist.slice(0, 8);
    $('exHist').innerHTML = `<thead><tr><th>Exercice</th><th>Réglages</th><th>Niveau</th><th>Résultat</th><th>Temps</th><th>Pertes</th><th>Plots touchés</th><th>Manqués</th><th>Zigzag</th><th>Score</th></tr></thead><tbody>${
      X.hist.map((h) => `<tr><td>${D.DRILLS[h.key].label} <span class="muted">n° ${h.seed}</span></td><td>${h.mode}</td><td>${h.lv}</td><td>${h.res || (h.ok ? 'Réussi' : `Temps dépassé (${Math.round(h.prog * 100)} %)`)}</td><td>${h.time.toFixed(1)} s</td><td>${h.lost}</td><td>${h.touch}</td><td>${h.miss}</td><td>${(h.whip / (2 * Math.PI)).toFixed(1)} t</td><td><b>${h.total.toFixed(1)}</b></td></tr>`).join('')}</tbody>`;
  }

  /* ---------- Série automatique 0 → 100 (sans affichage, par tranches) ---------- */
  $('exSerie').addEventListener('click', () => {
    const btn = $('exSerie'); btn.disabled = true;
    const LV = [0, 20, 40, 60, 80, 100], N = 10, res = LV.map(() => ({ t: 0, tot: 0, ok: 0, pr: 0, lost: 0, touch: 0, miss: 0, whip: 0 }));
    let i = 0;
    $('serie').innerHTML = `<progress max="${LV.length * N}" value="0"></progress>`;
    (function chunk() {
      const t0 = performance.now();
      while (performance.now() - t0 < 40 && i < LV.length * N) {
        const li = Math.floor(i / N), s = (i % N) + 1, prof = { name: 'T', poste: '', attr: { ...X.prof.attr } };
        P.setOverall(prof, LV[li]);
        const r = D.runHeadless(X.key, prof, s * 7919, 0, { defLevel: X.defLevel }), o = res[li];
        o.t += r.time; o.tot += r.total; o.ok += r.ok ? 1 : 0; o.pr += r.prog; o.lost += r.lost; o.touch += r.touch; o.miss += r.miss; o.whip += r.whip;
        i++;
      }
      $('serie').querySelector('progress').value = i;
      if (i < LV.length * N) return setTimeout(chunk, 0);
      btn.disabled = false;
      const worst = Math.max(...res.map((o) => o.tot / N));
      $('serie').innerHTML = `<p class="muted" style="margin:0 0 8px">${D.DRILLS[X.key].label} (${PF.config.mpc ? 'anticipation' : 'geste réglé'}) : ${N} parcours identiques pour chaque niveau. Score = temps + pénalités (plus c'est bas, mieux c'est).</p>
        <div class="bars">${res.map((o, k) => `<div class="bar-row"><span>Niveau ${LV[k]}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${(o.tot / N) / worst * 100}%"></div></div><b>${(o.tot / N).toFixed(1)}</b></div>`).join('')}</div>
        <div class="scroll"><table><thead><tr><th>Niveau</th><th>Réussis</th><th>Progression</th><th>Temps</th><th>Pertes</th><th>Plots touchés</th><th>Manqués</th><th>Zigzag</th></tr></thead><tbody>${
          res.map((o, k) => `<tr><td>${LV[k]}</td><td>${o.ok}/${N}</td><td>${Math.round(o.pr / N * 100)} %</td><td>${(o.t / N).toFixed(1)} s</td><td>${(o.lost / N).toFixed(1)}</td><td>${(o.touch / N).toFixed(1)}</td><td>${(o.miss / N).toFixed(1)}</td><td>${(o.whip / N / (2 * Math.PI)).toFixed(1)} t</td></tr>`).join('')}</tbody></table></div>`;
    })();
  });

  /* ---------- Dessin ---------- */
  // Deux vues : le terrain principal, et un second terrain quand on compare deux jeux de réglages sur le même parcours
  const V = [{ cv: $('exCv'), sfx: '' }, { cv: $('exCv2'), sfx: '2' }]; for (const v of V) { v.ctx = v.cv.getContext('2d'); v.ui = { scale: 1, dpr: 1 }; }
  let cv = V[0].cv, ctx = V[0].ctx, ui = V[0].ui, SFX = '';
  function resize() {
    for (const v of V) {
      const w = v.cv.parentElement.clientWidth - 20; if (w <= 0) continue;
      const h = w * R.VH / R.VW; v.ui.dpr = devicePixelRatio || 1; v.ui.scale = w / (2 * R.VW);
      v.cv.style.height = h + 'px'; v.cv.width = Math.round(w * v.ui.dpr); v.cv.height = Math.round(h * v.ui.dpr);
    }
  }
  const ro = new ResizeObserver(resize); for (const v of V) ro.observe(v.cv.parentElement);
  const circle = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); };
  function draw(d = X.run, view = V[0]) {
    if (!d) return; cv = view.cv; ctx = view.ctx; ui = view.ui; SFX = view.sfx;
    ctx.setTransform(ui.scale * ui.dpr, 0, 0, ui.scale * ui.dpr, R.VW * ui.scale * ui.dpr, R.VH * ui.scale * ui.dpr);
    if (D.DRILLS[d.key].pitch) {                        // exercices de tir : vrai terrain (buts, surfaces) et poteaux, comme en match
      R.field(ctx);
      for (const q of d.m.posts) if (!q.cone && !q.target) { ctx.fillStyle = q.x < 0 ? R.COL[0] : R.COL[1]; circle(q.x, q.y, q.r); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#111'; ctx.stroke(); }
    }
    else {
      ctx.fillStyle = '#5c8749'; ctx.fillRect(-R.VW, -R.VH, 2 * R.VW, 2 * R.VH);
      const sw = (2 * F.W) / 14; for (let i = 0; i < 14; i++) if (i % 2) { ctx.fillStyle = '#64904f'; ctx.fillRect(-F.W + i * sw, -F.H, sw, 2 * F.H); }
      ctx.strokeStyle = 'rgba(232,240,226,.35)'; ctx.lineWidth = 2; ctx.strokeRect(-F.W, -F.H, 2 * F.W, 2 * F.H);
    }
    if (X.valueMap && PF.overlay && D.DRILLS[d.key].pitch) PF.overlay.drawMaps(ctx, d.m, X.valueMap, d.brs || [d.br], null);
    const L = d.L, D0 = D.DRILLS[d.key], s = L.steps[Math.min(d.step, L.steps.length - 1)] || {};
    // lignes de départ / arrivée, zone centrale de l'étoile
    if (L.finishLine) { ctx.strokeStyle = '#fff'; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.moveTo(L.finishLine.x, L.finishLine.y0); ctx.lineTo(L.finishLine.x, L.finishLine.y1); ctx.stroke(); ctx.setLineDash([]); }
    if (L.center) { ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2; circle(0, 0, 45); ctx.stroke(); }
    if (L.circle) { ctx.fillStyle = 'rgba(255,255,255,.06)'; circle(L.circle.x, L.circle.y, L.circle.R); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke(); }
    // trace du ballon
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2; ctx.beginPath();
    d.trail.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke();
    // plots
    L.cones.forEach((c, i) => {
      const lit = s && s.lit === i && !d.done, done = d.key === 'slalom' && c.checked;
      if (lit) { ctx.fillStyle = 'rgba(255,224,102,.35)'; circle(c.x, c.y, 22); ctx.fill(); }
      ctx.fillStyle = lit ? '#ffe066' : c.missed ? '#e5584a' : done ? '#ffb27a' : '#ff8a2a';
      circle(c.x, c.y, D.CONE_R); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#4a2a0a'; ctx.stroke();
      if (d.key === 'slalom' && c.side) {   // côté où doit passer le ballon
        ctx.fillStyle = 'rgba(255,255,255,.8)'; circle(c.x, c.y + c.side * 20, 3); ctx.fill();
      }
    });
    if (D0.draw) D0.draw(ctx, d, { circle, aides: X.aides });
    if (L.reps) {                                   // passing : quatre portes, la porte allumée en jaune
      const lit = d.rep < L.reps.length && d.phase !== 'wait' ? L.reps[d.rep].lit : -1;
      L.gates.forEach((g, i) => {
        if (i === lit) { ctx.fillStyle = 'rgba(255,224,102,.22)'; ctx.beginPath(); ctx.moveTo(g.a.x, g.a.y); ctx.lineTo(g.b.x, g.b.y); ctx.lineTo(g.b.x + g.out.x * 40, g.b.y + g.out.y * 40); ctx.lineTo(g.a.x + g.out.x * 40, g.a.y + g.out.y * 40); ctx.fill(); }
        ctx.strokeStyle = i === lit ? '#ffe066' : 'rgba(255,255,255,.5)'; ctx.lineWidth = i === lit ? 3 : 2; ctx.setLineDash(i === lit ? [] : [4, 4]);
        ctx.beginPath(); ctx.moveTo(g.a.x, g.a.y); ctx.lineTo(g.b.x, g.b.y); ctx.stroke(); ctx.setLineDash([]);
      });
      if (d.feeder && d.phase !== 'wait') { ctx.fillStyle = '#9dbaf2'; circle(d.feeder.x, d.feeder.y, 9); ctx.fill(); ctx.fillStyle = '#d8e4ff'; ctx.font = '600 11px Rubik, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Passeur', d.feeder.x, d.feeder.y - 14); }
    }
    if (L.gates && !L.reps) L.gates.forEach((g, i) => {
      ctx.strokeStyle = g.passed ? 'rgba(255,255,255,.25)' : i === s.gate ? '#ffe066' : 'rgba(255,255,255,.6)'; ctx.lineWidth = 2; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(g.a.x, g.a.y); ctx.lineTo(g.b.x, g.b.y); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#fff'; ctx.font = '700 12px Rubik, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(i + 1, (g.a.x + g.b.x) / 2, (g.a.y + g.b.y) / 2 - 14);
    });
    // Aides à la décision : la même couche qu'en match, tirée du cerveau de chaque joueur
    if (X.aides && PF.overlay && !d.done && !D0.sansAides) PF.overlay.draw(ctx, d.m, d.brs || [d.br], { sel: d.p ? d.p.id : null });
    // cible actuelle
    if (s && s.x != null && !d.done) { ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]); circle(s.x, s.y, 10); ctx.stroke(); ctx.setLineDash([]); }
    // joueurs + ballon
    const b = d.m.ball, lab = (q, t, col) => { ctx.fillStyle = col; ctx.font = '600 11px Rubik, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(t, q.x, q.y - q.r - 9); };
    ctx.fillStyle = 'rgba(0,0,0,.22)'; circle(b.x + 3, b.y + 4, b.r); ctx.fill();
    for (const q of d.m.players) {
      ctx.fillStyle = 'rgba(0,0,0,.22)'; circle(q.x + 3, q.y + 4, q.r); ctx.fill();
      ctx.fillStyle = R.COL[q.team]; circle(q.x, q.y, q.r); ctx.fill(); ctx.lineWidth = q.kicking ? 3 : 2; ctx.strokeStyle = q.kicking ? '#fff' : '#111'; ctx.stroke();
      const br = d.brs ? d.brs[q.id] : q === d.p ? d.br : null;
      if (q.team === 1) lab(q, D0.toGoal ? (br && br.action && br.action.label) || q.prof.name : D0.defLabel || 'Défenseur', '#d8e4ff');
      else if (br && br.action) lab(q, br.action.label || '', q === d.p ? '#ffe9a8' : '#d8e4ff');
    }
    ctx.fillStyle = '#fff'; circle(b.x, b.y, b.r); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#111'; ctx.stroke();
    // chrono
    const sc = D.score(d);
    $('exFluid' + SFX).innerHTML = sc.fl ? '<b>Fluidité de la conduite</b> : ' + sc.fl.txt : '';
    if (D0.panel && !SFX) { if (!X.pT || performance.now() - X.pT > 120) { X.pT = performance.now(); const pn = D0.panel(d, X.run2); $('exPanelCard').hidden = false; $('exPanelTitle').textContent = pn.title; $('exPanel').innerHTML = pn.html; $('exPanelNote').innerHTML = pn.note || ''; } }
    else if (!SFX) $('exPanelCard').hidden = true;
    if (D0.hud) { const h = D0.hud(d); $('exClock' + SFX).textContent = h.clock; $('exPen' + SFX).textContent = h.pen; } else {
    $('exClock' + SFX).textContent = D.DRILLS[d.key].protect ? `Tenu ${sc.held.toFixed(1)} / 10 s`
      : D.DRILLS[d.key].pass ? `Ballon ${Math.min(d.rep + 1, d.L.reps.length)} / ${d.L.reps.length} · ${sc.hits} réussie${sc.hits > 1 ? 's' : ''}` : `${sc.time.toFixed(1)} s`;
    if (D.DRILLS[d.key].pass) { const last = d.results[d.results.length - 1]; $('exPen' + SFX).textContent = `Contrôle → passe ${sc.avgPlay.toFixed(2)} s · écart au centre ${sc.acc.toFixed(0)} px` + (last ? ` · dernier ballon : ${last.ok ? 'réussi' : last.why}` : ''); } else
    $('exPen' + SFX).textContent = `Pertes ${sc.lost} · Plots touchés ${sc.touch} · Manqués ${sc.miss} · Zigzag ${(sc.whip / (2 * Math.PI)).toFixed(1)} tour · Score ${sc.total.toFixed(1)}`; }
    if (d.done) {
      ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(-R.VW, -40, 2 * R.VW, 80);
      ctx.font = '900 40px Rubik, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = d.ok ? '#ffe066' : '#f2a196';
      ctx.fillText(D0.endText ? D0.endText(d) : D.DRILLS[d.key].protect ? (d.ok ? 'Ballon gardé 10 s' : d.why || 'Perdu') : D.DRILLS[d.key].pass ? `${sc.hits} / ${sc.reps} passes réussies` : d.ok ? `${sc.total.toFixed(1)} points` : 'Temps dépassé', 0, -4);
      ctx.textBaseline = 'alphabetic';
    }
  }

  let last = performance.now(), acc = 0;
  function loop(now) {
    const dt = Math.min(now - last, 100); last = now;
    if (document.body.dataset.tab === 'ex' && X.run) {
      if (live()) {
        if (X.speed === 99) { const t0 = performance.now(); while (performance.now() - t0 < 12 && live()) step(); }
        else { acc += dt * X.speed; let n = 0; while (acc >= 1000 / 60 && n++ < 80 && live()) { acc -= 1000 / 60; step(); } }
      }
      if (X.run.done && !X.logged) { X.logged = true; logResult(); }
      draw();
      if (X.run2) draw(X.run2, V[1]);
      if (!TL.drag) { const bar = $('tlBar'); bar.max = TL.max; bar.value = TL.n; }
      $('tlLab').textContent = `${(TL.n / 60).toFixed(2).replace('.', ',')} s / ${(TL.max / 60).toFixed(1).replace('.', ',')} s` + (TL.n < TL.max ? ' · retour en arrière' : '');
    }
    requestAnimationFrame(loop);
  }
  $('exDef').addEventListener('input', (e) => {
    X.defLevel = +e.target.value; $('exDefOut').textContent = X.defLevel;
    if (X.run && X.run.def) { const pr = X.run.def.prof; for (const a of P.ATTRS) pr.attr[a.k] = 50; P.setOverall(pr, X.defLevel); PF.engine.applyPhysicalAttrs(X.run.def); }
  });
  renderPicker(); renderPlayer();
  // le labo s'ouvre sur les exercices du nouveau joueur (l'onglet Match est masqué depuis le 13 décembre 2026)
  if (document.body.dataset.tab === 'ex') { if (PF.terrain) PF.terrain.std(); resize(); if (!X.run) newRun(); }
  requestAnimationFrame(loop);
}
