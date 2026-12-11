/* Coach : le plan de jeu au-dessus du coordinateur d'équipe.
   Il fixe les positions de référence (système, bloc, largeur, montée), le nombre de presseurs,
   le type de marquage et le style offensif, puis ajuste le plan pendant le match. */
(function () {
  const PF = window.PF, F = PF.F;

  // Repères des joueurs de champ (postes 1 à 4), attaque vers +x, en fractions de demi-terrain
  const SYSTEMS = {
    '2-1-1': { label: '2-1-1 (deux défenseurs)', pos: [[-0.62, -0.42], [-0.62, 0.42], [-0.3, 0], [-0.02, 0]] },
    '1-2-1': { label: '1-2-1 (losange)',          pos: [[-0.6, 0], [-0.3, -0.55], [-0.3, 0.55], [-0.02, 0]] },
    '1-1-2': { label: '1-1-2 (deux attaquants)',  pos: [[-0.6, 0], [-0.32, 0], [-0.05, -0.4], [-0.05, 0.4]] },
    '3-1':   { label: '3-1 (verrou)',             pos: [[-0.62, -0.5], [-0.62, 0.5], [-0.66, 0], [-0.15, 0]] }
  };

  const OPTIONS = {
    systeme:  { label: 'Système', values: Object.fromEntries(Object.entries(SYSTEMS).map(([k, v]) => [k, v.label])) },
    bloc:     { label: 'Bloc défensif', values: { haut: 'Haut', median: 'Médian', bas: 'Bas' } },
    pressing: { label: 'Pressing', values: { aucun: 'Aucun (on attend)', zone: 'Dans notre moitié', partout: 'Tout terrain' } },
    marquage: { label: 'Marquage', values: { zone: 'De zone', individuel: 'Individuel' } },
    style:    { label: 'Style offensif', values: { equilibre: 'Équilibré', direct: 'Jeu direct', possession: 'Possession', couloirs: 'Par les côtés', contre: 'Contre-attaque' } },
    largeur:  { label: 'Largeur', values: { etroit: 'Étroite', normal: 'Normale', large: 'Large' } },
    montee:   { label: 'Montée des défenseurs', values: { prudent: 'Prudente', equilibre: 'Équilibrée', tous: 'Tout le monde attaque' } }
  };

  const PLANS = {
    equilibre:  { label: 'Équilibré', t: { systeme: '2-1-1', bloc: 'median', pressing: 'zone', marquage: 'zone', style: 'equilibre', largeur: 'normal', montee: 'equilibre' } },
    pressing:   { label: 'Pressing haut et possession', t: { systeme: '1-2-1', bloc: 'haut', pressing: 'partout', marquage: 'individuel', style: 'possession', largeur: 'large', montee: 'tous' } },
    contre:     { label: 'Bloc bas et contre-attaque', t: { systeme: '2-1-1', bloc: 'bas', pressing: 'zone', marquage: 'zone', style: 'contre', largeur: 'normal', montee: 'prudent' } },
    direct:     { label: 'Jeu direct', t: { systeme: '1-1-2', bloc: 'median', pressing: 'zone', marquage: 'individuel', style: 'direct', largeur: 'normal', montee: 'equilibre' } },
    couloirs:   { label: 'Par les côtés', t: { systeme: '1-2-1', bloc: 'median', pressing: 'zone', marquage: 'zone', style: 'couloirs', largeur: 'large', montee: 'equilibre' } }
  };

  const COACH_NOMS = ['Coach Dumont', 'Coach Lemaire', 'Coach Ferrari', 'Coach Okafor', 'Coach Nilsson', 'Coach Aubry'];
  function makeCoach(plan = 'equilibre', i = 0) {
    return { name: COACH_NOMS[i % COACH_NOMS.length], plan, tactic: { ...PLANS[plan].t }, attr: { adaptation: 60, autorite: 60 } };
  }

  /* État du coach pendant un match : plan de base + plan courant (ajusté) */
  function attach(m, coaches) {
    m.coach = coaches.map((c) => ({ c, cur: { ...c.tactic }, adjusted: null, base: JSON.stringify(c.tactic), lastPhaseSwitch: 0, oppSteals: 0 }));
    m.coachLog = [];
    m.onSteal = (p) => onSteal(m, p);
  }
  function tactic(m, team) {
    const k = m.coach && m.coach[team]; if (!k) return PLANS.equilibre.t;
    const now = JSON.stringify(k.c.tactic);
    if (now !== k.base) { k.base = now; k.cur = { ...k.c.tactic }; k.adjusted = null; }  // l'utilisateur a changé le plan
    return k.cur;
  }
  const authority = (m, team) => (m.coach && m.coach[team] ? m.coach[team].c.attr.autorite / 100 : 0.6);

  /* Position de référence d'un joueur de champ selon le plan et la phase */
  function anchor(m, p, v, phase) {
    if (p.slot === 0) return null;
    const T = tactic(m, p.team), sys = SYSTEMS[T.systeme] || SYSTEMS['2-1-1'];
    let [fx, fy] = sys.pos[(p.slot - 1) % 4];
    fy *= { etroit: 0.7, normal: 1, large: 1.35 }[T.largeur] || 1;
    const isDef = fx < -0.5;
    if (phase === 'att') {
      const push = { prudent: [0.08, 0.28], equilibre: [0.22, 0.32], tous: [0.42, 0.42] }[T.montee] || [0.22, 0.32];
      fx += isDef ? push[0] : push[1];
      if (T.style === 'contre' && !isDef) fx += 0.12;
    } else if (phase === 'def') {
      fx += { haut: 0.18, median: -0.04, bas: -0.22 }[T.bloc] || 0;
      if (T.bloc === 'bas') fy *= 0.8;
    }
    const bx = v.ball.x * v.s / F.W;                          // le bloc coulisse avec le ballon
    return {
      x: Math.max(-F.W + 40, Math.min(F.W - 40, v.s * (fx + bx * 0.35) * F.W)),
      y: Math.max(-F.H + 30, Math.min(F.H - 30, fy * F.H + v.ball.y * 0.25))
    };
  }

  /* Nombre de presseurs voulu par le plan */
  function pressers(m, team) {
    const T = tactic(m, team), s = team === 0 ? 1 : -1, inOwnHalf = m.ball.x * s < 0;
    if (T.pressing === 'aucun') return inOwnHalf ? 1 : 0;
    if (T.pressing === 'zone') return inOwnHalf ? 2 : 1;
    return 2;
  }

  /* Modificateurs d'utilité selon le style offensif */
  function styleBonus(m, team, kind, info) {
    const T = tactic(m, team), k = m.coach && m.coach[team];
    switch (T.style) {
      case 'direct': return { shoot: 0.12, dribble: -0.05, clear: 0, pass: info.forward > 120 ? 0.08 : -0.04 }[kind] || 0;
      case 'possession': return { shoot: info.q > 0.5 ? 0 : -0.1, dribble: -0.06, clear: -0.1, pass: 0.12 }[kind] || 0;
      case 'couloirs': return kind === 'pass' && Math.abs(info.y) > F.H * 0.45 ? 0.12 : kind === 'dribble' && Math.abs(info.y) > F.H * 0.35 ? 0.06 : 0;
      case 'contre': {
        const fresh = k && m.tick - k.lastPhaseSwitch < 180;      // juste après la récupération
        if (!fresh) return 0;
        return { shoot: 0.06, dribble: info.forward > 0 ? 0.12 : 0, pass: info.forward > 120 ? 0.15 : -0.05 }[kind] || 0;
      }
      default: return 0;
    }
  }

  /* Ajustements pendant le match (toutes les 10 secondes de jeu) */
  function update(m) {
    if (!m.coach) return;
    for (let t = 0; t < 2; t++) {
      const k = m.coach[t], ad = k.c.attr.adaptation / 100;
      if (m.ai && m.ai.teams[t].phase !== k.lastPhase) { k.lastPhase = m.ai.teams[t].phase; if (k.lastPhase === 'att') k.lastPhaseSwitch = m.tick; }
      if (m.tick % 600 !== 0 || !m.duration) continue;
      tactic(m, t);
      const diff = m.score[t] - m.score[1 - t], prog = m.clock / m.duration;
      let want = null, why = '';
      if (diff < 0 && prog > 0.55 - 0.25 * ad) { want = { bloc: 'haut', montee: 'tous', pressing: 'partout', style: 'direct' }; why = 'mené, on pousse !'; }
      else if (diff > 0 && prog > 0.75 - 0.2 * ad) { want = { bloc: 'bas', montee: 'prudent', pressing: 'zone' }; why = 'on gère l’avance'; }
      else if (k.oppSteals >= 4 && ad > 0.4) { want = { style: 'direct', montee: 'prudent' }; why = 'ils nous pressent : on joue long'; }
      k.oppSteals = 0;
      if (!want || Math.random() > 0.3 + 0.7 * ad) continue;             // un coach peu adaptable réagit tard ou pas
      const key = JSON.stringify(want);
      if (k.adjusted === key) continue;
      k.adjusted = key; k.cur = { ...k.c.tactic, ...want };
      m.coachLog.push({ team: t, text: `${k.c.name} : ${why}`, clock: m.clock });
    }
  }
  // Le moteur signale les récupérations adverses dans notre moitié (lecture du pressing adverse)
  function onSteal(m, p) {
    if (!m.coach) return;
    const s = p.team === 0 ? 1 : -1;
    if (m.ball.x * s > 0) m.coach[1 - p.team].oppSteals++;     // il a volé le ballon dans la moitié adverse
  }

  PF.coach = { SYSTEMS, OPTIONS, PLANS, makeCoach, attach, tactic, anchor, pressers, styleBonus, update, onSteal, authority };
})();
