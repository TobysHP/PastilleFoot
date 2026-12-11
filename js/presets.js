/* Jeux de réglages de l'IA à comparer visuellement dans l'onglet Exercices.
   « Actuel » = réglages en place. On peut y ajouter un résultat d'optimisation pour le comparer visuellement
   (la carte « Réglages de l'IA » n'apparaît que s'il y a au moins deux jeux). */
(function () {
  const PF = window.PF;
  PF.paramSets = [
    { key: 'actuel', label: 'Actuel', note: 'Réglages en place dans le jeu.', w: {} },
    { key: 'avantPasseCourse', label: 'Avant la passe en course', note: 'Les réglages d’avant le 11 déc. au soir : elle tourne au ras du ballon en le poussant et attend d’être alignée à ±3° pour frapper. Passe en course : 22 réussies sur 144, contre 58 aujourd’hui.', w: { precK: 0.3087, orbitLead: 0, orbitGap: 2 } },
    { key: 'sansTirMesure', label: 'Sans la chance de marquer mesurée', note: 'Comme avant le 11 déc. à 23 h 45 : le cerveau juge ses tirs avec son ancienne « qualité de tir ». Depuis, il connaît sa vraie chance de marquer face au gardien (marge du gardien, temps de frappe, défenseurs sur la trajectoire, distance), mesurée sur 24 000 tirs, et vise le point du but que le gardien couvre le moins : 47 victoires à 8 sur 80 matchs de 6 contre 6.', w: { sxOn: 0 } },
    { key: 'sansTempsPasse', label: 'Sans le temps de passe mesuré', note: 'Comme avant le 11 déc. à 22 h : le cerveau croit qu’une passe sur le côté ou en retrait part en 0,2 s. Depuis, il connaît le vrai temps (jusqu’à 1,5 s en conduite) et la chance que la passe parte avant le presseur, mesurés sur 100 matchs : 121 victoires à 55 sur 200 matchs de 5 contre 5.', w: { txOn: 0 } },
    { key: 'avantControleCourse', label: 'Avant le contrôle en course', note: 'Les réglages de réception d’avant le 11 déc. au soir : elle arrive tôt, attend le ballon presque à l’arrêt et le pousse doucement. Contrôle en course : 55 réussis sur 144, contre 144 aujourd’hui.', w: { orientDist: 15.8077, orientBack: 0.6505, orientLead: 27.6017, orientSpeed: 1.9506 } },
    { key: 'receptionLancee', label: 'Réception lancée, essai n° 1', note: 'Essai du 11 déc. au soir : au lieu d’attendre le ballon à l’arrêt, elle arrive dessus en courant, dans le sens où elle veut repartir, s’il y a de la place. En match : ni mieux ni moins bien, donc pas dans le jeu.', w: { rlOn: 1 } },
    { key: 'coupAvance', label: 'Coup d’avance de la conduite', note: 'Pour ses meilleures directions de conduite, elle prévoit où sera chacun dans une demi-seconde et note ses passes depuis là. Construit le 11 déc., éteint : mieux en 2 contre 1, moins bien quand son seul partenaire est marqué.', w: { fwOn: 1 } },
    { key: 'filet', label: 'Chemin seulement quand elle est seule', note: 'L’avantage donné au chemin disparaît dès qu’un partenaire est à portée. Essai du 11 déc., éteint : aide « Se rendre disponible », fait reculer la Relance.', w: { rtMate: 1, rtMateN: 1 } },
    { key: 'sansChemin', label: 'Sans carte des chemins', note: 'Comme le 11 déc. à midi : pas de conduite « par le chemin ».', w: { rtOn: 0 } },
    { key: 'sansIntention', label: 'Sans lecture d’intention', note: 'Un adversaire immobile est jugé aussi dangereux qu’un adversaire qui fonce.', w: { itOn: 0 } },
    { key: 'matin', label: 'Ni chemins ni intention', note: 'Les réglages du 11 déc. au matin.', w: { rtOn: 0, itOn: 0 } },
    { key: 'chicane1', label: 'Calcul chicane n° 1 (refusé)', note: 'Réglages trouvés par le calcul GitHub du 11 déc. : 14,5 % de mieux sur la chicane, mais elle rase les rangées et perd en 2 contre 1.', w: { rtBlock: 57.687, rtSoft: 81.846, rtPen: 5.339, rtLambda: 0.00021457, rtAhead: 63.269, rtBonus: 0.65021, rtHyst: 0.0045499, itStill: 24.309, itAway: 14.611, itV: 0.94744 } }
  ];
  const base = { ...PF.aiParams }; PF.paramBase = base;
  PF.applyParamSet = (key) => { const s = PF.paramSets.find((x) => x.key === key) || PF.paramSets[0]; for (const k in PF.aiParams) delete PF.aiParams[k]; Object.assign(PF.aiParams, base, s.w); return s; };
})();
