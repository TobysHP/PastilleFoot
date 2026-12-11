/* Jeux de réglages de l'IA à comparer visuellement dans l'onglet Exercices.
   « Actuel » = réglages en place. On peut y ajouter un résultat d'optimisation pour le comparer visuellement
   (la carte « Réglages de l'IA » n'apparaît que s'il y a au moins deux jeux). */
(function () {
  const PF = window.PF;
  PF.paramSets = [
    { key: 'actuel', label: 'Actuel', note: 'Réglages en place dans le jeu.', w: {} }
  ];
  const base = { ...PF.aiParams };
  PF.applyParamSet = (key) => { const s = PF.paramSets.find((x) => x.key === key) || PF.paramSets[0]; for (const k in PF.aiParams) delete PF.aiParams[k]; Object.assign(PF.aiParams, base, s.w); return s; };
})();
