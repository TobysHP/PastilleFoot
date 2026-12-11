/* Interface du labo : boucle de jeu, panneau de réglage en direct, stats, simulation rapide. */
{
  const { engine: E, profiles: P, ai: AI, render: R, coach: C } = PF;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TEAM = ['Rouges', 'Bleus'];
  let N = PF.F.PER_TEAM;                                 // joueurs par équipe (selon le format choisi)
  const fmt = (ticks) => { const s = Math.floor(ticks / 60); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  const used = new Set();
  // Effectif de 7 : les 6 postes + un milieu de plus (utilisé en 6 contre 6 sans gardien)
  function roster(preset) {
    const t = P.makeTeam(preset, used), pr = P.PRESETS[preset] || P.PRESETS.equilibre;
    const extra = P.makePlayer('', 3, pr.base, pr.spread); extra.name = t[3].name + ' II';
    const all = t.concat([extra]);
    for (const pr of all) P.setOverall(pr, 100);   // pour l'instant on optimise le meilleur : tout le monde au niveau 100
    return all;
  }
  const roles = () => E.format(S.format.n, S.format.gk);
  // Choisit dans l'effectif les joueurs du format (mêmes objets : les réglages en direct restent liés)
  function applyFormat() {
    const ro = roles();
    S.teams = S.full.map((full) => ro.map((x) => { const pr = full[x.src]; pr.poste = x.poste; return pr; }));
    N = ro.length; if (S.ui.selected >= 2 * N) S.ui.selected = Math.min(2 * N - 1, N - 1);
  }
  const S = {
    full: [roster('equilibre'), roster('equilibre')],      // effectif de 7 par équipe ; le format en choisit une partie
    teams: [[], []], format: { n: 5, gk: false }, terrain: 1,
    presets: ['equilibre', 'equilibre'],
    coaches: [C.makeCoach('equilibre', 0), C.makeCoach('pressing', 1)],
    speed: 1, m: null, frame: 0,
    ui: { selected: 4, intents: true, perception: true, scale: 1, dpr: 1, banner: null }
  };

  /* ---------- Match ---------- */
  function newMatch() {
    S.m = E.createMatch(S.teams, { minutes: 3, kickTeam: Math.random() < 0.5 ? 0 : 1, roles: roles() });
    if (PF.config.coach) C.attach(S.m, S.coaches);
    S.logN = 0;
    S.ui.banner = null; $('feed').textContent = '';
    renderStats(); renderMind();
  }
  $('newMatch').addEventListener('click', newMatch);

  $('speed').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    S.speed = +b.dataset.s;
    for (const x of $('speed').children) x.classList.toggle('on', x === b);
  });
  $('optIntent').addEventListener('change', (e) => (S.ui.intents = e.target.checked));
  $('optOnly').addEventListener('change', (e) => (S.ui.only = e.target.checked));
  $('optValue').addEventListener('change', (e) => (S.ui.valueMap = e.target.value));
  $('optPercep').addEventListener('change', (e) => (S.ui.perception = e.target.checked));

  /* ---------- Panneau équipes : niveau global de chaque joueur en direct ---------- */
  function renderTeams() {
    $('teams').innerHTML = S.teams.map((team, t) => `
      <div class="team ${t ? 'b' : 'r'}">
        <div class="team-h"><span class="dot" style="width:12px;height:12px;border-radius:50%;background:${R.COL[t]}"></span>
          <strong>${TEAM[t]}</strong>
          <select data-preset="${t}" aria-label="Équipe type ${TEAM[t]}">
            ${Object.entries(P.PRESETS).map(([k, v]) => `<option value="${k}" ${S.presets[t] === k ? 'selected' : ''}>${v.label}</option>`).join('')}
          </select>
        </div>
        ${team.map((pr, i) => `
          <div class="prow">
            <button data-sel="${t * N + i}" class="${S.ui.selected === t * N + i ? 'sel' : ''}">${esc(pr.name)}<small>${pr.poste}</small></button>
            <input type="range" min="0" max="100" value="${P.overall(pr)}" data-ov="${t * N + i}" aria-label="Niveau de ${esc(pr.name)}">
            <output id="ov${t * N + i}">${P.overall(pr)}</output>
          </div>`).join('')}
        <div class="teamlvl"><span>Toute l'équipe</span>
          <input type="range" min="0" max="100" value="${Math.round(team.reduce((s, p) => s + P.overall(p), 0) / N)}" data-team="${t}" aria-label="Niveau de toute l'équipe ${TEAM[t]}">
          <output id="tl${t}">${Math.round(team.reduce((s, p) => s + P.overall(p), 0) / N)}</output></div>
      </div>`).join('');
  }
  const profById = (id) => S.teams[Math.floor(id / N)][id % N];
  function refreshLevels() {
    for (let id = 0; id < 2 * N; id++) {
      const v = P.overall(profById(id)), o = $('ov' + id), r = document.querySelector(`[data-ov="${id}"]`);
      if (o) o.textContent = v; if (r && document.activeElement !== r) r.value = v;
    }
    for (let t = 0; t < 2; t++) {
      const v = Math.round(S.teams[t].reduce((s, p) => s + P.overall(p), 0) / N);
      $('tl' + t).textContent = v; const r = document.querySelector(`[data-team="${t}"]`); if (document.activeElement !== r) r.value = v;
    }
  }
  function applyPhysical() { if (S.m) for (const p of S.m.players) E.applyPhysicalAttrs(p); }

  $('teams').addEventListener('input', (e) => {
    const el = e.target;
    if (el.dataset.ov != null) { P.setOverall(profById(+el.dataset.ov), +el.value); }
    else if (el.dataset.team != null) { for (const pr of S.teams[+el.dataset.team]) P.setOverall(pr, +el.value); }
    else return;
    applyPhysical(); refreshLevels(); renderAttrs(false);
  });
  $('teams').addEventListener('change', (e) => {
    const t = e.target.dataset.preset; if (t == null) return;
    S.presets[t] = e.target.value;
    for (const pr of S.teams[t]) used.delete(pr.name);
    for (const pr of S.full[t]) used.delete(pr.name);
    const fresh = roster(e.target.value);
    S.full[t].forEach((pr, i) => Object.assign(pr, fresh[i]));    // mêmes objets : le match en cours change en direct
    applyFormat();
    applyPhysical(); renderTeams(); renderAttrs(true); renderStats();
  });
  $('teams').addEventListener('click', (e) => { const b = e.target.closest('[data-sel]'); if (b) select(+b.dataset.sel); });

  function select(id) {
    S.ui.selected = id;
    document.querySelectorAll('[data-sel]').forEach((b) => b.classList.toggle('sel', +b.dataset.sel === id));
    renderAttrs(true); renderMind();
  }

  /* ---------- Coachs : plan de jeu, consignes, attributs (en direct) ---------- */
  function renderCoaches() {
    $('coaches').innerHTML = S.coaches.map((c, t) => `
      <div class="coach ${t ? 'b' : 'r'}">
        <div class="coach-h"><span style="color:${R.COL[t]}">●</span> ${esc(c.name)} <span class="muted" style="font-weight:500">· ${TEAM[t]}</span></div>
        <div class="crow"><span>Plan de jeu</span><select data-plan="${t}">
          ${Object.entries(C.PLANS).map(([k, p]) => `<option value="${k}" ${c.plan === k ? 'selected' : ''}>${p.label}</option>`).join('')}
          <option value="perso" ${c.plan === 'perso' ? 'selected' : ''}>Personnalisé</option></select></div>
        ${Object.entries(C.OPTIONS).map(([k, o]) => `<div class="crow"><span>${o.label}</span><select data-t="${t}" data-k="${k}">
          ${Object.entries(o.values).map(([v, l]) => `<option value="${v}" ${c.tactic[k] === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`).join('')}
        <div class="crow slider"><span title="Réagit-il au score, au temps et au jeu adverse ?">Adaptation</span><input type="range" min="0" max="100" value="${c.attr.adaptation}" data-ca="${t}" data-k="adaptation" aria-label="Adaptation du coach"><output>${c.attr.adaptation}</output></div>
        <div class="crow slider"><span title="À quel point les joueurs suivent ses consignes">Autorité</span><input type="range" min="0" max="100" value="${c.attr.autorite}" data-ca="${t}" data-k="autorite" aria-label="Autorité du coach"><output>${c.attr.autorite}</output></div>
        <div class="now" id="now${t}"></div>
      </div>`).join('');
    renderNow();
  }
  function renderNow() {
    if (!S.m || !S.m.coach) return;
    for (let t = 0; t < 2; t++) {
      const k = S.m.coach[t], cur = k.cur, base = k.c.tactic, el = $('now' + t); if (!el) continue;
      const changes = Object.keys(cur).filter((x) => cur[x] !== base[x]).map((x) => `${C.OPTIONS[x].label.toLowerCase()} : ${C.OPTIONS[x].values[cur[x]].toLowerCase()}`);
      el.innerHTML = changes.length ? `Ajustement en cours : <b>${esc(changes.join(', '))}</b>` : 'Joue le plan prévu.';
    }
  }
  $('coaches').addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset.plan != null) {
      const c = S.coaches[+el.dataset.plan];
      if (el.value !== 'perso') { c.plan = el.value; c.tactic = { ...C.PLANS[el.value].t }; }
      renderCoaches(); return;
    }
    if (el.dataset.k && el.dataset.t != null) {
      const c = S.coaches[+el.dataset.t]; c.tactic[el.dataset.k] = el.value; c.plan = 'perso';
      const sel = document.querySelector(`[data-plan="${el.dataset.t}"]`); if (sel) sel.value = 'perso';
    }
  });
  $('coaches').addEventListener('input', (e) => {
    const el = e.target; if (el.dataset.ca == null) return;
    S.coaches[+el.dataset.ca].attr[el.dataset.k] = +el.value; el.nextElementSibling.textContent = el.value;
  });

  /* ---------- Fiche du joueur sélectionné : chaque attribut en direct ---------- */
  function renderAttrs(full) {
    const pr = profById(S.ui.selected), t = Math.floor(S.ui.selected / N);
    $('edTitle').innerHTML = `<span style="color:${R.COL[t]}">●</span> ${esc(pr.name)} <span class="muted">· ${pr.poste}, ${TEAM[t]} · niveau ${P.overall(pr)}</span>`;
    if (!full) { for (const a of P.ATTRS) { const r = $('at_' + a.k); if (r) { r.value = pr.attr[a.k]; $('ao_' + a.k).textContent = pr.attr[a.k]; } } return; }
    $('attrs').className = t ? 'b' : 'r';
    $('attrs').innerHTML = P.ATTRS.map((a) => `
      <div class="arow"><span title="${esc(a.d)}">${a.label}<em>${a.couche}</em></span>
        <input type="range" min="0" max="100" value="${pr.attr[a.k]}" id="at_${a.k}" data-attr="${a.k}" aria-label="${a.label}">
        <output id="ao_${a.k}">${pr.attr[a.k]}</output></div>`).join('');
  }
  $('attrs').addEventListener('input', (e) => {
    const k = e.target.dataset.attr; if (!k) return;
    const pr = profById(S.ui.selected); pr.attr[k] = +e.target.value; $('ao_' + k).textContent = e.target.value;
    applyPhysical(); refreshLevels();
    $('edTitle').querySelector('.muted').textContent = `· ${pr.poste}, ${TEAM[Math.floor(S.ui.selected / N)]} · niveau ${P.overall(pr)}`;
  });

  // « Dans sa tête » : rôle, action, options pesées
  function renderMind() {
    const m = S.m, br = m && m.ai && m.ai.brains[S.ui.selected];
    if (!br || !br.action || m.phase !== 'play') { $('mind').innerHTML = '<span class="muted">Le joueur réfléchit dès que le jeu reprend.</span>'; return; }
    const v = br.view;
    $('mind').innerHTML = `<div><b>${AI.ROLE_LABEL[br.role] || '—'}</b> · ${esc(br.action.label)}</div>
      <div class="muted">Voit avec ${v.delay} image${v.delay > 1 ? 's' : ''} de retard · pression ${Math.round(v.pressure * 100)} %</div>
      <div style="margin-top:6px">${br.cands.map((c) => `<div>${esc(c.label)} <span class="muted">${Math.round(c.prob * 100)} %</span></div>
        <div class="bar" style="width:${Math.max(2, c.prob * 100)}%"></div>`).join('')}</div>`;
  }

  /* ---------- Statistiques ---------- */
  function renderStats() {
    const m = S.m; if (!m) return;
    const tp = m.poss[0] + m.poss[1] || 1;
    const rows = m.players.map((p) => `<tr><td><span class="dot" style="background:${R.COL[p.team]}"></span>${esc(p.prof.name)} <span class="muted">${P.overall(p.prof)}</span></td>
      <td>${p.st.goals}</td><td>${p.st.shots}</td><td>${p.st.passOk}/${p.st.passes}</td><td>${p.st.steals}</td>${PF.config.gestes ? `<td>${p.st.gestes}</td>` : ''}<td>${p.st.touches}</td></tr>`).join('');
    const team = (t) => { const ps = m.players.filter((p) => p.team === t), s = (k) => ps.reduce((a, p) => a + p.st[k], 0);
      return `<tr><td><b style="color:${R.COL[t]}">${TEAM[t]}</b> <span class="muted">${Math.round(m.poss[t] / tp * 100)} % poss.</span></td><td>${m.score[t]}</td><td>${s('shots')}</td><td>${s('passOk')}/${s('passes')}</td><td>${s('steals')}</td>${PF.config.gestes ? `<td>${s('gestes')}</td>` : ''}<td>${s('touches')}</td></tr>`; };
    $('stats').innerHTML = `<thead><tr><th>Joueur</th><th>Buts</th><th>Tirs</th><th>Passes réussies</th><th>Récup.</th>${PF.config.gestes ? '<th>Gestes</th>' : ''}<th>Touches</th></tr></thead>
      <tbody>${team(0)}${team(1)}${rows}</tbody>`;
  }

  /* ---------- Rendu / taille ---------- */
  const cv = $('cv'), ctx = cv.getContext('2d');
  function resize() {
    const w = cv.parentElement.clientWidth - 20, h = w * R.VH / R.VW;
    S.ui.dpr = devicePixelRatio || 1; S.ui.scale = w / (2 * R.VW);
    cv.style.height = h + 'px'; cv.width = Math.round(w * S.ui.dpr); cv.height = Math.round(h * S.ui.dpr);
  }
  const ro = new ResizeObserver(resize); ro.observe(cv.parentElement);
  cv.addEventListener('click', (e) => {
    const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / S.ui.scale - R.VW, y = (e.clientY - r.top) / S.ui.scale - R.VH;
    let best = null, bd = 45; for (const p of S.m.players) { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; } }
    if (best) select(best.id);
  });

  function onEvents(m) {
    for (const ev of m.events) {
      if (ev.type === 'goal') {
        const who = ev.by ? ev.by.prof.name : '?';
        S.ui.banner = { text: ev.own ? 'CONTRE SON CAMP' : 'BUT !', sub: `${who} · ${TEAM[ev.team]} · ${fmt(m.clock)}`, color: R.COL[ev.team], t: 110 };
        $('feed').textContent = `Dernier but : ${who} (${ev.own ? 'contre son camp, ' : ''}${TEAM[ev.team]}) à ${fmt(m.clock)}`;
      }
      if (ev.type === 'end') {
        const [a, b] = m.score;
        S.ui.banner = { text: 'FIN DU MATCH', sub: a === b ? `Match nul ${a}–${b}` : `${TEAM[a > b ? 0 : 1]} gagnent ${Math.max(a, b)}–${Math.min(a, b)}`, color: '#ffe066', t: 1e9 };
      }
    }
  }
  function simStep() {
    const m = S.m; if (m.over) return;
    E.step(m, AI.think(m)); onEvents(m);
    if (m.coachLog && m.coachLog.length > S.logN) {
      const l = m.coachLog[m.coachLog.length - 1]; S.logN = m.coachLog.length;
      $('feed').textContent = `${fmt(l.clock)} · ${l.text}`; renderNow();
    }
    if (S.ui.banner && S.ui.banner.t < 1e8) S.ui.banner.t--;
  }

  let last = performance.now(), acc = 0;
  function loop(now) {
    const dt = Math.min(now - last, 100); last = now;
    if (document.body.dataset.tab === 'ex') { requestAnimationFrame(loop); return; }   // match en pause pendant les exercices
    if (S.speed === 99) { const t0 = performance.now(); while (performance.now() - t0 < 12 && !S.m.over) simStep(); }
    else { acc += dt * S.speed; let n = 0; while (acc >= 1000 / 60 && n++ < 80) { acc -= 1000 / 60; simStep(); } }
    const m = S.m;
    $('sr').textContent = m.score[0]; $('sb').textContent = m.score[1];
    $('clock').textContent = m.ot ? 'Prolong.' : `${fmt(m.clock)} / 3:00`; $('clock').classList.toggle('ot', m.ot);
    R.draw(ctx, m, S.ui);
    if (++S.frame % 10 === 0) renderMind();
    if (S.frame % 30 === 0) { renderStats(); renderNow(); }
    requestAnimationFrame(loop);
  }

  /* ---------- Simulation rapide (sans affichage, par tranches pour ne pas figer la page) ---------- */
  $('simGo').addEventListener('click', () => {
    const N = +$('simN').value, btn = $('simGo'); btn.disabled = true;
    const clone = (t) => t.map((p) => ({ name: p.name, poste: p.poste, attr: { ...p.attr } }));
    const A = clone(S.teams[0]), B = clone(S.teams[1]);
    const cc = (c) => ({ ...c, tactic: { ...c.tactic }, attr: { ...c.attr } }), CA = cc(S.coaches[0]), CB = cc(S.coaches[1]);
    const res = { w: [0, 0, 0], g: [0, 0], sh: [0, 0], pa: [0, 0], po: [0, 0], poss: [0, 0] };
    let i = 0, m = null;
    $('simOut').innerHTML = `<progress max="${N}" value="0"></progress>`;
    function chunk() {
      const t0 = performance.now();
      while (performance.now() - t0 < 30) {
        if (!m) { const swap = i % 2 === 1; m = E.createMatch(swap ? [B, A] : [A, B], { minutes: 2, kickTeam: 0, roles: roles() }); if (PF.config.coach) C.attach(m, swap ? [CB, CA] : [CA, CB]); m.swap = swap; }
        for (let k = 0; k < 400 && !m.over && m.tick < 2 * 3600 * 2; k++) E.step(m, AI.think(m));
        if (m.over || m.tick >= 2 * 3600 * 2) {
          const ia = m.swap ? 1 : 0, ib = 1 - ia, sa = m.score[ia], sb = m.score[ib];
          res.w[sa > sb ? 0 : sa < sb ? 2 : 1]++; res.g[0] += sa; res.g[1] += sb;
          res.poss[0] += m.poss[ia]; res.poss[1] += m.poss[ib];
          for (const p of m.players) { const side = p.team === ia ? 0 : 1; res.sh[side] += p.st.shots; res.pa[side] += p.st.passes; res.po[side] += p.st.passOk; }
          m = null; i++;
          $('simOut').querySelector('progress').value = i;
          if (i >= N) return done();
        }
      }
      setTimeout(chunk, 0);
    }
    function done() {
      btn.disabled = false;
      const f = (x) => (x / N).toFixed(1), tp = res.poss[0] + res.poss[1] || 1;
      $('simOut').innerHTML = `<table><thead><tr><th></th><th style="color:${R.COL[0]}">Rouges</th><th style="color:${R.COL[1]}">Bleus</th></tr></thead><tbody>
        <tr><td>Victoires</td><td>${res.w[0]}</td><td>${res.w[2]}</td></tr>
        <tr><td>Nuls</td><td colspan="2" style="text-align:center">${res.w[1]}</td></tr>
        <tr><td>Buts / match</td><td>${f(res.g[0])}</td><td>${f(res.g[1])}</td></tr>
        <tr><td>Tirs / match</td><td>${f(res.sh[0])}</td><td>${f(res.sh[1])}</td></tr>
        <tr><td>Passes réussies / tentées</td><td>${f(res.po[0])} / ${f(res.pa[0])}</td><td>${f(res.po[1])} / ${f(res.pa[1])}</td></tr>
        <tr><td>Possession</td><td>${Math.round(res.poss[0] / tp * 100)} %</td><td>${Math.round(res.poss[1] / tp * 100)} %</td></tr>
        </tbody></table><p class="muted" style="margin:8px 0 0">${N} matchs de 2 min, profils et plans de jeu figés au lancement.</p>`;
    }
    chunk();
  });

  if (!PF.config.coach) $('coaches').closest('.card').hidden = true;
  if (!PF.config.gestes) document.querySelector('#stats').dataset.nogestes = '1';
  // Format du match : 1 contre 1 … 6 contre 6, avec ou sans gardien
  function renderFormat() {
    $('fmtN').innerHTML = [1, 2, 3, 4, 5, 6].map((n) => `<button class="${n === S.format.n ? 'on' : ''}" data-fmt="${n}">${n} c. ${n}</button>`).join('');
    $('fmtGk').checked = S.format.gk && S.format.n >= 2; $('fmtGk').disabled = S.format.n < 2;
    const ro = roles(); $('fmtInfo').textContent = ro.map((x) => x.poste).join(' · ');
  }
  // Taille du terrain (pour comparer à l'œil) : 1 = l'actuel, 2 = +17 % par côté, 3 = +31 %. Les exercices restent sur le terrain 1.
  const TERRAINS = { 1: [650, 290, 'Actuel'], 2: [760, 340, '+17 %'], 3: [850, 380, '+31 %'] };
  function setField(k) { const [w, h] = TERRAINS[k]; if (PF.F.W === w && PF.F.H === h) return; PF.F.W = w; PF.F.H = h; if (PF.aiUtil && PF.aiUtil.resetField) PF.aiUtil.resetField(); }
  PF.terrain = { std: () => setField(1), match: () => { setField(S.terrain); resize(); } };
  function renderTerrain() { $('fmtT').innerHTML = [1, 2, 3].map((k) => `<button class="${k === S.terrain ? 'on' : ''}" data-ter="${k}">${k} · ${TERRAINS[k][2]}</button>`).join(''); $('fmtTInfo').textContent = `${2 * TERRAINS[S.terrain][0]} × ${2 * TERRAINS[S.terrain][1]} px`; }
  $('fmtT').addEventListener('click', (e) => { const b = e.target.closest('[data-ter]'); if (!b) return; S.terrain = +b.dataset.ter; setField(S.terrain); resize(); renderTerrain(); newMatch(); });
  function changeFormat() { applyFormat(); renderFormat(); renderTeams(); newMatch(); renderAttrs(true); }
  $('fmtN').addEventListener('click', (e) => { const b = e.target.closest('[data-fmt]'); if (!b) return; S.format.n = +b.dataset.fmt; if (S.format.n < 2) S.format.gk = false; changeFormat(); });
  $('fmtGk').addEventListener('change', (e) => { S.format.gk = e.target.checked; changeFormat(); });
  applyFormat(); renderFormat(); renderTerrain();
  renderTeams(); renderCoaches(); newMatch(); renderAttrs(true);
  addEventListener('keydown', (e) => { if (e.code === 'Space' && e.target === document.body) { e.preventDefault(); document.querySelector(`#speed [data-s="${S.speed ? 0 : 1}"]`).click(); } });
  requestAnimationFrame(loop);
}
