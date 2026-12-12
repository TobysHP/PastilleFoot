#!/bin/bash
# Une étape d'entraînement en une commande : TOURS fois (collecte avec le réseau courant sur 2 cœurs → entraînement sur tous les exemples → banc).
# Usage : ./boucle.sh ETAPE TOURS N_PAR_COEUR DOSSIER [poids de départ] [fichiers d'exemples d'étapes précédentes à garder...]
ET=$1; TOURS=$2; N=$3; DIR=$4; DEP=$5; shift 5; AUTRES="$@"; mkdir -p $DIR; cd "$(dirname "$0")"
for ((r=1; r<=TOURS; r++)); do
  n=$(ls $DIR/e${ET}-*.jsonl 2>/dev/null | wc -l); S0=$((n*100000)); P=""; [ -n "$DEP" ] && P="POIDS=$DEP"
  (env $P ETAPE=$ET N=$N S0=$S0 EPS=${EPS:-0.3} OUT=$DIR/e${ET}-$n.jsonl node collecte.js & env $P ETAPE=$ET N=$N S0=$((S0+50000)) EPS=${EPS:-0.3} OUT=$DIR/e${ET}-$((n+1)).jsonl node collecte.js & wait)
  D=""; [ -n "$DEP" ] && D="DEPART=$DEP"
  env $D ITERS=${ITERS:-30} python3 train.py $DIR/p${ET}-$n.json $DIR/e${ET}-*.jsonl $AUTRES | grep -v "tour "
  [ -f $DIR/p${ET}-$n.json ] || { echo "ARRÊT : l'entraînement a échoué"; exit 1; }
  DEP=$DIR/p${ET}-$n.json
  ETAPE=$ET N=${NB:-40} node banc.js $DEP | head -2
done
echo "DERNIER=$DEP"
