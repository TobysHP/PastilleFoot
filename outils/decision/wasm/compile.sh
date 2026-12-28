#!/bin/bash
# compile le moteur pour un navigateur : pip install ziglang, puis bash compile.sh sortie.wasm ; vitesse : node essai.mjs sortie.wasm (28 décembre : le professeur rapide joue 20 s de match en 19 s, sur un seul cœur)
cd "$(dirname "$0")" && python3 -m ziglang cc -target wasm32-wasi -O3 -msimd128 -ffast-math -mexec-model=reactor -Wl,--export-memory -Wl,-z,stack-size=8388608 -s -o "${1:-/tmp/jeu.wasm}" entree.c
