# Juge la manche $1 (poids dans le dossier $2) et range le tableau dans calcul/resultats/<nom>/manche-$1.md ; appelé par manche.yml.
set -e; eval "$(node outils/decision/manche.js juge $1)"; D=calcul/resultats/$NOM; mkdir -p $D
python3 outils/decision/juge_manche.py $1 $2 | tee $D/manche-$1.md
git config user.name "calcul"; git config user.email "calcul@users.noreply.github.com"; git add --sparse $D/manche-$1.md; git commit -qm "$NOM manche $1"; for i in 1 2 3 4 5 6; do git pull -q --rebase origin main && git push -q origin HEAD:main && break; sleep $((RANDOM % 20 + 5)); done
