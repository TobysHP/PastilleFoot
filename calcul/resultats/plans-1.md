SOMME marquer-reseau 1000.0 72.0 819.0 2.0 107.0 11281.0 0.0 0.0 1.5 (1 machines)
SOMME sortir-reseau 1000.0 135.0 747.0 9.0 109.0 45028.0 0.0 0.0 1.3 (1 machines)
SOMME marquer-plans 360.0 109.0 82.0 0.0 169.0 33912.0 5137.0 9682.0 2658.0 (4 machines)
SOMME marquer-partenaires 270.0 55.0 122.0 0.0 93.0 14724.0 2426.0 6023.0 1597.4 (3 machines)
SOMME marquer-economique 180.0 38.0 49.0 0.0 93.0 11145.0 2339.0 5009.0 764.8 (2 machines)
SOMME marquer-long 270.0 56.0 78.0 0.0 136.0 13970.0 2523.0 5267.0 1655.4 (3 machines)
SOMME marquer-30s 180.0 96.0 57.0 0.0 27.0 57055.0 4100.0 7612.0 2054.0 (4 machines)
SOMME sortir-plans 270.0 171.0 76.0 0.0 23.0 47067.0 1906.0 4145.0 715.7 (3 machines)

```
$ python3 outils/decision/plan_mesure.py marquer-reseau match-7 match-5 0 1 1000 ex=marquer plans=0 && python3 outils/decision/plan_mesure.py sortir-reseau match-7 match-5 0 1 1000 ex=sortir plans=0
SOMME marquer-reseau 1000 72 819 2 107 11281 0 0 1.5
SOMME sortir-reseau 1000 135 747 9 109 45028 0 0 1.3

$ python3 outils/decision/plan_mesure.py marquer-plans match-7 match-5 0 4 90 ex=marquer
SOMME marquer-plans 90 30 20 0 40 9100 1170 2325 737.9

$ python3 outils/decision/plan_mesure.py marquer-plans match-7 match-5 1 4 90 ex=marquer
SOMME marquer-plans 90 26 20 0 44 7929 1311 2508 613.6

$ python3 outils/decision/plan_mesure.py marquer-plans match-7 match-5 2 4 90 ex=marquer
SOMME marquer-plans 90 25 20 0 45 7723 1412 2459 602.4

$ python3 outils/decision/plan_mesure.py marquer-plans match-7 match-5 3 4 90 ex=marquer
SOMME marquer-plans 90 28 22 0 40 9160 1244 2390 704.1

$ python3 outils/decision/plan_mesure.py marquer-partenaires match-7 match-5 0 3 90 ex=marquer qui=2
SOMME marquer-partenaires 90 18 36 0 36 5167 870 2233 622.4

$ python3 outils/decision/plan_mesure.py marquer-partenaires match-7 match-5 1 3 90 ex=marquer qui=2
SOMME marquer-partenaires 90 19 47 0 24 5136 771 1861 535.0

$ python3 outils/decision/plan_mesure.py marquer-partenaires match-7 match-5 2 3 90 ex=marquer qui=2
SOMME marquer-partenaires 90 18 39 0 33 4421 785 1929 440.0

$ python3 outils/decision/plan_mesure.py marquer-economique match-7 match-5 0 2 90 ex=marquer plans=24 H=180
SOMME marquer-economique 90 18 28 0 44 4568 1074 2393 362.1

$ python3 outils/decision/plan_mesure.py marquer-economique match-7 match-5 1 2 90 ex=marquer plans=24 H=180
SOMME marquer-economique 90 20 21 0 49 6577 1265 2616 402.7

$ python3 outils/decision/plan_mesure.py marquer-long match-7 match-5 0 3 90 ex=marquer tient=72 tous_les=36 H=300
SOMME marquer-long 90 19 31 0 40 5021 806 1713 481.0

$ python3 outils/decision/plan_mesure.py marquer-long match-7 match-5 1 3 90 ex=marquer tient=72 tous_les=36 H=300
SOMME marquer-long 90 17 20 0 53 3785 892 1863 655.1

$ python3 outils/decision/plan_mesure.py marquer-long match-7 match-5 2 3 90 ex=marquer tient=72 tous_les=36 H=300
SOMME marquer-long 90 20 27 0 43 5164 825 1691 519.3

$ python3 outils/decision/plan_mesure.py marquer-30s match-7 match-5 0 4 45 ex=marquer duree=1800
SOMME marquer-30s 45 20 19 0 6 12576 1051 1954 615.5

$ python3 outils/decision/plan_mesure.py marquer-30s match-7 match-5 1 4 45 ex=marquer duree=1800
SOMME marquer-30s 45 28 11 0 6 16341 1035 1855 314.9

$ python3 outils/decision/plan_mesure.py marquer-30s match-7 match-5 2 4 45 ex=marquer duree=1800
SOMME marquer-30s 45 27 14 0 4 15579 824 1539 384.8

$ python3 outils/decision/plan_mesure.py marquer-30s match-7 match-5 3 4 45 ex=marquer duree=1800
SOMME marquer-30s 45 21 13 0 11 12559 1190 2264 738.8

$ python3 outils/decision/plan_mesure.py sortir-plans match-7 match-5 0 3 90 ex=sortir
SOMME sortir-plans 90 49 32 0 9 13057 591 1328 174.9

$ python3 outils/decision/plan_mesure.py sortir-plans match-7 match-5 1 3 90 ex=sortir
cc1: warning: ‘-mavx10.1’ is aliased to 512 bit since GCC14.3 and GCC15.1 while ‘-mavx10.1-256’ and ‘-mavx10.1-512’ will be deprecated in GCC 16 due to all machines 512 bit vector size supported
cc1: warning: ‘-mavx10.1’ is aliased to 512 bit since GCC14.3 and GCC15.1 while ‘-mavx10.1-256’ and ‘-mavx10.1-512’ will be deprecated in GCC 16 due to all machines 512 bit vector size supported
SOMME sortir-plans 90 61 22 0 7 16092 659 1416 228.8

$ python3 outils/decision/plan_mesure.py sortir-plans match-7 match-5 2 3 90 ex=sortir
SOMME sortir-plans 90 61 22 0 7 17918 656 1401 312.0

```
