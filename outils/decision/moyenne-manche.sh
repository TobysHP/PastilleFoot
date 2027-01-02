# La moyenne de la manche $1 (manche.yml) : recu/ (ce que rendent les machines) et avant/ (la moyenne d'avant) → sortie/. Une famille au repos garde ses poids ; sortie/archive garde chaque défense apprise depuis la première manche.
set -e; N=$1; eval "$(node outils/decision/manche.js juge $N)"; mkdir -p sortie/archive; if [ -d avant/archive ]; then cp avant/archive/* sortie/archive/ 2>/dev/null || true; fi
for f in $FAMS; do
  X=$(ls recu/*/$f-attaque.json 2>/dev/null | sed 's/-attaque.json//' || true); e=ETAT_${f//-/_}
  if [ -n "$X" ]; then l=ELAN_${f//-/_}; if [ $N -gt 1 ]; then dep=avant/$f-attaque.json; av=avant/$f; else d=DEP_${f//-/_}; dep=${!d}; av=${!e%-etat.pt}; fi; ELAN=${!l} DEPUIS=$dep AVANT=$av python3 outils/decision/moyenne.py sortie/$f $X; for t in $(ls recu/*/$f.txt | head -2); do tail -1 $t; done > sortie/$f-suivi.txt; case " $DEFENSES " in *" $f "*) cp sortie/$f-defense.json sortie/archive/$f-$N.json;; esac
  elif [ $N -gt 1 ]; then cp avant/$f-attaque.json avant/$f-defense.json sortie/; cp avant/$f-etat.pt sortie/ 2>/dev/null || true
  else d=DEP_${f//-/_}; cp ${!d} sortie/$f-attaque.json; cp $DFS0 sortie/$f-defense.json; if [ -n "${!e}" ]; then cp ${!e} sortie/$f-etat.pt; fi; fi
done; ls -la sortie sortie/archive
if [ $N = $DERNIERE ]; then D=calcul/resultats/$NOM; mkdir -p $D; cp sortie/*.json sortie/*.pt $D/; for x in sortie/archive/*.json; do [ -f $x ] && cp $x $D/archive-$(basename $x); done; git config user.name "calcul"; git config user.email "calcul@users.noreply.github.com"; git add --sparse $D; git commit -qm "$NOM : les poids de la dernière manche"; for i in 1 2 3 4 5 6; do git pull -q --rebase origin main && git push -q origin HEAD:main && break; sleep $((RANDOM % 20 + 5)); done; fi
