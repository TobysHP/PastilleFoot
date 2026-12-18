/* Le réseau de tir (18 décembre 2026). Il envoie le ballon au point visé du but avec les cinq touches du jeu.
   Il voit les mêmes 20 nombres que le réseau de passe (js/passe-reseau.js), le point visé tenant la place du partenaire (immobile),
   et l'adversaire étant le gardien ou le défenseur de l'exercice. Même symétrie, même calcul. Poids : js/tir-poids.js, trouvés par outils/conduite/ppo.js. */
(function () {
  const PF = window.PF, P = PF.passe; let NET = PF.tirNet || null;
  const charge = () => NET || (NET = PF.tirNet || null);
  PF.tir = { NI: P.NI, NO: P.NO, vue: P.vue, nPoids: P.nPoids, touchesAvec: P.touchesAvec, pret: () => !!charge(), load: (n) => { NET = n; }, meta: () => (charge() || {}).meta,
    touches: (m, p, Q, def) => { const N = charge(); return P.touchesAvec(N.theta, N.tailles, m, p, Q, def); } };
})();
