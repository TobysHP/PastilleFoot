"""Planche pour regarder des parties d'un coup d'œil : une case par partie, trajectoires des joueurs et du ballon, instants des choix.
  python3 planche.py poids.json sortie.png graine nombre     FORMES, DEF, LIBRE, MUET, NIVEAU : voir equipe.js (parties jouées par le code du labo)
Rouge, orange, violet : les attaquants (rond = départ, chiffre = image / 60, en secondes). Bleu : gardien et défenseurs. Blanc : le ballon. Croix jaune : contact entre partenaires. Cadre vert : but."""
import sys, os, subprocess, tempfile, numpy as np
from PIL import Image, ImageDraw, ImageFont
W, S, G, N = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); ICI = os.path.dirname(os.path.abspath(__file__)); f = tempfile.mktemp(); subprocess.check_call(['node', ICI + '/gestes-c.js', 'trace', W, f, str(G), str(N)]); T = np.fromfile(f).reshape(-1, 32); os.remove(f)
fin = np.nonzero(T[:, 31])[0]; deb = np.concatenate([[0], fin[:-1] + 1]); F = [tuple(map(int, x.split('x'))) for x in os.environ.get('FORMES', '2x1').split(',')]; col = int(os.environ.get('COLONNES', 3)); cw, ch = 620, 440; lig = -(-N // col); im = Image.new('RGB', (cw * col, ch * lig), (20, 30, 24)); d = ImageDraw.Draw(im); po = ImageFont.load_default(13); C = [(235, 80, 70), (255, 165, 60), (200, 120, 255), (255, 120, 180), (240, 220, 90)]
x0, x1, y0, y1 = -40, 810, -345, 345; e = min((cw - 16) / (x1 - x0), (ch - 40) / (y1 - y0))
for k in range(N):
    a = T[deb[k]:fin[k] + 1]; g = G + k; na, nd = F[(g // 4) % len(F)]; ox, oy = (k % col) * cw + 8, (k // col) * ch + 28; X = lambda x: ox + (x - x0) * e; Y = lambda y: oy + (y - y0) * e; but = a[-1, 31] == 1
    d.rectangle([X(-40), Y(-340), X(760), Y(340)], fill=(70, 110, 65)); d.rectangle([X(760), Y(-90), X(800), Y(90)], outline=(230, 230, 230)); d.rectangle([ox - 5, oy - 25, ox + cw - 14, oy + ch - 34], outline=(90, 220, 110) if but else (200, 70, 60), width=3)
    L = lambda i: [(X(p[2 * i]), Y(p[2 * i + 1])) for p in a]; ide = [0] + list(range(1, na + 1)) + list(range(na + 1, na + 2 + nd))
    for j in range(na + 1, na + 2 + nd): P = L(j); d.line(P, fill=(80, 130, 255), width=2); x, y = P[0]; d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=(80, 130, 255)); x, y = P[-1]; d.rectangle([x - 4, y - 4, x + 4, y + 4], fill=(80, 130, 255))
    for j in range(1, na + 1):
        P = L(j); d.line(P, fill=C[j - 1], width=2); x, y = P[0]; d.ellipse([x - 7, y - 7, x + 7, y + 7], fill=C[j - 1])
        for t in range(60, len(P), 60): x, y = P[t]; d.text((x + 3, y - 6), str(t // 60), fill=C[j - 1], font=po)
        x, y = P[-1]; d.rectangle([x - 5, y - 5, x + 5, y + 5], fill=C[j - 1])
    B = L(0); d.line(B, fill=(255, 255, 255), width=1)
    for t in range(0, len(B), 15): x, y = B[t]; d.ellipse([x - 2, y - 2, x + 2, y + 2], fill=(255, 255, 255))
    pre = False
    for t in range(len(a)):
        c = [(i, j) for i in range(1, na + 1) for j in range(i + 1, na + 1) if np.hypot(a[t, 2 * i] - a[t, 2 * j], a[t, 2 * i + 1] - a[t, 2 * j + 1]) < 33]
        if c and not pre: x, y = X(a[t, 2 * c[0][0]]), Y(a[t, 2 * c[0][0] + 1]); d.line([x - 9, y - 9, x + 9, y + 9], fill=(255, 235, 60), width=3); d.line([x - 9, y + 9, x + 9, y - 9], fill=(255, 235, 60), width=3)
        pre = bool(c)
    d.text((ox, oy - 20), f"graine {g} · {na} contre {nd} · {len(a) / 60:.1f} s · {'BUT' if but else 'perdu' if a[-1, 31] < 0 else 'temps écoulé'}", fill=(235, 235, 235), font=po)
im.save(S); print('écrit', S, im.size)
