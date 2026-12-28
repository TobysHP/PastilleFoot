SOMME rapide-contre-match-4 384.0 199.0 180.0 5.0 266.0 6.0 886.0 1271.0 114114.0 73989.0 10932.0 (6 machines)
SOMME envers-rapide-contre-match-4 192.0 169.0 22.0 1.0 328.0 2.0 483.0 864.0 55323.0 34645.0 6017.0 (3 machines)
SOMME rapide-contre-rapide 96.0 17.0 67.0 12.0 31.0 26.0 115.0 120.0 32361.0 20701.0 3409.0 (3 machines)
SOMME grand-contre-match-4 48.0 41.0 7.0 0.0 70.0 0.0 80.0 166.0 14612.0 10131.0 6282.0 (4 machines)
SOMME grand-contre-grand 32.0 9.0 16.0 7.0 23.0 21.0 25.0 25.0 10678.0 7425.0 4335.0 (4 machines)

```
$ python3 outils/decision/montre_c.py rapide-contre-match-4 match-8 match-4 10 0 64 rendu 48,1,8,4,2,10,0.01,4 0
en cours rapide-contre-match-4 8 3 5 0 5 0 14 22 2447 1581 0 176 s
en cours rapide-contre-match-4 16 7 9 0 9 0 36 51 4766 3056 0 337 s
en cours rapide-contre-match-4 24 12 12 0 16 0 58 81 6975 4456 0 502 s
en cours rapide-contre-match-4 32 17 15 0 23 0 74 108 9315 5971 0 644 s
en cours rapide-contre-match-4 40 21 19 0 29 0 91 134 11733 7526 0 796 s
en cours rapide-contre-match-4 48 25 23 0 33 0 113 160 14020 8948 0 950 s
en cours rapide-contre-match-4 56 30 26 0 38 0 128 183 16483 10542 0 1119 s
en cours rapide-contre-match-4 64 33 31 0 42 0 139 202 18970 12209 0 1272 s
SOMME rapide-contre-match-4 64 33 31 0 42 0 139 202 18970 12209 1272

$ python3 outils/decision/montre_c.py rapide-contre-match-4 match-8 match-4 10 1 64 rendu 48,1,8,4,2,10,0.01,4 0
en cours rapide-contre-match-4 8 5 3 0 6 0 13 20 2480 1638 0 312 s
en cours rapide-contre-match-4 16 7 9 0 8 0 26 38 4943 3304 0 595 s
en cours rapide-contre-match-4 24 13 11 0 14 0 44 64 7140 4713 0 872 s
en cours rapide-contre-match-4 32 18 13 1 20 1 59 86 9590 6296 0 1165 s
en cours rapide-contre-match-4 40 20 19 1 22 1 76 107 11971 7817 0 1455 s
en cours rapide-contre-match-4 48 23 24 1 26 1 90 129 14473 9507 0 1749 s
en cours rapide-contre-match-4 56 29 26 1 36 1 110 162 16768 10935 0 1985 s
en cours rapide-contre-match-4 64 33 30 1 43 1 127 190 19189 12516 0 2247 s
SOMME rapide-contre-match-4 64 33 30 1 43 1 127 190 19189 12516 2246

$ python3 outils/decision/montre_c.py rapide-contre-match-4 match-8 match-4 10 2 64 rendu 48,1,8,4,2,10,0.01,4 0
cc1: warning: ‘-mavx10.1’ is aliased to 512 bit since GCC14.3 and GCC15.1 while ‘-mavx10.1-256’ and ‘-mavx10.1-512’ will be deprecated in GCC 16 due to all machines 512 bit vector size supported
cc1: warning: ‘-mavx10.1’ is aliased to 512 bit since GCC14.3 and GCC15.1 while ‘-mavx10.1-256’ and ‘-mavx10.1-512’ will be deprecated in GCC 16 due to all machines 512 bit vector size supported
en cours rapide-contre-match-4 8 6 2 0 7 0 34 44 2310 1452 0 234 s
en cours rapide-contre-match-4 16 8 8 0 9 0 58 72 4422 2787 0 434 s
en cours rapide-contre-match-4 24 13 11 0 17 0 72 97 6921 4413 0 669 s
en cours rapide-contre-match-4 32 19 13 0 25 0 94 131 9260 5877 0 896 s
en cours rapide-contre-match-4 40 22 18 0 29 0 116 160 11624 7456 0 1125 s
en cours rapide-contre-match-4 48 26 22 0 33 0 133 184 14035 9060 0 1351 s
en cours rapide-contre-match-4 56 30 26 0 37 0 155 214 16408 10629 0 1560 s
en cours rapide-contre-match-4 64 37 27 0 44 0 173 241 18741 12086 0 1733 s
SOMME rapide-contre-match-4 64 37 27 0 44 0 173 241 18741 12086 1733

$ python3 outils/decision/montre_c.py rapide-contre-match-4 match-8 match-4 10 3 64 rendu 48,1,8,4,2,10,0.01,4 0
cc1: warning: ‘-mavx10.1’ is aliased to 512 bit since GCC14.3 and GCC15.1 while ‘-mavx10.1-256’ and ‘-mavx10.1-512’ will be deprecated in GCC 16 due to all machines 512 bit vector size supported
cc1: warning: ‘-mavx10.1’ is aliased to 512 bit since GCC14.3 and GCC15.1 while ‘-mavx10.1-256’ and ‘-mavx10.1-512’ will be deprecated in GCC 16 due to all machines 512 bit vector size supported
en cours rapide-contre-match-4 8 4 4 0 5 0 21 28 2214 1429 0 208 s
en cours rapide-contre-match-4 16 9 6 1 15 1 44 62 4498 2871 0 389 s
en cours rapide-contre-match-4 24 13 9 2 23 2 57 83 6935 4474 0 569 s
en cours rapide-contre-match-4 32 16 14 2 27 2 75 108 9191 5926 0 740 s
en cours rapide-contre-match-4 40 22 16 2 36 2 101 146 11488 7437 0 933 s
en cours rapide-contre-match-4 48 27 19 2 42 2 123 178 13752 8843 0 1133 s
en cours rapide-contre-match-4 56 32 22 2 51 2 137 203 16212 10458 0 1343 s
en cours rapide-contre-match-4 64 38 23 3 57 3 157 230 18557 11959 0 1498 s
SOMME rapide-contre-match-4 64 38 23 3 57 3 157 230 18557 11959 1497

$ python3 outils/decision/montre_c.py rapide-contre-match-4 match-8 match-4 10 4 64 rendu 48,1,8,4,2,10,0.01,4 0
en cours rapide-contre-match-4 8 3 5 0 4 0 14 22 2386 1545 0 309 s
en cours rapide-contre-match-4 16 9 7 0 14 0 36 54 4703 3003 0 594 s
en cours rapide-contre-match-4 24 15 9 0 21 0 45 72 7098 4607 0 926 s
en cours rapide-contre-match-4 32 17 15 0 24 0 63 96 9478 6145 0 1200 s
en cours rapide-contre-match-4 40 19 21 0 26 0 86 123 11779 7590 0 1461 s
en cours rapide-contre-match-4 48 23 25 0 31 0 103 149 14189 9124 0 1779 s
en cours rapide-contre-match-4 56 28 28 0 37 0 114 169 16612 10711 0 2087 s
en cours rapide-contre-match-4 64 31 33 0 41 1 130 192 19064 12374 0 2329 s
SOMME rapide-contre-match-4 64 31 33 0 41 1 130 192 19064 12374 2329

$ python3 outils/decision/montre_c.py rapide-contre-match-4 match-8 match-4 10 5 64 rendu 48,1,8,4,2,10,0.01,4 0
en cours rapide-contre-match-4 8 6 2 0 8 0 19 30 2393 1565 0 251 s
en cours rapide-contre-match-4 16 7 9 0 10 0 37 53 4923 3195 0 500 s
en cours rapide-contre-match-4 24 11 13 0 16 0 55 77 7344 4768 0 754 s
en cours rapide-contre-match-4 32 11 21 0 16 0 70 96 9814 6443 0 1009 s
en cours rapide-contre-match-4 40 16 24 0 25 0 99 137 12291 8052 0 1229 s
en cours rapide-contre-match-4 48 19 28 1 29 1 119 162 14744 9699 0 1438 s
en cours rapide-contre-match-4 56 23 32 1 35 1 143 192 17124 11184 0 1642 s
en cours rapide-contre-match-4 64 27 36 1 39 1 160 216 19593 12845 0 1855 s
SOMME rapide-contre-match-4 64 27 36 1 39 1 160 216 19593 12845 1855

$ python3 outils/decision/montre_c.py envers-rapide-contre-match-4 calcul/resultats/envers-1/ancre-leger-attaque.json:outils/decision/poids/match-8-defense.json match-4 10 0 64 rendu 48,1,8,4,2,10,0.01,4 0
en cours envers-rapide-contre-match-4 8 7 1 0 13 0 16 32 2167 1369 0 285 s
en cours envers-rapide-contre-match-4 16 15 1 0 27 0 31 65 4552 2897 0 570 s
en cours envers-rapide-contre-match-4 24 21 3 0 40 0 52 101 6891 4363 0 861 s
en cours envers-rapide-contre-match-4 32 28 4 0 59 0 72 142 9155 5737 0 1136 s
en cours envers-rapide-contre-match-4 40 36 4 0 75 0 90 177 11423 7163 0 1378 s
en cours envers-rapide-contre-match-4 48 43 4 1 85 1 124 222 13757 8594 0 1691 s
en cours envers-rapide-contre-match-4 56 51 4 1 100 1 144 260 16089 10066 0 1929 s
en cours envers-rapide-contre-match-4 64 58 5 1 111 1 167 296 18320 11507 0 2157 s
SOMME envers-rapide-contre-match-4 64 58 5 1 111 1 167 296 18320 11507 2157

$ python3 outils/decision/montre_c.py envers-rapide-contre-match-4 calcul/resultats/envers-1/ancre-leger-attaque.json:outils/decision/poids/match-8-defense.json match-4 10 1 64 rendu 48,1,8,4,2,10,0.01,4 0
en cours envers-rapide-contre-match-4 8 8 0 0 15 0 15 32 2368 1485 0 249 s
en cours envers-rapide-contre-match-4 16 16 0 0 34 0 35 75 4735 2988 0 507 s
en cours envers-rapide-contre-match-4 24 23 1 0 49 0 53 112 6940 4361 0 720 s
en cours envers-rapide-contre-match-4 32 29 3 0 57 0 71 142 9191 5797 0 936 s
en cours envers-rapide-contre-match-4 40 35 5 0 69 0 91 177 11555 7324 0 1190 s
en cours envers-rapide-contre-match-4 48 42 6 0 79 0 112 212 13816 8737 0 1431 s
en cours envers-rapide-contre-match-4 56 50 6 0 92 0 132 248 16214 10235 0 1669 s
en cours envers-rapide-contre-match-4 64 58 6 0 108 0 155 288 18594 11703 0 1884 s
SOMME envers-rapide-contre-match-4 64 58 6 0 108 0 155 288 18594 11703 1883

$ python3 outils/decision/montre_c.py envers-rapide-contre-match-4 calcul/resultats/envers-1/ancre-leger-attaque.json:outils/decision/poids/match-8-defense.json match-4 10 2 64 rendu 48,1,8,4,2,10,0.01,4 0
en cours envers-rapide-contre-match-4 8 6 2 0 9 0 27 37 2269 1391 0 280 s
en cours envers-rapide-contre-match-4 16 13 3 0 21 0 51 75 4578 2813 0 509 s
en cours envers-rapide-contre-match-4 24 20 4 0 38 0 76 118 7003 4324 0 768 s
en cours envers-rapide-contre-match-4 32 27 5 0 51 0 94 151 9368 5776 0 1036 s
en cours envers-rapide-contre-match-4 40 35 5 0 68 0 108 184 11554 7116 0 1260 s
en cours envers-rapide-contre-match-4 48 42 6 0 85 1 129 222 13755 8505 0 1475 s
en cours envers-rapide-contre-match-4 56 47 9 0 97 1 144 251 16093 9970 0 1727 s
en cours envers-rapide-contre-match-4 64 53 11 0 109 1 161 280 18409 11435 0 1977 s
SOMME envers-rapide-contre-match-4 64 53 11 0 109 1 161 280 18409 11435 1977

$ python3 outils/decision/montre_c.py rapide-contre-rapide match-8 match-8 11 0 32 rendu 48,1,8,4,2,10,0.01,4 1
en cours rapide-contre-rapide 8 1 6 1 3 3 10 10 2685 1677 0 328 s
en cours rapide-contre-rapide 16 3 11 2 8 7 21 21 5402 3388 0 643 s
en cours rapide-contre-rapide 24 5 16 3 11 9 25 28 8109 5103 0 973 s
en cours rapide-contre-rapide 32 8 20 4 16 11 36 42 10801 6826 0 1275 s
SOMME rapide-contre-rapide 32 8 20 4 16 11 36 42 10801 6826 1275

$ python3 outils/decision/montre_c.py rapide-contre-rapide match-8 match-8 11 1 32 rendu 48,1,8,4,2,10,0.01,4 1
cc1: warning: ‘-mavx10.1’ is aliased to 512 bit since GCC14.3 and GCC15.1 while ‘-mavx10.1-256’ and ‘-mavx10.1-512’ will be deprecated in GCC 16 due to all machines 512 bit vector size supported
cc1: warning: ‘-mavx10.1’ is aliased to 512 bit since GCC14.3 and GCC15.1 while ‘-mavx10.1-256’ and ‘-mavx10.1-512’ will be deprecated in GCC 16 due to all machines 512 bit vector size supported
en cours rapide-contre-rapide 8 2 6 0 3 1 8 9 2675 1721 0 252 s
en cours rapide-contre-rapide 16 3 12 1 7 5 19 19 5356 3416 0 484 s
en cours rapide-contre-rapide 24 3 17 4 7 10 31 24 8039 5135 0 736 s
en cours rapide-contre-rapide 32 3 24 5 7 11 43 38 10758 6884 0 965 s
SOMME rapide-contre-rapide 32 3 24 5 7 11 43 38 10758 6884 965

$ python3 outils/decision/montre_c.py rapide-contre-rapide match-8 match-8 11 2 32 rendu 48,1,8,4,2,10,0.01,4 1
en cours rapide-contre-rapide 8 1 6 1 1 1 11 11 2706 1800 0 308 s
en cours rapide-contre-rapide 16 2 12 2 3 3 20 21 5408 3539 0 600 s
en cours rapide-contre-rapide 24 4 18 2 5 3 31 33 8107 5212 0 881 s
en cours rapide-contre-rapide 32 6 23 3 8 4 36 40 10802 6991 0 1170 s
SOMME rapide-contre-rapide 32 6 23 3 8 4 36 40 10802 6991 1169

$ python3 outils/decision/montre_c.py grand-contre-match-4 match-8 match-4 10 0 12 rendu 96,2,16,8,4,24,0.01,8 3
cc1: warning: ‘-mavx10.1’ is aliased to 512 bit since GCC14.3 and GCC15.1 while ‘-mavx10.1-256’ and ‘-mavx10.1-512’ will be deprecated in GCC 16 due to all machines 512 bit vector size supported
cc1: warning: ‘-mavx10.1’ is aliased to 512 bit since GCC14.3 and GCC15.1 while ‘-mavx10.1-256’ and ‘-mavx10.1-512’ will be deprecated in GCC 16 due to all machines 512 bit vector size supported
en cours grand-contre-match-4 8 5 3 0 8 0 17 28 2406 1657 0 916 s
SOMME grand-contre-match-4 12 9 3 0 16 0 23 44 3556 2411 1248

$ python3 outils/decision/montre_c.py grand-contre-match-4 match-8 match-4 10 1 12 rendu 96,2,16,8,4,24,0.01,8 3
en cours grand-contre-match-4 8 7 1 0 12 0 7 23 2440 1714 0 1299 s
SOMME grand-contre-match-4 12 10 2 0 16 0 20 42 3613 2492 1854

$ python3 outils/decision/montre_c.py grand-contre-match-4 match-8 match-4 10 2 12 rendu 96,2,16,8,4,24,0.01,8 3
cc1: warning: ‘-mavx10.1’ is aliased to 512 bit since GCC14.3 and GCC15.1 while ‘-mavx10.1-256’ and ‘-mavx10.1-512’ will be deprecated in GCC 16 due to all machines 512 bit vector size supported
cc1: warning: ‘-mavx10.1’ is aliased to 512 bit since GCC14.3 and GCC15.1 while ‘-mavx10.1-256’ and ‘-mavx10.1-512’ will be deprecated in GCC 16 due to all machines 512 bit vector size supported
en cours grand-contre-match-4 8 7 1 0 15 0 11 25 2460 1691 0 851 s
SOMME grand-contre-match-4 12 11 1 0 20 0 22 43 3665 2541 1248

$ python3 outils/decision/montre_c.py grand-contre-match-4 match-8 match-4 10 3 12 rendu 96,2,16,8,4,24,0.01,8 3
en cours grand-contre-match-4 8 7 1 0 12 0 13 28 2484 1760 0 1359 s
SOMME grand-contre-match-4 12 11 1 0 18 0 15 37 3778 2687 1932

$ python3 outils/decision/montre_c.py grand-contre-grand match-8 match-8 11 0 8 rendu 96,2,16,8,4,24,0.01,8 3
en cours grand-contre-grand 8 0 6 2 5 7 5 3 2678 1851 0 784 s
SOMME grand-contre-grand 8 0 6 2 5 7 5 3 2678 1851 784

$ python3 outils/decision/montre_c.py grand-contre-grand match-8 match-8 11 1 8 rendu 96,2,16,8,4,24,0.01,8 3
en cours grand-contre-grand 8 3 2 3 7 6 6 6 2664 1866 0 1167 s
SOMME grand-contre-grand 8 3 2 3 7 6 6 6 2664 1866 1166

$ python3 outils/decision/montre_c.py grand-contre-grand match-8 match-8 11 2 8 rendu 96,2,16,8,4,24,0.01,8 3
cc1: warning: ‘-mavx10.1’ is aliased to 512 bit since GCC14.3 and GCC15.1 while ‘-mavx10.1-256’ and ‘-mavx10.1-512’ will be deprecated in GCC 16 due to all machines 512 bit vector size supported
cc1: warning: ‘-mavx10.1’ is aliased to 512 bit since GCC14.3 and GCC15.1 while ‘-mavx10.1-256’ and ‘-mavx10.1-512’ will be deprecated in GCC 16 due to all machines 512 bit vector size supported
en cours grand-contre-grand 8 3 3 2 5 6 10 8 2666 1841 0 985 s
SOMME grand-contre-grand 8 3 3 2 5 6 10 8 2666 1841 985

$ python3 outils/decision/montre_c.py grand-contre-grand match-8 match-8 11 3 8 rendu 96,2,16,8,4,24,0.01,8 3
en cours grand-contre-grand 8 3 5 0 6 2 4 8 2670 1867 0 1400 s
SOMME grand-contre-grand 8 3 5 0 6 2 4 8 2670 1867 1400

```
