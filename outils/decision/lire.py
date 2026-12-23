"""Rassemble les fichiers de décisions notées (*.i16, 77 nombres par décision) : python3 -I lire.py dossier sortie.npy"""
import sys, glob, numpy as np
L = [np.fromfile(f, np.int16) for f in sorted(glob.glob(sys.argv[1] + '/**/*.i16', recursive=True))]; A = np.concatenate([a[:a.size // 77 * 77].reshape(-1, 77) for a in L]); np.save(sys.argv[2], A); print(len(L), 'fichiers', A.shape)
