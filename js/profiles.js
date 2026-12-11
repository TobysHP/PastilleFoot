/* Attributs des joueurs, archétypes et équipes prédéfinies. */
(function () {
  const PF = (window.PF = window.PF || {});

  // Chaque attribut va de 0 à 100. `couche` = étage de l'IA qu'il règle.
  const ATTRS = [
    { k: 'reaction',     label: 'Réaction',           couche: 'Perception', d: 'Retard entre ce qui se passe et ce que le joueur perçoit (1 à 13 images)' },
    { k: 'vision',       label: 'Vision',             couche: 'Perception', d: 'Bruit sur les positions, angle mort, portée des passes envisagées' },
    { k: 'anticipation', label: 'Anticipation',       couche: 'Lecture',    d: 'Précision et horizon des prédictions de trajectoire' },
    { k: 'decision',     label: 'Intelligence de jeu',couche: 'Décision',   d: 'Choisit-il presque toujours la meilleure option ?' },
    { k: 'defense',      label: 'Lecture défensive',  couche: 'Lecture',    d: 'Placement côté but, coupe les lignes de passe, ne regarde pas que le ballon' },
    { k: 'placement',    label: 'Placement offensif', couche: 'Lecture',    d: 'Cherche les espaces libres et les lignes de passe ouvertes' },
    { k: 'collectif',    label: 'Collectif',          couche: 'Décision',   d: 'Préfère la passe au tir ou au dribble' },
    { k: 'discipline',   label: 'Discipline',         couche: 'Collectif',  d: "Respecte le rôle donné par l'équipe plutôt que son instinct" },
    { k: 'pressing',     label: 'Pressing',           couche: 'Décision',   d: 'Distance à partir de laquelle il monte sur le porteur' },
    { k: 'sangfroid',    label: 'Sang-froid',         couche: 'Décision',   d: "Garde sa lucidité et sa précision quand un adversaire est proche" },
    { k: 'technique',    label: 'Technique',          couche: 'Exécution',  d: "Précision de l'angle de frappe et du placement derrière le ballon" },
    { k: 'frappe',       label: 'Puissance de frappe',couche: 'Physique',   d: 'Force du tir (4 à 6)' },
    { k: 'vitesse',      label: 'Vitesse',            couche: 'Physique',   d: 'Accélération du joueur (0,085 à 0,110)' },
    { k: 'g_pousse',     label: 'Pousser-courir',     couche: 'Geste',      d: "Se faire une passe dans l'espace et la récupérer" },
    { k: 'g_bande',      label: 'Jeu en bande',       couche: 'Geste',      d: 'Passe ou une-deux en appui sur le mur latéral (rebond calculé)' },
    { k: 'g_pont',       label: 'Grand pont',         couche: 'Geste',      d: "Ballon d'un côté de l'adversaire, course de l'autre" },
    { k: 'g_feinte',     label: 'Feinte de corps',    couche: 'Geste',      d: 'Montre un côté, part de l’autre (trompe les défenseurs qui anticipent)' },
    { k: 'g_crochet',    label: 'Crochet',            couche: 'Geste',      d: 'Changement de direction sec face à un adversaire lancé' }
  ];

  // Attributs actifs : les gestes sont masqués tant que le module est désactivé
  const ALL_ATTRS = ATTRS.slice();
  if (!PF.config || !PF.config.gestes) ATTRS.splice(0, ATTRS.length, ...ALL_ATTRS.filter((a) => a.couche !== 'Geste'));

  // Archétypes : décalage par rapport au niveau de base selon le poste
  const POSTES = ['Gardien', 'Défenseur gauche', 'Défenseur droit', 'Milieu gauche', 'Milieu droit', 'Attaquant'];
  const STYLE = [
    { defense: 25, discipline: 20, reaction: 10, anticipation: 10, placement: -25, frappe: -5, pressing: -20, g_pousse: -25, g_bande: -20, g_pont: -30, g_feinte: -30, g_crochet: -25 },
    { defense: 20, discipline: 15, pressing: -10, placement: -15, frappe: -5, collectif: 5 },
    { defense: 20, discipline: 15, pressing: -10, placement: -15, frappe: -5, collectif: 5 },
    { collectif: 15, vision: 10, placement: 5, pressing: 5, g_bande: 15, g_feinte: 5 },
    { collectif: 15, vision: 10, placement: 5, pressing: 5, g_bande: 15, g_feinte: 5 },
    { placement: 20, frappe: 15, technique: 10, collectif: -15, defense: -20, pressing: 10, g_pousse: 15, g_pont: 15, g_feinte: 15, g_crochet: 10 }
  ];

  const NOMS = ['Arno', 'Bilal', 'Céline', 'Dario', 'Elif', 'Fanny', 'Gaspard', 'Hugo', 'Inès', 'Jonas', 'Kenza', 'Lucas',
    'Malik', 'Nora', 'Oscar', 'Pia', 'Quentin', 'Rayan', 'Sacha', 'Théo', 'Uma', 'Victor', 'Wassim', 'Yasmine', 'Zoé'];

  const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));

  function makePlayer(name, slot, base, spread, rnd = Math.random) {
    const attr = {}, st = STYLE[slot % STYLE.length];
    for (const a of ALL_ATTRS) attr[a.k] = clamp(base + (st[a.k] || 0) * (base > 0 && base < 100 ? 1 : 0) + (rnd() * 2 - 1) * spread);
    return { name, poste: POSTES[slot % POSTES.length], attr };
  }

  function pickNames(n, used) {
    const pool = NOMS.filter((x) => !used.has(x)), out = [];
    while (out.length < n && pool.length) { const i = Math.floor(Math.random() * pool.length); out.push(pool.splice(i, 1)[0]); }
    out.forEach((x) => used.add(x));
    return out;
  }

  const PRESETS = {
    equilibre: { label: 'Équilibrée (60)', base: 60, spread: 8 },
    elite:     { label: 'Élite (100)',     base: 100, spread: 0 },
    pro:       { label: 'Pros (80)',       base: 80, spread: 6 },
    amateurs:  { label: 'Amateurs (30)',   base: 30, spread: 8 },
    aleatoire: { label: 'Aléatoire',       base: 55, spread: 40 }
  };

  function makeTeam(presetKey, used) {
    const pr = PRESETS[presetKey] || PRESETS.equilibre;
    return pickNames(POSTES.length, used).map((n, i) => makePlayer(n, i, pr.base, pr.spread));
  }

  // Niveau global = moyenne des attributs ; le régler décale tous les attributs du même écart
  function overall(prof) { const v = ATTRS.map((a) => prof.attr[a.k]); return Math.round(v.reduce((s, x) => s + x, 0) / v.length); }
  function setOverall(prof, target) {
    const delta = target - overall(prof);
    for (const a of ATTRS) prof.attr[a.k] = clamp(prof.attr[a.k] + delta);
    // Ajuste l'arrondi pour tomber pile sur la cible quand c'est possible
    for (let guard = 0; guard < 30 && overall(prof) !== target; guard++) {
      const dir = Math.sign(target - overall(prof));
      const a = ATTRS.find((x) => (dir > 0 ? prof.attr[x.k] < 100 : prof.attr[x.k] > 0));
      if (!a) break; prof.attr[a.k] = clamp(prof.attr[a.k] + dir * ATTRS.length);
    }
  }

  PF.profiles = { ATTRS, POSTES, PRESETS, makeTeam, makePlayer, overall, setOverall };
})();
