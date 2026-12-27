/* Copie en C du jeu en équipe, réservée à l'entraînement (26 décembre 2026) : environ vingt fois plus rapide que le JavaScript du labo.
   Reprend, ligne pour ligne : js/engine.js (jeu aux cinq touches), js/gardien.js, js/conduite-reseau.js, js/passe-reseau.js, js/finition-reseau.js et js/equipe-jeu.js.
   Le labo reste la référence : tout verdict se mesure avec outils/decision/equipe.js. Toute modification du jeu se fait d'abord en JavaScript, puis ici, puis passe le contrôle outils/decision/pareil-c.py
   (compilé avec -DEXACT, ce fichier calcule en double, dans le même ordre que le JavaScript, et doit rejouer les mêmes parties).
   gcc -O3 -march=native -shared -fPIC -o jeu.so jeu.c -lm            (rapide : réseaux en simple précision, AVX2) */
#include <math.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>
#ifdef EXACT
typedef double R;
#define HYP hypot
#else
#include <immintrin.h>
typedef float R;
static inline double HYP(double a, double b) { return sqrt(a * a + b * b); }
#endif
#define FW 760.0
#define FH 340.0
#define GY 90.0
#define GD 44.0
#define PR 15.0
#define BR 10.0
#define POST 8.0
#define PDAMP 0.96
static double BDAMP = 0.99, FRAPPE = 6;   /* ballon : ce qu'il garde de sa vitesse à chaque image ; frappe la plus forte. Modifiables par jeu_physique pour des essais ; le labo joue 0,99 et 6 */
#define KDIST 4.0
#define PMARGIN 32.0
#define LIM (PR + BR + 0.6)
#define PAS 15   /* images entre deux choix, sauf réglage « pas » (attaque) ou « pasq » (défense) */
#define NS0 22   /* entrées d'un réseau sans les marges : pour lui-même, par partenaire */
#define NT0 20
#define NS 36    /* avec les marges (27 décembre) : 12 de plus et 1 par partenaire, puis les 2 courses au ballon ; les réseaux d'avant ne lisent que le début */
#define NT 21
#define NO 13
#define MT 5
#define MO 6
#define FIXE (2 + NS + MT * NT + MO * NO)
#define NK 16   /* lancers dans l'espace : 16 directions, et ce que le porteur voit de chacune */
#define NC 11
#define LONG (FIXE + 7 + NK * NC)
#define K_LANCER 20   /* numéro du premier lancer dans les lignes gardées, juste après « frapper » */
#define MAXA 6   /* cinq joueurs de champ, et en match leur gardien */
#define MAXL 12  /* joueurs d'un match, gardiens compris */
#define MAXD 5
#define MAXLIG 700
#define K_FRAPPER 19   /* numéro du choix « frapper tout de suite » dans les lignes gardées pour apprendre : 9 + 2 * MT, quel que soit le nombre de partenaires */
static inline double mx(double a, double b) { return a > b ? a : b; }
static inline double mn(double a, double b) { return a < b ? a : b; }
static inline double borne(double x, double k) { return x > k ? k : x < -k ? -k : x; }

/* ---------- réseaux ---------- */
typedef struct { int n, k, K; R *w, *b; } Couche;
static void *alloue(size_t o) { void *p = NULL; if (posix_memalign(&p, 64, (o + 63) / 64 * 64 + 64)) abort(); memset(p, 0, (o + 63) / 64 * 64 + 64); return p; }
#define HAUT8(n) (((n) + 7) / 8 * 8)
static Couche couche_de(const double *w, const double *b, int n, int k) { Couche c = { n, k, HAUT8(k), NULL, NULL }; c.w = alloue(sizeof(R) * HAUT8(n) * c.K); c.b = alloue(sizeof(R) * HAUT8(n)); for (int i = 0; i < n; i++) { for (int j = 0; j < k; j++) c.w[(size_t)i * c.K + j] = (R)w[(size_t)i * k + j]; c.b[i] = (R)b[i]; } return c; }
static void libere(Couche *c) { free(c->w); free(c->b); c->w = c->b = NULL; }
enum { LIN, TANH, SIG };
#ifdef EXACT
static void av(const Couche *c, const R *x, R *y, int act) { for (int i = 0; i < c->n; i++) { double v = c->b[i]; const R *w = c->w + (size_t)i * c->K; for (int j = 0; j < c->k; j++) v += w[j] * x[j]; y[i] = act == TANH ? tanh(v) : act == SIG ? 1 / (1 + exp(-v)) : v; } }
#else
static inline __m256 vexp(__m256 x) { x = _mm256_min_ps(_mm256_max_ps(x, _mm256_set1_ps(-87.f)), _mm256_set1_ps(87.f)); __m256 n = _mm256_round_ps(_mm256_mul_ps(x, _mm256_set1_ps(1.44269504088896341f)), _MM_FROUND_TO_NEAREST_INT | _MM_FROUND_NO_EXC), r = _mm256_fnmadd_ps(n, _mm256_set1_ps(0.693359375f), x); r = _mm256_fnmadd_ps(n, _mm256_set1_ps(-2.12194440e-4f), r);
  __m256 p = _mm256_set1_ps(1.9875691500E-4f); p = _mm256_fmadd_ps(p, r, _mm256_set1_ps(1.3981999507E-3f)); p = _mm256_fmadd_ps(p, r, _mm256_set1_ps(8.3334519073E-3f)); p = _mm256_fmadd_ps(p, r, _mm256_set1_ps(4.1665795894E-2f)); p = _mm256_fmadd_ps(p, r, _mm256_set1_ps(1.6666665459E-1f)); p = _mm256_fmadd_ps(p, r, _mm256_set1_ps(5.0000001201E-1f));
  p = _mm256_fmadd_ps(_mm256_mul_ps(p, r), r, _mm256_add_ps(r, _mm256_set1_ps(1.f))); __m256i e = _mm256_slli_epi32(_mm256_add_epi32(_mm256_cvtps_epi32(n), _mm256_set1_epi32(127)), 23); return _mm256_mul_ps(p, _mm256_castsi256_ps(e)); }
/* huit lignes à la fois ; x complété par des zéros jusqu'à un multiple de 8, y de même */
static void av(const Couche *c, const R *x, R *y, int act) { const int K = c->K; const __m256 un = _mm256_set1_ps(1.f), deux = _mm256_set1_ps(2.f);
  for (int i = 0; i < c->n; i += 8) { const float *w = c->w + (size_t)i * K; __m256 a0 = _mm256_setzero_ps(), a1 = a0, a2 = a0, a3 = a0, a4 = a0, a5 = a0, a6 = a0, a7 = a0;
    for (int j = 0; j < K; j += 8) { const __m256 v = _mm256_load_ps(x + j); a0 = _mm256_fmadd_ps(_mm256_load_ps(w + j), v, a0); a1 = _mm256_fmadd_ps(_mm256_load_ps(w + K + j), v, a1); a2 = _mm256_fmadd_ps(_mm256_load_ps(w + 2 * K + j), v, a2); a3 = _mm256_fmadd_ps(_mm256_load_ps(w + 3 * K + j), v, a3);
      a4 = _mm256_fmadd_ps(_mm256_load_ps(w + 4 * K + j), v, a4); a5 = _mm256_fmadd_ps(_mm256_load_ps(w + 5 * K + j), v, a5); a6 = _mm256_fmadd_ps(_mm256_load_ps(w + 6 * K + j), v, a6); a7 = _mm256_fmadd_ps(_mm256_load_ps(w + 7 * K + j), v, a7); }
    __m256 u0 = _mm256_hadd_ps(_mm256_hadd_ps(a0, a1), _mm256_hadd_ps(a2, a3)), u1 = _mm256_hadd_ps(_mm256_hadd_ps(a4, a5), _mm256_hadd_ps(a6, a7)); __m256 s = _mm256_add_ps(_mm256_add_ps(_mm256_permute2f128_ps(u0, u1, 0x20), _mm256_permute2f128_ps(u0, u1, 0x31)), _mm256_load_ps(c->b + i));
    if (act == TANH) s = _mm256_sub_ps(un, _mm256_div_ps(deux, _mm256_add_ps(vexp(_mm256_mul_ps(deux, s)), un))); else if (act == SIG) s = _mm256_div_ps(un, _mm256_add_ps(un, vexp(_mm256_sub_ps(_mm256_setzero_ps(), s)))); _mm256_store_ps(y + i, s); } }
#endif
/* e <- tanh(l + e) */
#ifdef EXACT
static void tanh_somme(const R *l, R *e, int n) { for (int i = 0; i < n; i++) e[i] = tanh(l[i] + e[i]); }
#else
static void tanh_somme(const R *l, R *e, int n) { const __m256 un = _mm256_set1_ps(1.f), deux = _mm256_set1_ps(2.f); for (int i = 0; i < n; i += 8) _mm256_store_ps(e + i, _mm256_sub_ps(un, _mm256_div_ps(deux, _mm256_add_ps(vexp(_mm256_mul_ps(deux, _mm256_add_ps(_mm256_load_ps(l + i), _mm256_load_ps(e + i)))), un)))); }
#endif
#define TAMPON(nom, n) R nom[HAUT8(n)] __attribute__((aligned(64))) = { 0 }
typedef struct { int L; Couche c[4]; } Geste;
static Geste GESTES[5];   /* conduite, passe, passe sous pression, finition, lancer dans une direction */
enum { G_CONDUITE, G_PASSE, G_PRESSION, G_FINITION, G_LANCER };
/* tailles puis poids (par neurone : ses poids, puis son biais), comme dans les fichiers -poids.js du labo */
void jeu_geste(int q, int nt, const int *T, const double *th) { Geste *g = &GESTES[q]; for (int l = 0; l < g->L; l++) libere(&g->c[l]); g->L = nt - 1; for (int l = 0; l < g->L; l++) { const int n = T[l + 1], k = T[l]; double *w = malloc(sizeof(double) * n * k), *b = malloc(sizeof(double) * n); for (int i = 0; i < n; i++) { memcpy(w + (size_t)i * k, th, sizeof(double) * k); b[i] = th[k]; th += k + 1; } g->c[l] = couche_de(w, b, n, k); free(w); free(b); } }
/* À l'entraînement des gestes, chaque geste est joué avec un peu de hasard (avant la sigmoïde) et chaque image est notée : BRUIT, propre à chaque fil d'exécution, nul partout ailleurs */
typedef struct Bruit Bruit;
static _Thread_local Bruit *BRUIT = NULL;
static void bruite(Bruit *B, int q, int n, const R *x, R *o);
static void geste(const Geste *g, R *x, R *o) { TAMPON(a, 512); TAMPON(b, 512); const R *e = x; for (int l = 0; l < g->L; l++) { R *s = l == g->L - 1 ? o : l & 1 ? b : a; av(&g->c[l], e, s, l == g->L - 1 ? (BRUIT ? LIN : SIG) : TANH); e = s; } if (BRUIT) bruite(BRUIT, (int)(g - GESTES), g->c[0].k, x, o); }

/* ---------- le hasard du labo ---------- */
typedef struct { uint32_t a; } Alea;
static inline Alea mul(int64_t g) { Alea s = { (uint32_t)(uint64_t)g }; return s; }
static inline double alea(Alea *s) { s->a += 0x6D2B79F5u; uint32_t t = (s->a ^ (s->a >> 15)) * (1u | s->a); t = (t + (t ^ (t >> 7)) * (61u | t)) ^ t; return (double)(t ^ (t >> 14)) / 4294967296.0; }

/* ---------- le moteur ---------- */
typedef struct { double x, y, vx, vy, acc, kick; int lock; } Jr;
typedef struct { double x, y, vx, vy; } Bl;
typedef struct { double x, y; } Pt;
static double KT[152], C8[8], S8[8], C16[NK], S16[NK], LNB; static int pret = 0;
static void prepare(void) { if (pret) return; LNB = log(BDAMP); for (int t = 0; t < 152; t++) KT[t] = (1 - pow(BDAMP, t)) / (1 - BDAMP); for (int j = 0; j < 8; j++) { C8[j] = cos(j * M_PI / 4); S8[j] = sin(j * M_PI / 4); } for (int j = 0; j < NK; j++) { C16[j] = cos(j * M_PI / 8); S16[j] = sin(j * M_PI / 8); } pret = 1; }
void jeu_physique(double garde, double frappe) { BDAMP = garde; FRAPPE = frappe; pret = 0; prepare(); }
static inline double c01(double x) { return x > 0 ? (x < 1 ? x : 1) : 0; }
static inline void choc(double *ax, double *ay, double *avx, double *avy, double ra, double ia, double *bx, double *by, double *bvx, double *bvy, double rb, double ib, double bounce) {
  const double dx = *ax - *bx, dy = *ay - *by, rs = ra + rb;
#ifndef EXACT
  if (dx * dx + dy * dy >= rs * rs) return;
#endif
  const double d = HYP(dx, dy); if (d >= rs || d == 0) return; const double nx = dx / d, ny = dy / d, s = ia + ib, ov = rs - d;
  *ax += nx * ov * ia / s; *ay += ny * ov * ia / s; *bx -= nx * ov * ib / s; *by -= ny * ov * ib / s;
  const double vn = (*avx - *bvx) * nx + (*avy - *bvy) * ny; if (vn < 0) { const double j = -(1 + bounce) * vn / s; *avx += nx * j * ia; *avy += ny * j * ia; *bvx -= nx * j * ib; *bvy -= ny * j * ib; } }
/* une image ; renvoie 1 si but à droite, −1 si but à gauche, 0 sinon */
static int etape(Jr *P, int n, Bl *b, double T[][5]) {
  for (int i = 0; i < n; i++) { Jr *p = &P[i]; const double *t = T[i], f = c01(t[4]); const int k = f >= 0.1; const double a = k ? p->acc * 0.7 : p->acc, dx = c01(t[3]) - c01(t[2]), dy = c01(t[1]) - c01(t[0]), l = HYP(dx, dy);
    if (l > 1e-9) { const double X = l < 1 ? l : 1, ux = dx / l, uy = dy / l, add = mx(0, mn(a, X * a / (1 - PDAMP) - (p->vx * ux + p->vy * uy))); p->vx += ux * add; p->vy += uy * add; }
    if (!k) p->lock = 0;
    if (k && !p->lock) { const double d = HYP(b->x - p->x, b->y - p->y); if (d - PR - BR < KDIST && d > 0) { const double pw = f * p->kick; b->vx += (b->x - p->x) / d * pw; b->vy += (b->y - p->y) / d * pw; p->lock = 1; } } }
  for (int i = 0; i < n; i++) { Jr *p = &P[i]; p->x += p->vx; p->y += p->vy; p->vx *= PDAMP; p->vy *= PDAMP; }
  b->x += b->vx; b->y += b->vy; b->vx *= BDAMP; b->vy *= BDAMP;
  for (int i = 0; i < n; i++) { for (int j = i + 1; j < n; j++) choc(&P[i].x, &P[i].y, &P[i].vx, &P[i].vy, PR, 0.5, &P[j].x, &P[j].y, &P[j].vx, &P[j].vy, PR, 0.5, 0.5); choc(&P[i].x, &P[i].y, &P[i].vx, &P[i].vy, PR, 0.5, &b->x, &b->y, &b->vx, &b->vy, BR, 1, 0.05); }
  static const double PX[4] = { -FW, -FW, FW, FW }, PY[4] = { -GY, GY, -GY, GY };
  for (int i = 0; i <= n; i++) { if (i < n ? fabs(P[i].x) < FW - 40 : fabs(b->x) < FW - 40) continue; for (int q = 0; q < 4; q++) { double qx = PX[q], qy = PY[q], z = 0, y = 0; if (i < n) choc(&P[i].x, &P[i].y, &P[i].vx, &P[i].vy, PR, 0.5, &qx, &qy, &z, &y, POST, 0, 0.5); else choc(&b->x, &b->y, &b->vx, &b->vy, BR, 1, &qx, &qy, &z, &y, POST, 0, 0.5); } }
  { const double r = BR, ax = fabs(b->x), sx = b->x < 0 ? -1 : 1;
    if (ax > FW) { if (b->y - r < -GY) { b->y = -GY + r; b->vy = -b->vy * 0.2; } if (b->y + r > GY) { b->y = GY - r; b->vy = -b->vy * 0.2; } if (ax + r > FW + GD) { b->x = sx * (FW + GD - r); b->vx = -b->vx * 0.1; } }
    else { if (b->y - r < -FH) { b->y = -FH + r; b->vy = -b->vy * 0.5; } if (b->y + r > FH) { b->y = FH - r; b->vy = -b->vy * 0.5; } if (ax + r > FW && fabs(b->y) > GY) { b->x = sx * (FW - r); b->vx = -b->vx * 0.5; } } }
  for (int i = 0; i < n; i++) { Jr *p = &P[i]; const double Mx = FW + PMARGIN, My = FH + PMARGIN; if (p->x - PR < -Mx) { p->x = -Mx + PR; p->vx = 0; } if (p->x + PR > Mx) { p->x = Mx - PR; p->vx = 0; } if (p->y - PR < -My) { p->y = -My + PR; p->vy = 0; } if (p->y + PR > My) { p->y = My - PR; p->vy = 0; } }
  return fabs(b->x) > FW && fabs(b->y) < GY ? (b->x > 0 ? 1 : -1) : 0; }

/* ---------- gardien et défenseurs écrits (js/gardien.js) ---------- */
static inline double reach(const Jr *e, double x, double y) { const double dx = x - e->x, dy = y - e->y, d = HYP(dx, dy), vm = 2.75; if (d < 1) return 0; const double va = (e->vx * dx + e->vy * dy) / d; return mx(0, d - PR - BR) / vm + 12 * (1 - mx(-1, mn(1, va / vm))); }
static inline Pt predit(const Bl *b, int t) { Pt q = { b->x + b->vx * KT[t], b->y + b->vy * KT[t] }; return q; }
static inline void touches4(double ux, double uy, double *T) { T[0] = mx(-uy, 0); T[1] = mx(uy, 0); T[2] = mx(-ux, 0); T[3] = mx(ux, 0); T[4] = 0; }
static void gardien(const Bl *b, const Jr *g, double *T) { Pt C; int full = 0, fait = 0; const double gx = FW, k = -1;
  if (HYP(b->vx, b->vy) > 2.2 && b->vx > 0.5) { int hit = 0, first = 0, level = 0; Pt F = { 0, 0 }, L = { 0, 0 }; double hy = 0;
    for (int t = 1; t <= 150; t++) { const Pt q = predit(b, t); const double ahead = (q.x - gx) * k; if (!level && ahead <= (g->x - gx) * k) { level = 1; L = q; } if (!first && ahead > 8 && reach(g, q.x, q.y) <= t - 2) { first = 1; F = q; } if (ahead <= 0) { hit = 1; hy = q.y; break; } if (HYP(q.x - b->x, q.y - b->y) < 0.5 * t * 0.2) break; }
    if (hit && fabs(hy) < GY + 30) { const Pt D = { gx + k * 12, hy }, Z = first ? F : level ? L : D; C.x = gx + k * mx(10, (Z.x - gx) * k); C.y = mx(-GY - 10, mn(GY + 10, Z.y)); full = fait = 1; } }
  if (!fait) { const Pt bp = predit(b, 14); const double bx = mx(6, (bp.x - gx) * k), by = bp.y, d1 = HYP(bx, by - GY), d2 = HYP(bx, by + GY), fy = (GY * d2 - GY * d1) / (d1 + d2), d = HYP(bx, by - fy), out = mn(mn(70, mx(22, 70 * (1 - (d - 160) / 420))), d * 0.5), ux = bx / d, uy = (by - fy) / d; C.x = gx + k * mx(12, ux * out); C.y = mx(-GY + 4, mn(GY - 4, fy + uy * out)); }
  const double dx = C.x - g->x, dy = C.y - g->y, d = HYP(dx, dy); if (d < 1) { memset(T, 0, 40); return; } const double f = full ? 1 : mn(1, d / 10); touches4(dx / d * f, dy / d * f, T); }
static void fonce(const Bl *b, const Jr *q, double force, double *T) { Pt Z = { b->x, b->y }; for (int t = 1; t <= 90; t += 2) { Z = predit(b, t); if (reach(q, Z.x, Z.y) <= t) break; } const double dx = Z.x - q->x, dy = Z.y - q->y; double d = HYP(dx, dy); if (d == 0) d = 1; touches4(dx / d * force, dy / d * force, T); }
static void vers(const Jr *q, double x, double y, double force, double *T) { const double dx = x - q->x, dy = y - q->y; double d = HYP(dx, dy); if (d == 0) d = 1; const double f = mn(1, d / 10) * force; touches4(dx / d * f, dy / d * f, T); }

/* ---------- la partie (js/equipe-jeu.js) ---------- */
enum { RIEN = -1, FINIR, PASSER, CONDUIRE, COURIR, PRENDRE, FRAPPER, LANCER };
typedef struct { int geste, a, w, d; double Bx, By; } Dit;   /* d : direction 0 à 7, −1 sans */
typedef struct { int NA, ND, c, t, r, par, passes, demi, courses, contacts, vers, de, libre, muet, nch, ch[2 * MAXA * MAXA]; Jr P[MAXA + 1 + MAXD]; Bl b; Dit dit[MAXA]; int style[MAXD]; double rayon, recul, part, force; char colles[MAXA][MAXA]; int app, muetq, coursesq, demiq, contactsq, nchq, chq[2 * MAXD * MAXD]; Dit ditq[MAXD]; char collesq[MAXD][MAXD]; double vite; int gk, avance, attend, pas, pasq; } Partie;   /* gk : en match, le gardien de l'équipe qui a le ballon (indice parmi les attaquants) ; -1 dans les exercices */   /* …q : la défense apprise */
typedef struct { Couche t1, t2, o1, o2, h1, h2; } Tronc;
typedef struct { Tronc av, sa; Couche port, sans, p1, p2, l1, l2, l3; int deux, lance, so, np, D1, D2, ns, nt; } Equipe;   /* np : sorties du porteur (9, ou 10 avec « frapper ») ; ns, nt : ce que le réseau lit de sa vue (NS0 et NT0, ou NS et NT avec les marges) */
typedef struct { int nf, na[16], nd[16], def, libre, muet, tirage; double dedit, choc, acc, kick; const Equipe *D; int garde, muetq; double gagne; int tirageq; double vite, rate; int avance, pas, pasq; double laisse, offre; } Reglages;   /* D : réseau de la défense (def = D_RESEAU) ; garde : choix gardés, 0 l'attaque, 1 les deux, 2 la défense ; gagne : gain de la défense quand elle prend le ballon */
typedef struct { int64_t parties, buts, perdus, arrets, temps, passes, avecPasse, img, demi, courses, contacts, avecContact, lignes, trop, coursesq, demiq, contactsq, avecContactq; } Bilan;
#define A(i) (J->P[i])
#define GK (J->P[J->NA])
#define Q(i) (J->P[J->NA + 1 + (i)])

/* poids : t1 t2 o1 o2 h1 h2 port sans p1 p2, puis t1…h2 du réseau sans ballon s'il y en a deux ; chaque couche : poids par ligne, puis biais */
static const double *prend(Couche *c, const double *f, int n, int k) { *c = couche_de(f, f + (size_t)n * k, n, k); return f + (size_t)n * k + n; }
static const double *tronc_de(Tronc *t, const double *f, int D1, int D2, int ns, int nt) { f = prend(&t->t1, f, D1, nt); f = prend(&t->t2, f, D1, D1); f = prend(&t->o1, f, D1, NO); f = prend(&t->o2, f, D1, D1); f = prend(&t->h1, f, D2, ns + 2 * D1); return prend(&t->h2, f, D2, D2); }
Equipe *equipe_de(const double *f, int deux, int so, int D1, int D2, int ns, int nt, int np, int lance) { prepare(); Equipe *e = calloc(1, sizeof(Equipe)); e->deux = deux; e->lance = lance; e->so = so; e->np = np; e->D1 = D1; e->D2 = D2; e->ns = ns; e->nt = nt; f = tronc_de(&e->av, f, D1, D2, ns, nt); f = prend(&e->port, f, np, D2); f = prend(&e->sans, f, so, D2); f = prend(&e->p1, f, 64, D2 + D1); f = prend(&e->p2, f, 2, 64); if (deux) f = tronc_de(&e->sa, f, D1, D2, ns, nt); if (lance) { f = prend(&e->l1, f, 64, D2); f = prend(&e->l2, f, 64, NC); prend(&e->l3, f, 1, 64); } return e; }
Equipe *defense_de(const double *f, int so, int D1, int D2) { prepare(); Equipe *e = calloc(1, sizeof(Equipe)); e->so = so; e->D1 = D1; e->D2 = D2; e->ns = NS0; e->nt = NT0; f = tronc_de(&e->av, f, D1, D2, NS0, NT0); prend(&e->sans, f, so, D2); return e; }
static void libere_tronc(Tronc *t) { libere(&t->t1); libere(&t->t2); libere(&t->o1); libere(&t->o2); libere(&t->h1); libere(&t->h2); }
void equipe_libere(Equipe *e) { libere_tronc(&e->av); if (e->deux) libere_tronc(&e->sa); libere(&e->port); libere(&e->sans); libere(&e->p1); libere(&e->p2); if (e->lance) { libere(&e->l1); libere(&e->l2); libere(&e->l3); } free(e); }

static int loin(const Partie *J, double X, double Y, int na, int nq) { if (!(fabs(Y) < FH - 30 && X < FW - 60)) return 0; for (int i = 0; i < na; i++) if (!(HYP(A(i).x - X, A(i).y - Y) > 90)) return 0; for (int i = 0; i < nq; i++) if (!(HYP(Q(i).x - X, Q(i).y - Y) > 90)) return 0; return 1; }
static void cree(Partie *J, int64_t g, int NA, int ND, const Reglages *c) { memset(J, 0, sizeof *J); J->NA = NA; J->ND = ND; J->libre = c->libre; J->muet = c->muet; J->avance = c->avance; J->pas = c->pas > 0 ? c->pas : PAS; J->pasq = c->pasq > 0 ? c->pasq : PAS; J->vers = -1; J->de = -2; J->gk = -1; for (int i = 0; i < ND; i++) { J->ditq[i].geste = RIEN; J->ditq[i].d = -1; } for (int i = 0; i < NA; i++) { A(i).acc = 0.085 + 0.025; A(i).kick = FRAPPE; J->dit[i].geste = RIEN; J->dit[i].d = -1; } for (int i = NA; i < NA + 1 + ND; i++) { J->P[i].acc = c->acc; J->P[i].kick = c->kick; }
  Alea R_ = mul(g * 31 + 5); Alea *a = &R_; double x, y, dx, dy, ox, oy;
  do { const double D = 300 + alea(a) * 300, an = (alea(a) - 0.5) * 1.8; x = FW - cos(an) * D; y = sin(an) * D; const double vb = atan2(-y, FW - x), z = vb + (alea(a) - 0.5) * 1.2, r = 150 + alea(a) * 100; dx = x + cos(z) * r; dy = y + sin(z) * r; const double sg = alea(a) < 0.5 ? -1 : 1; oy = y + sg * (120 + alea(a) * 180); ox = x + (alea(a) - 0.5) * 200; } while (fabs(y) > FH - 40 || fabs(dy) > FH - 25 || fabs(oy) > FH - 30 || ox > FW - 60);
  const double h = atan2(-y, FW - x) + (alea(a) - 0.5); const double v = alea(a) < 0.5 ? 0 : alea(a) * 1.8;
  A(0).x = x - cos(h) * 25.5; A(0).y = y - sin(h) * 25.5; A(1).x = ox; A(1).y = oy; GK.x = FW - 12; GK.y = 0; Q(0).x = dx; Q(0).y = dy; J->b.x = x; J->b.y = y; J->b.vx = A(0).vx = cos(h) * v; J->b.vy = A(0).vy = sin(h) * v;
  for (int i = 2; i < NA; i++) { double X, Y; int n = 0; do { const int l = ++n > 20000; const double u = alea(a), w = alea(a); X = l ? (u - 0.5) * 2 * (FW - 60) : x + (u - 0.6) * 350; Y = l ? (w - 0.5) * 2 * (FH - 30) : y + (w - 0.5) * 600; } while (!loin(J, X, Y, i, 1)); A(i).x = X; A(i).y = Y; }
  for (int i = 1; i < ND; i++) { double X, Y; int n = 0; do { const int l = ++n > 20000; const double u = alea(a), w = alea(a); X = l ? (u - 0.5) * 2 * (FW - 60) : x + u * 300; Y = l ? (w - 0.5) * 2 * (FH - 30) : y + (w - 0.5) * 500; } while (!loin(J, X, Y, NA, i) || HYP(X - x, Y - y) < 150); Q(i).x = X; Q(i).y = Y; } }
/* format et défenseurs de la partie numéro g : comme partie() dans outils/decision/equipe.js */
enum { S_FONCE, S_RECULE, S_LIGNE, D_MELANGE, D_VARIE, D_RESEAU };
static void partie(Partie *J, int64_t g, const Reglages *c) { const int f = (int)((g / 4) % c->nf), NA = c->na[f], ND = c->nd[f]; static const int S[4] = { S_FONCE, S_RECULE, S_LIGNE, S_RECULE }, M[4] = { S_FONCE, S_RECULE, S_FONCE, S_LIGNE }; double ra = 70, rc = 90, pa = 0.5, fo = 1; int st[MAXD];
  if (c->def == D_VARIE) { Alea r = mul(g * 17 + 11); ra = 45 + alea(&r) * 65; rc = 50 + alea(&r) * 110; pa = 0.3 + alea(&r) * 0.4; fo = 0.8 + alea(&r) * 0.2; for (int i = 0; i < ND; i++) st[i] = S[(g + (i ? (int)floor(alea(&r) * 4) : 0)) % 4]; } else for (int i = 0; i < ND; i++) st[i] = c->def == D_MELANGE ? M[(g + i) % 4] : c->def;
  cree(J, g, NA, ND, c); J->rayon = ra; J->recul = rc; J->part = pa; J->force = fo; memcpy(J->style, st, sizeof st); J->app = c->def == D_RESEAU; J->muetq = c->muetq; J->vite = c->vite > 0 ? c->vite : 1; }

static double libre_(const Partie *J, int gk, double ax, double ay, double cx, double cy) { const double ux = cx - ax, uy = cy - ay, l2 = ux * ux + uy * uy + 1e-6; double d = 1e9; for (int i = gk ? -1 : 0; i < J->ND; i++) { const Jr *q = &Q(i); const double t = mx(0, mn(1, ((q->x - ax) * ux + (q->y - ay) * uy) / l2)), e = HYP(q->x - ax - t * ux, q->y - ay - t * uy); if (e < d) d = e; } return mn(d, 300) / 100; }
static void annonce(const Partie *J, int i, int p, double s, double *o) { const Dit *a = &J->dit[i]; const int moi = J->libre && i == p && J->c < 0 && J->vers == p; memset(o, 0, 56); if (a->geste == RIEN || (J->muet && i != p)) return; const Bl *b = &J->b; double dx = 0, dy = 0;
  if (a->geste == PASSER) { dx = A(a->a).x - b->x; dy = A(a->a).y - b->y; } else if (a->geste == FINIR) { dx = FW - b->x; dy = -b->y; } else if (a->geste == FRAPPER) { dx = b->x - A(i).x; dy = b->y - A(i).y; } else if (a->geste == LANCER) { dx = C16[a->d]; dy = S16[a->d]; } else if (a->geste == PRENDRE) { dx = b->x - A(i).x; dy = b->y - A(i).y; } else if (a->d >= 0) { dx = C8[a->d]; dy = S8[a->d]; } double l = HYP(dx, dy); if (l == 0) l = 1;
  o[0] = a->geste == FINIR; o[1] = a->geste == PASSER || a->geste == FRAPPER || a->geste == LANCER; o[2] = a->geste == CONDUIRE || a->geste == PRENDRE; o[3] = a->geste == COURIR || a->geste == PRENDRE; o[4] = dx / l; o[5] = s * dy / l; o[6] = moi || ((a->geste == PASSER || a->geste == LANCER) && a->a == p); }
typedef struct { double s; int nt, no, ids[MT], np, nk, qui[NK]; R C[NK][HAUT8(NC)] __attribute__((aligned(64))); R S[HAUT8(NS)] __attribute__((aligned(64))), T[MT][HAUT8(NT)] __attribute__((aligned(64))), O[MO][HAUT8(NO)] __attribute__((aligned(64))); } Vue;
/* la marge d'une passe vers (X, Y), frappée maintenant à pleine force : l'avance du ballon sur le premier adversaire qui pourrait le toucher en route, en images / 10, 5 au plus (marge dans js/equipe-jeu.js) */
static double marge(const Partie *J, double X, double Y) { const Bl *b = &J->b; const double dx = X - b->x, dy = Y - b->y, l = HYP(dx, dy); double m = 5; for (int i = 1; i <= 6; i++) { const double f = i / 6.0, r = 1 - l * f * (1 - BDAMP) / FRAPPE, t = r > 0.05 ? log(r) / LNB : 300, x = b->x + dx * f, y = b->y + dy * f; for (int q = -1; q < J->ND; q++) { const double e = (reach(&Q(q), x, y) - t) / 10; if (e < m) m = e; } } return m; }
/* ---------- le temps du geste (27 décembre 2026) : pour frapper dans une direction, le joueur doit d'abord passer derrière le ballon. ----------
   Ne sert qu'à l'entraînement (OFFRE) et aux mesures : le réseau ne le reçoit pas. t : images avant la frappe ; (x, y) : le ballon à ce moment ; v : sa vitesse au départ ; (nx, ny) : l'axe joueur → ballon qu'il faut */
typedef struct { double t, x, y, v, nx, ny; } Touche;
static int axe_pour(double bvx, double bvy, double ux, double uy, double *nx, double *ny, double *v) { const double l = ux * bvx + uy * bvy, px = bvx - l * ux, py = bvy - l * uy, p2 = px * px + py * py; if (p2 > 0.8 * FRAPPE * FRAPPE) return 0; const double z = sqrt(FRAPPE * FRAPPE - p2); if (l + z < 2.5) return 0; *nx = (z * ux - px) / FRAPPE; *ny = (z * uy - py) / FRAPPE; *v = l + z; return 1; }
/* ballon au pied : le temps de se tourner vient de 12 000 départs du geste écrit (lance_ici, à 12° près), à 5 images près ; écart en degrés, va : vitesse du joueur dans son axe, vt : dans le sens où il doit tourner */
static int touche(const Bl *b, const Jr *p, double ux, double uy, Touche *o) { double nx, ny, v; if (!axe_pour(b->vx, b->vy, ux, uy, &nx, &ny, &v)) return 0; double d = HYP(b->x - p->x, b->y - p->y); if (d == 0) d = 1; const double ax = (b->x - p->x) / d, ay = (b->y - p->y) / d, ec = acos(mx(-1, mn(1, ax * nx + ay * ny))) * 180 / M_PI, sg = ax * ny - ay * nx >= 0 ? 1 : -1, va = p->vx * ax + p->vy * ay, vt = sg * (p->vx * ay - p->vy * ax), t = (ec < 12 ? 0 : mx(0, -5.7 + 0.443 * ec + 0.043 * ec * va + 4.1 * vt + 5.36 * HYP(p->vx, p->vy))) + (d > PR + BR + KDIST ? (d - PR - BR - KDIST) / 2.75 + 1 : 0); const double z = KT[t < 90 ? (int)t : 90]; *o = (Touche){ t, b->x + b->vx * z, b->y + b->vy * z, v, nx, ny }; return 1; }
/* la marge d'une passe du joueur p vers (X, Y), le temps de se tourner compté : comme marge() ci-dessus */
static double margeT(const Partie *J, int p, double X, double Y) { const Bl *b = &J->b; double dx = X - b->x, dy = Y - b->y, l = HYP(dx, dy); if (l < 1) l = 1; Touche o; if (!touche(b, &A(p), dx / l, dy / l, &o)) return -5; dx = X - o.x; dy = Y - o.y; l = HYP(dx, dy); double m = 5; for (int i = 1; i <= 6; i++) { const double f = i / 6.0, r = 1 - l * f * (1 - BDAMP) / o.v, t = r > 0.05 ? log(r) / LNB : 300, x = o.x + dx * f, y = o.y + dy * f; for (int q = -1; q < J->ND; q++) { const double e = (reach(&Q(q), x, y) - t - o.t) / 10; if (e < m) m = e; } } return m; }
/* ce qu'un partenaire offre au porteur, de 0 à 1 : la marge de la passe, le temps de se tourner compté (0 à 25 images de retard, 1 à 10 images d'avance : elle grandit à mesure qu'il se démarque), à 120 px au moins, fois ce qu'elle rapporte (1 à 200 px devant, 0,5 à hauteur, 0,1 loin derrière). sure : la passe arriverait avant tout adversaire */
static double offre(const Partie *J, int p, int *sure) { const double X = A(p).x, Y = A(p).y; *sure = 0; if (HYP(X - J->b.x, Y - J->b.y) < 120) return 0; const double m = margeT(J, J->c, X, Y), s = mx(0, mn(1, (m + 2.5) / 3.5)); *sure = m >= 0; return s <= 0 ? 0 : s * mx(0.1, mn(1, 0.5 + (X - J->b.x) / 400)); }
/* la course au ballon : il part à la vitesse (vx, vy) ; le premier moment où un des joueurs i0 à i1 (rangs dans P) peut le toucher, en images (premier dans js/equipe-jeu.js) */
static int premier(const Partie *J, int i0, int i1, double vx, double vy) { const Bl *b = &J->b; for (int t = 4; t < 120; t += 4) { const double x = mx(-(FW - BR), mn(FW - BR, b->x + vx * KT[t])), y = mx(-(FH - BR), mn(FH - BR, b->y + vy * KT[t])); for (int i = i0; i <= i1; i++) if (reach(&J->P[i], x, y) <= t) return t; } return 120; }
/* un lancer du porteur p dans la direction (ux, uy), à pleine force, rebonds compris (elan dans js/equipe-jeu.js) */
static void elan(const Partie *J, int p, double ux, double uy, double s, int k, Vue *u) { const Bl *b = &J->b; const double XM = FW - BR, YM = FH - BR; double x = b->x, y = b->y, vx = ux * FRAPPE, vy = uy * FRAPPE, X = 0, Y = 0; int tn = 120, tm = 120, ta = 120, qui = -1, mur = 0, murn = 0, but = 0;
  for (int t = 1; t <= 116; t++) { x += vx; y += vy; vx *= BDAMP; vy *= BDAMP; if (y < -YM) { y = -YM; vy = -vy * 0.5; mur = 1; } else if (y > YM) { y = YM; vy = -vy * 0.5; mur = 1; } if (fabs(y) > GY) { if (x > XM) { x = XM; vx = -vx * 0.5; mur = 1; } else if (x < -XM) { x = -XM; vx = -vx * 0.5; mur = 1; } } else if (fabs(x) > FW) { but = x > 0 ? 1 : -1; break; }
    if (t % 4) continue; if (qui < 0) for (int i = 0; i < J->NA; i++) if (i != p && reach(&A(i), x, y) <= t) { qui = i; tn = t; X = x; Y = y; murn = mur; break; } if (tm == 120 && reach(&A(p), x, y) <= t) tm = t; if (ta == 120) for (int q = -1; q < J->ND; q++) if (reach(&Q(q), x, y) <= t) { ta = t; break; } if (ta < 120 && ((qui >= 0 && tm < 120) || t >= ta + 48)) break; }
  if (ta < 120) but = 0; const Jr *me = &A(p); double d = HYP(b->x - me->x, b->y - me->y); if (d == 0) d = 1; const int ok = qui >= 0; u->qui[k] = qui;
  const double v[NC] = { ux, S16[k], (ta - tn) / 10.0, tn / 40.0, ok ? (X - b->x) / 200 : 0, ok ? (FW - X) / 300 : 0, ok ? s * Y / 200 : 0, ok ? murn : 0, ((b->x - me->x) * ux + (b->y - me->y) * uy) / d, (ta - tm) / 10.0, but }; for (int i = 0; i < NC; i++) u->C[k][i] = (R)borne(v[i], 5); }
static void lancers(const Partie *J, int p, Vue *u) { u->nk = NK; for (int k = 0; k < NK; k++) elan(J, p, C16[k], u->s * S16[k], u->s, k, u); }
static void vue(const Partie *J, int p, Vue *u, int marges) { memset(u, 0, sizeof *u); const Bl *b = &J->b; const double s = b->y < 0 ? -1 : 1, by = s * b->y, X = A(p).x, Y = s * A(p).y; const Jr *me = &A(p); u->s = s; double an[7];
  annonce(J, p, p, s, an); const double S[NS] = { (FW - X) / 300, Y / 200, me->vx / 3, s * me->vy / 3, me->lock ? 1 : 0, (b->x - X) / 200, (by - Y) / 200, HYP(b->x - X, by - Y) / 200, b->vx / 3, s * b->vy / 3, (FW - b->x) / 300, by / 200, J->c == p, an[0], an[1], an[2], an[3], an[4], an[5], an[6], libre_(J, 0, b->x, b->y, me->x, me->y), libre_(J, 1, me->x, me->y, FW, 0) }; for (int k = 0; k < NS; k++) u->S[k] = (R)borne(S[k], 5);
  if (marges) { u->S[NS0] = (R)borne(marge(J, me->x, me->y), 5); for (int k = 0; k < 8; k++) u->S[NS0 + 1 + k] = (R)borne(marge(J, mx(-FW + 30, mn(FW - 30, me->x + C8[k] * 100)), mx(-FH + 30, mn(FH - 30, me->y + s * S8[k] * 100))), 5); for (int k = 0; k < 3; k++) u->S[NS0 + 9 + k] = (R)borne(marge(J, FW, s * (k - 1) * 60), 5);
    if (marges > 1) { double d = HYP(b->x - me->x, b->y - me->y); if (d == 0) d = 1; const double vx = b->vx + (b->x - me->x) / d * FRAPPE, vy = b->vy + (b->y - me->y) / d * FRAPPE; const int a = J->NA, z = J->NA + J->ND; u->S[NS0 + 12] = (R)borne((premier(J, a, z, b->vx, b->vy) - premier(J, 0, a - 1, b->vx, b->vy)) / 10.0, 5); u->S[NS0 + 13] = J->c == p ? (R)borne((premier(J, a, z, vx, vy) - premier(J, 0, a - 1, vx, vy)) / 10.0, 5) : 0; } }
  for (int i = 0; i < J->NA; i++) if (i != p) { const Jr *q = &A(i); const double qy = s * q->y; annonce(J, i, p, s, an); const double T[NT] = { (q->x - X) / 200, (qy - Y) / 200, HYP(q->x - X, qy - Y) / 200, q->vx / 3, s * q->vy / 3, (FW - q->x) / 300, qy / 200, (q->x - b->x) / 200, (qy - by) / 200, HYP(q->x - b->x, qy - by) / 200, J->c == i, an[0], an[1], an[2], an[3], an[4], an[5], an[6], libre_(J, 0, b->x, b->y, q->x, q->y), libre_(J, 1, q->x, q->y, FW, 0) }; for (int k = 0; k < NT; k++) u->T[u->nt][k] = (R)borne(T[k], 5); if (marges) u->T[u->nt][NT0] = (R)borne(marge(J, q->x, q->y), 5); u->ids[u->nt++] = i; }
  for (int i = -1; i < J->ND; i++) { const Jr *q = &Q(i); const double qy = s * q->y; const double O[NO] = { (q->x - X) / 200, (qy - Y) / 200, HYP(q->x - X, qy - Y) / 200, q->vx / 3, s * q->vy / 3, (FW - q->x) / 300, qy / 200, (q->x - b->x) / 200, (qy - by) / 200, HYP(q->x - b->x, qy - by) / 200, i < 0, (FW - q->x) / 300 - (FW - b->x) / 300, J->ND / 5.0 }; for (int k = 0; k < NO; k++) u->O[u->no][k] = (R)borne(O[k], 5); u->no++; } }
/* la même chose pour un défenseur appris (vueQ dans js/equipe-jeu.js) */
static void annonceq(const Partie *J, int i, int p, double s, double *o) { const Dit *a = &J->ditq[i]; memset(o, 0, 56); if (a->geste == RIEN || (J->muetq && i != p)) return; double dx = 0, dy = 0; if (a->geste == PRENDRE || a->geste == FRAPPER) { dx = J->b.x - Q(i).x; dy = J->b.y - Q(i).y; } else if (a->d >= 0) { dx = C8[a->d]; dy = S8[a->d]; } double l = HYP(dx, dy); if (l == 0) l = 1; o[1] = a->geste == FRAPPER; o[2] = a->geste == PRENDRE || a->geste == FRAPPER; o[3] = 1; o[4] = dx / l; o[5] = s * dy / l; }
static double ecran(const Jr *q, double ax, double ay, double cx, double cy) { const double ux = cx - ax, uy = cy - ay, l2 = ux * ux + uy * uy + 1e-6, t = mx(0, mn(1, ((q->x - ax) * ux + (q->y - ay) * uy) / l2)); return mn(HYP(q->x - ax - t * ux, q->y - ay - t * uy), 300) / 100; }
static void vueq(const Partie *J, int p, Vue *u) { memset(u, 0, sizeof *u); const Bl *b = &J->b; const double s = b->y < 0 ? -1 : 1, by = s * b->y, X = Q(p).x, Y = s * Q(p).y; const Jr *me = &Q(p); u->s = s; double an[7];
  annonceq(J, p, p, s, an); const double S[NS] = { (FW - X) / 300, Y / 200, me->vx / 3, s * me->vy / 3, (FW - GK.x) / 100, (b->x - X) / 200, (by - Y) / 200, HYP(b->x - X, by - Y) / 200, b->vx / 3, s * b->vy / 3, (FW - b->x) / 300, by / 200, J->c >= 0, an[0], an[1], an[2], an[3], an[4], an[5], an[6], ecran(me, b->x, b->y, FW, 0), s * GK.y / 90 }; for (int k = 0; k < NS; k++) u->S[k] = (R)borne(S[k], 5);
  for (int i = 0; i < J->ND; i++) if (i != p) { const Jr *q = &Q(i); const double qy = s * q->y; annonceq(J, i, p, s, an); const double T[NT] = { (q->x - X) / 200, (qy - Y) / 200, HYP(q->x - X, qy - Y) / 200, q->vx / 3, s * q->vy / 3, (FW - q->x) / 300, qy / 200, (q->x - b->x) / 200, (qy - by) / 200, HYP(q->x - b->x, qy - by) / 200, 0, an[0], an[1], an[2], an[3], an[4], an[5], an[6], ecran(q, b->x, b->y, FW, 0), J->ND / 5.0 }; for (int k = 0; k < NT; k++) u->T[u->nt][k] = (R)borne(T[k], 5); u->ids[u->nt++] = i; }
  for (int i = 0; i < J->NA; i++) { const Jr *q = &A(i); const double qy = s * q->y; const double O[NO] = { (q->x - X) / 200, (qy - Y) / 200, HYP(q->x - X, qy - Y) / 200, q->vx / 3, s * q->vy / 3, (FW - q->x) / 300, qy / 200, (q->x - b->x) / 200, (qy - by) / 200, HYP(q->x - b->x, qy - by) / 200, J->c == i, ecran(me, b->x, b->y, q->x, q->y), J->NA / 5.0 }; for (int k = 0; k < NO; k++) u->O[u->no][k] = (R)borne(O[k], 5); u->no++; } }
static int preferences(const Equipe *E, const Vue *u, int porteur, double *z) { const Tronc *N = !porteur && E->deux ? &E->sa : &E->av; const int D1 = E->D1, D2 = E->D2, ns = E->ns; TAMPON(a, 512); TAMPON(x, 512); TAMPON(h, 512); TAMPON(o, 64); R t[MT][HAUT8(256)] __attribute__((aligned(64))); memset(t, 0, sizeof t); memcpy(x, u->S, sizeof(R) * ns);
  for (int i = 0; i < u->nt; i++) { av(&N->t1, u->T[i], a, TANH); av(&N->t2, a, t[i], TANH); for (int k = 0; k < D1; k++) if (i == 0 || t[i][k] > x[ns + k]) x[ns + k] = t[i][k]; }
  { TAMPON(e, 256); for (int i = 0; i < u->no; i++) { av(&N->o1, u->O[i], a, TANH); av(&N->o2, a, e, TANH); for (int k = 0; k < D1; k++) if (i == 0 || e[k] > x[ns + D1 + k]) x[ns + D1 + k] = e[k]; } }
  av(&N->h1, x, a, TANH); av(&N->h2, a, h, TANH); if (!porteur) { av(&E->sans, h, o, LIN); for (int k = 0; k < E->so; k++) z[k] = o[k]; return E->so; }
  av(&E->port, h, o, LIN); const double frapper = o[9]; for (int k = 0; k < 9; k++) z[k] = o[k]; for (int i = 0; i < u->nt; i++) { memcpy(x, h, sizeof(R) * D2); memcpy(x + D2, t[i], sizeof(R) * D1); av(&E->p1, x, a, TANH); av(&E->p2, a, o, LIN); z[9 + 2 * i] = o[0]; z[10 + 2 * i] = o[1]; } if (E->np > 9) z[9 + 2 * u->nt] = frapper; if (!E->lance) return E->np + 2 * u->nt;
  { TAMPON(l, 64); TAMPON(e, 64); TAMPON(r, 8); av(&E->l1, h, l, LIN); for (int k = 0; k < NK; k++) { av(&E->l2, u->C[k], e, LIN); tanh_somme(l, e, 64); av(&E->l3, e, r, LIN); z[10 + 2 * u->nt + k] = r[0]; } } return 10 + 2 * u->nt + NK; }
static Dit dit(const Partie *J, int p, const Vue *u, int k) { Dit n = { COURIR, -1, 0, -1, 0, 0 }; const int j = k > 0 && k < 9 ? (u->s < 0 ? (8 - (k - 1)) % 8 : k - 1) : -1; if (J->c != p) { if (k == 9) n.geste = PRENDRE; else n.d = j; return n; } if (k == 0) { n.geste = FINIR; return n; }
  if (k < 9) { n.geste = CONDUIRE; n.d = j; n.Bx = mx(-FW + 30, mn(FW - 30, J->b.x + C8[j] * 150)); n.By = mx(-FH + 30, mn(FH - 30, J->b.y + S8[j] * 150)); return n; } if (k == 9 + 2 * u->nt) { n.geste = FRAPPER; return n; } if (k > 9 + 2 * u->nt) { const int i = k - 10 - 2 * u->nt; n.geste = LANCER; n.d = u->s < 0 ? (NK - i) % NK : i; n.a = u->qui[i]; n.Bx = J->b.x + C16[n.d] * 400; n.By = J->b.y + S16[n.d] * 400; return n; } n.geste = PASSER; n.a = u->ids[(k - 9) >> 1]; n.w = 1 + ((k - 9) & 1); return n; }

/* mémoire d'une partie : les choix de chaque joueur, à la suite */
typedef struct { const Equipe *E, *D; int ta, td, ga, gd; const int *carte; double dedit; const Reglages *c; Alea r; int n[MAXL]; float (*L[MAXL])[LONG]; int garde, trop, num; const int *impose; int rang, note[MAXA]; Vue *garde_vue; double laisse, offre; int64_t tenu, chez, sol, solv; } Memoire;   /* laisse : coût de « aller au ballon » pendant qu'un coéquipier l'a au pied ou l'attend (27 décembre) ; tenu, chez : combien de choix à ce moment-là, et combien y vont */   /* E, D : réseaux de l'attaque et de la défense ; ta, td : choix tirés au hasard ; ga, gd : choix gardés ; carte : en match, le joueur réel derrière chaque rôle ; impose : choix forcés de la prochaine décision, dans l'ordre où les joueurs choisissent (−1 : le réseau) */
/* p : l'attaquant p, ou MAXA + i pour le défenseur i */
static Memoire memoire(const Equipe *E, const Reglages *c) { Memoire M; memset(&M, 0, sizeof M); M.E = E; M.D = c->D; M.c = c; M.ta = c->tirage; M.td = c->tirageq; M.ga = c->garde < 2; M.gd = c->garde > 0; M.dedit = c->dedit; M.laisse = c->laisse; M.offre = c->offre; return M; }
static int choisit(Memoire *M, const Partie *J, int p, const Vue *u) { double z[10 + 2 * MT + NK + 6]; const int def = p >= MAXA, garde = M->garde && (def ? M->gd : M->ga), li = M->carte ? M->carte[p] : p, n = preferences(def ? M->D : M->E, u, !def && J->c == p, z); int k = 0; if (!def && M->impose && M->impose[M->rang] >= 0) k = M->impose[M->rang]; else if (!(def ? M->td : M->ta)) { for (int i = 1; i < n; i++) if (z[i] > z[k]) k = i; } else { double m = -1e9, som = 0, e[48]; for (int i = 0; i < n; i++) if (z[i] > m) m = z[i]; for (int i = 0; i < n; i++) { e[i] = exp(z[i] - m); som += e[i]; } double q = alea(&M->r) * som; while (k < n - 1 && (q -= e[k]) > 0) k++; }
  if (def && M->c && M->c->rate > 0 && alea(&M->r) < M->c->rate) k = (int)(alea(&M->r) * n);   /* handicap de la défense à l'entraînement : un choix au hasard de temps en temps */
  if (!def && M->garde_vue) { M->note[M->rang] = k; M->garde_vue[M->rang] = *u; }
  if (garde) { if (M->n[li] >= MAXLIG) { M->trop = 1; return k; } float *v = M->L[li][M->n[li]++]; memset(v, 0, sizeof(float) * LONG); v[0] = def ? 2 : J->c == p; v[1] = !def && J->c == p && k >= 9 + 2 * u->nt ? K_FRAPPER + k - 9 - 2 * u->nt : (float)k;   /* rôle : 1 avec le ballon, 0 sans, 2 en défense */ for (int i = 0; i < NS; i++) v[2 + i] = (float)u->S[i]; for (int j = 0; j < u->nt; j++) for (int i = 0; i < NT; i++) v[2 + NS + j * NT + i] = (float)u->T[j][i]; for (int j = 0; j < u->no; j++) for (int i = 0; i < NO; i++) v[2 + NS + MT * NT + j * NO + i] = (float)u->O[j][i]; v[FIXE] = (float)u->nt; v[FIXE + 1] = (float)u->no; v[FIXE + 4] = (float)li; v[FIXE + 5] = (float)J->t; v[FIXE + 6] = (float)M->num; if (u->nk) for (int j = 0; j < NK; j++) for (int i = 0; i < NC; i++) v[FIXE + 7 + j * NC + i] = (float)u->C[j][i]; }
  return k; }
static void decide(Partie *J, Memoire *M) { int L[MAXA], n = 0; double D[MAXA]; for (int i = 0; i < J->NA; i++) if (i != J->c && i != J->gk) { const double d = HYP(A(i).x - J->b.x, A(i).y - J->b.y); int k = n++; while (k > 0 && D[k - 1] > d) { D[k] = D[k - 1]; L[k] = L[k - 1]; k--; } D[k] = d; L[k] = i; }
  for (int q = J->c < 0 ? 0 : -1; q < n; q++) { const int p = q < 0 ? J->c : L[q]; M->rang = J->c < 0 ? q : q + 1; Vue u; vue(J, p, &u, M->E->ns > NS0 + 12 ? 2 : M->E->ns > NS0); if (p == J->c && M->E->lance) lancers(J, p, &u); const Dit v = J->dit[p], w = dit(J, p, &u, choisit(M, J, p, &u)); if (p != J->c) { if (J->c >= 0 && (J->attend || HYP(J->b.x - A(J->c).x, J->b.y - A(J->c).y) < 40)) { M->tenu++; if (!J->attend && p != J->gk) { int sure = 0; const double f = M->offre != 0 || !M->garde ? offre(J, p, &sure) : 0; M->sol++; M->solv += sure; if (M->offre != 0 && M->garde && M->ga) M->L[M->carte ? M->carte[p] : p][M->n[M->carte ? M->carte[p] : p] - 1][FIXE + 2] += (float)(M->offre * f); } if (w.geste == PRENDRE) { M->chez++; if (M->laisse != 0 && M->garde && M->ga) { const int li = M->carte ? M->carte[p] : p; M->L[li][M->n[li] - 1][FIXE + 2] -= (float)M->laisse; } } }
      J->courses++; if (v.geste == COURIR && v.d >= 0 && w.geste == COURIR && w.d >= 0 && cos((v.d - w.d) * M_PI / 4) < -0.1) { J->demi++; const int li = M->carte ? M->carte[p] : p; if (M->garde && M->ga && M->dedit != 0) M->L[li][M->n[li] - 1][FIXE + 2] -= (float)M->dedit; } } J->dit[p] = w; } }

static void decideq(Partie *J, Memoire *M) { int L[MAXD]; double D[MAXD]; for (int i = 0; i < J->ND; i++) { const double d = HYP(Q(i).x - J->b.x, Q(i).y - J->b.y); int k = i; while (k > 0 && D[k - 1] > d) { D[k] = D[k - 1]; L[k] = L[k - 1]; k--; } D[k] = d; L[k] = i; }
  for (int q = 0; q < J->ND; q++) { const int p = L[q]; Vue u; vueq(J, p, &u); const Dit v = J->ditq[p]; const int k = choisit(M, J, MAXA + p, &u); Dit w = { k == 9 ? PRENDRE : k == 10 ? FRAPPER : COURIR, -1, 0, -1, 0, 0 }; if (k > 0 && k < 9) w.d = u.s < 0 ? (8 - (k - 1)) % 8 : k - 1; J->coursesq++;
    if (v.geste == COURIR && v.d >= 0 && w.geste == COURIR && w.d >= 0 && cos((v.d - w.d) * M_PI / 4) < -0.1) { J->demiq++; const int li = M->carte ? M->carte[MAXA + p] : MAXA + p; if (M->garde && M->gd && M->dedit != 0) M->L[li][M->n[li] - 1][FIXE + 2] -= (float)M->dedit; } J->ditq[p] = w; } }
static void tous(Partie *J, Memoire *M) { decide(J, M); if (J->app) decideq(J, M); }

static void retourne(const R *o, int sx, int sy, int sw, double *T) { double H = o[0], B = o[1], G = o[2], D = o[3], t; if (sw) { const double h = H, b = B; H = G; B = D; G = h; D = b; } if (sx < 0) { t = G; G = D; D = t; } if (sy < 0) { t = H; H = B; B = t; } T[0] = H; T[1] = B; T[2] = G; T[3] = D; T[4] = o[4]; }
static inline double m3(double x) { return x < 0 ? 0 : x > 300 ? 1 : x / 300; }
/* conduite (Q nul) ou passe (Q : le partenaire) */
static void vers_point(const Geste *g, const Bl *b, const Jr *p, double Bx, double By, const Jr *Q_, const Jr *def, double *T) { const double dx = Bx - b->x, dy = By - b->y; const int sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1; double v[10] = { sx * p->vx, sy * p->vy, sx * (b->x - p->x), sy * (b->y - p->y), sx * b->vx, sy * b->vy, sx * dx, sy * dy, Q_ ? sx * Q_->vx : 0, Q_ ? sy * Q_->vy : 0 };
  double w[4] = { sx > 0 ? FW - p->x : p->x + FW, sx > 0 ? p->x + FW : FW - p->x, sy > 0 ? FH - p->y : p->y + FH, sy > 0 ? p->y + FH : FH - p->y }, e[4] = { sx * (def->x - p->x), sy * (def->y - p->y), sx * def->vx, sy * def->vy }; const int sw = v[7] > v[6]; if (sw) { double t; for (int i = 0; i < 10; i += 2) { t = v[i]; v[i] = v[i + 1]; v[i + 1] = t; } t = w[0]; w[0] = w[2]; w[2] = t; t = w[1]; w[1] = w[3]; w[3] = t; t = e[0]; e[0] = e[1]; e[1] = t; t = e[2]; e[2] = e[3]; e[3] = t; }
  TAMPON(x, 32); TAMPON(o, 8); int n = 0; const double c = Q_ ? 4 : 3; x[n++] = (R)(v[0] / 3); x[n++] = (R)(v[1] / 3); x[n++] = (R)borne(v[2] / 30, 14); x[n++] = (R)borne(v[3] / 30, 14); x[n++] = (R)(v[4] / 3); x[n++] = (R)(v[5] / 3); x[n++] = (R)borne(v[6] / 150, c); x[n++] = (R)borne(v[7] / 150, c); if (Q_) { x[n++] = (R)(v[8] / 3); x[n++] = (R)(v[9] / 3); } for (int i = 0; i < 4; i++) x[n++] = (R)m3(w[i]); x[n++] = (R)borne(e[0] / 150, 3); x[n++] = (R)borne(e[1] / 150, 3); x[n++] = (R)(e[2] / 3); x[n++] = (R)(e[3] / 3); x[n++] = 1; x[n++] = p->lock ? 1 : 0;
  geste(g, x, o); retourne(o, sx, sy, sw, T); }
static void finition(const Bl *b, const Jr *p, const Jr *g, const Jr *q, double *T) { const int sy = b->y < 0 ? -1 : 1; const double bx = b->x - p->x, by = sy * (b->y - p->y); double l = HYP(bx, by); if (l == 0) l = 1; const double ux = bx / l, uy = by / l, db = FW - b->x, hit = ux > 0.05 ? borne((sy * b->y + db * uy / ux) / GY, 3) : 3 * (uy < 0 ? -1 : 1);
  const double v[27] = { p->vx / 3, sy * p->vy / 3, borne(bx / 30, 14), borne(by / 30, 14), b->vx / 3, sy * b->vy / 3, borne(db / 200, 5), sy * b->y / GY, borne((g->x - b->x) / 100, 5), borne(sy * (g->y - b->y) / 100, 5), borne((FW - g->x) / 70, 3), borne(sy * g->y / GY, 3), g->vx / 3, sy * g->vy / 3, borne((FW - p->x) / 200, 2), borne((FH - sy * p->y) / 200, 2), borne((FH + sy * p->y) / 200, 2), ux, uy, hit, p->lock ? 1 : 0, 1, borne((q->x - b->x) / 100, 5), borne(sy * (q->y - b->y) / 100, 5), q->vx / 3, sy * q->vy / 3, 1 };
  TAMPON(x, 32); TAMPON(o, 8); for (int i = 0; i < 27; i++) x[i] = (R)v[i]; geste(&GESTES[G_FINITION], x, o); T[0] = sy < 0 ? o[1] : o[0]; T[1] = sy < 0 ? o[0] : o[1]; T[2] = o[2]; T[3] = o[3]; T[4] = o[4]; }
static void court(const Jr *q, int d, double *T) { memset(T, 0, 40); if (d < 0 || (q->x > FW - 45 && C8[d] > 1e-6) || (fabs(q->y) > FH - 30 && (q->y < 0 ? -1 : 1) * S8[d] > 1e-6)) return; touches4(C8[d], S8[d], T); }
static inline double dist(const Bl *b, const Jr *q) { return HYP(b->x - q->x, b->y - q->y); }
static void defenseur(const Partie *J, int i, double *T) { const Jr *q = &Q(i); const Bl *b = &J->b; if (J->style[i] == S_FONCE || dist(b, q) < J->rayon) { fonce(b, q, J->force, T); return; } if (J->style[i] == S_RECULE) { double l = HYP(FW - b->x, b->y); if (l == 0) l = 1; const double e = mn(J->recul, l / 2); vers(q, b->x + (FW - b->x) / l * e, b->y - b->y / l * e, J->force, T); return; }
  int p1 = -1, p2 = -1; double d1 = 1e18, d2 = 1e18; for (int k = 0; k < J->NA; k++) { const double d = dist(b, &A(k)); if (d < d1) { d2 = d1; p2 = p1; d1 = d; p1 = k; } else if (d < d2) { d2 = d; p2 = k; } } vers(q, b->x + (A(p2).x - b->x) * J->part, b->y + (A(p2).y - b->y) * J->part, J->force, T); }
static void gardien_gauche(const Bl *b, const Jr *g, double *T) { const Bl B = { -b->x, b->y, -b->vx, b->vy }; Jr G = *g; G.x = -g->x; G.vx = -g->vx; gardien(&B, &G, T); const double t = T[2]; T[2] = T[3]; T[3] = t; }
/* frapper tout de suite, droit devant ; trop loin, il va au ballon (frappe dans js/equipe-jeu.js) */
static void frappe_ici(const Bl *b, const Jr *z, double *T) { const double dx = b->x - z->x, dy = b->y - z->y, d = HYP(dx, dy); if (d - PR - BR >= KDIST) { fonce(b, z, 1, T); return; } touches4(dx / d, dy / d, T); T[4] = z->lock ? 0 : 1; }
/* lancer dans la direction (ux, uy) : geste écrit, neuf réglages trouvés par recherche (lancer_regle.py) ; lance_ici dans js/equipe-jeu.js.
   Se placer derrière le ballon en le contournant sans le toucher, puis frapper à pleine force dès que le ballon partirait dans la bonne direction, à la tolérance près ; la tolérance s'élargit quand un adversaire approche */
static double PL[9] = { 27.5, 90, 4, 0.2, 1, 12, 25, 45, 98 };   /* rayon du contour (px), avance au plus sur le cercle (degrés), anticipation (images), raideur, freinage, tolérance sans pression, sous pression (degrés), distance de pression (px), au-delà de cette distance du ballon : y aller tout droit */
void jeu_reglages_lancer(const double *p) { memcpy(PL, p, sizeof PL); }
static void lance_ici(const Bl *b, const Jr *p, const Jr *q, double ux, double uy, double *T) { const double dx = b->x - p->x, dy = b->y - p->y; double d = HYP(dx, dy); if (d == 0) d = 1; if (d > PL[8]) { fonce(b, p, 1, T); return; } const double nx = dx / d, ny = dy / d, vx = b->vx + nx * FRAPPE, vy = b->vy + ny * FRAPPE; double v = HYP(vx, vy); if (v == 0) v = 1;
  const double tol = (dist(b, q) < PL[7] ? PL[6] : PL[5]) * M_PI / 180; const int k = d - PR - BR < KDIST && (vx * ux + vy * uy) / v > cos(tol);
  const double c = mx(-1, mn(1, nx * ux + ny * uy)), ec = acos(c), sg = nx * uy - ny * ux >= 0 ? 1 : -1, a = sg * mn(ec, PL[1] * M_PI / 180), ca = cos(a), sa = sin(a), rx = -(nx * ca - ny * sa), ry = -(nx * sa + ny * ca);   /* du ballon vers la place visée : la direction actuelle, tournée vers l'arrière du lancer */
  const double X = PL[3] * (b->x + b->vx * PL[2] + rx * PL[0] - p->x) - PL[4] * (p->vx - b->vx), Y = PL[3] * (b->y + b->vy * PL[2] + ry * PL[0] - p->y) - PL[4] * (p->vy - b->vy), l = HYP(X, Y), z = l > 1 ? 1 / l : 1; touches4(X * z, Y * z, T); T[4] = k && !p->lock ? 1 : 0; }
/* les touches de chacun, les choix étant faits (commandes dans js/equipe-jeu.js) */
static void commandes(const Partie *J, double T[][5]) { const int c = J->c >= 0 || !J->libre ? J->c : -1; const Bl *b = &J->b; const Dit o = c < 0 ? (Dit){ RIEN, -1, 0, -1, 0, 0 } : J->dit[c]; int iq = 0; for (int i = 1; i < J->ND; i++) if (dist(b, &Q(i)) < dist(b, &Q(iq))) iq = i; const Jr *q = &Q(iq);
  if (c >= 0) { const Jr *me = &A(c); if (o.geste == PASSER) vers_point(&GESTES[o.w == 2 ? G_PRESSION : G_PASSE], b, me, A(o.a).x, A(o.a).y, &A(o.a), q, T[c]); else if (o.geste == FINIR) finition(b, me, &GK, q, T[c]); else if (o.geste == FRAPPER) frappe_ici(b, me, T[c]); else if (o.geste == LANCER) { static const Jr repos = { 0 }; if (GESTES[G_LANCER].L) vers_point(&GESTES[G_LANCER], b, me, o.Bx, o.By, &repos, q, T[c]); else lance_ici(b, me, q, C16[o.d], S16[o.d], T[c]); } else vers_point(&GESTES[G_CONDUITE], b, me, o.Bx, o.By, NULL, q, T[c]); }
  for (int i = 0; i < J->NA; i++) if (i != c) { if (i == J->gk) gardien_gauche(b, &A(i), T[i]); else if (J->dit[i].geste == PRENDRE) fonce(b, &A(i), 1, T[i]); else court(&A(i), J->dit[i].geste == COURIR ? J->dit[i].d : -1, T[i]); }
  gardien(b, &GK, T[J->NA]); for (int i = 0; i < J->ND; i++) { if (!J->app) defenseur(J, i, T[J->NA + 1 + i]); else { double *z = T[J->NA + 1 + i]; if (J->ditq[i].geste == PRENDRE) fonce(b, &Q(i), 1, z); else if (J->ditq[i].geste == FRAPPER) frappe_ici(b, &Q(i), z); else court(&Q(i), J->ditq[i].d, z); if (J->vite < 1) for (int k = 0; k < 4; k++) z[k] *= J->vite; } } }
/* ballon libre : qui est le porteur après cette image ? (porteur dans js/equipe-jeu.js) */
static int porteur(Partie *J, int n, const Dit *o) { const int c = J->c; const double l = c >= 0 ? dist(&J->b, &A(c)) : 1e9;
  if (n >= 0 && (c < 0 || l > 40)) { if (n != J->de && (c < 0 || J->attend || o->geste == PASSER)) J->passes++; J->c = n; J->vers = J->de = -1; J->attend = 0; return 1; }
  if (c < 0) return 0; if (J->attend) { if (l <= LIM) { J->passes++; J->attend = 0; J->de = -1; return 1; } if (J->t < J->attend) return 0; J->attend = 0; J->c = J->vers = -1; return 1; }
  if (o->geste == PASSER && l > 40) { J->de = c; if (J->avance) { J->c = o->a; J->attend = J->t + 120; } else { J->vers = o->a; J->c = -1; } return 1; }
  if (l > (o->geste == FRAPPER || o->geste == LANCER ? 40 : 100)) { J->de = c; J->vers = o->geste == LANCER ? o->a : -1; J->c = -1; return 1; } return 0; }
/* une image, les choix étant faits ; renvoie 1 si le ballon change de main : il faut choisir à nouveau */
static int image(Partie *J) { const int c = J->c >= 0 || !J->libre ? J->c : -1; int change = 0; Bl *b = &J->b; const Dit o = c < 0 ? (Dit){ RIEN, -1, 0, -1, 0, 0 } : J->dit[c]; double T[MAXA + 1 + MAXD][5]; commandes(J, T);
  const int but = etape(J->P, J->NA + 1 + J->ND, b, T);
  int pris = 0; for (int i = 0; i < J->ND; i++) if (dist(b, &Q(i)) <= LIM) pris = 1; J->r = but ? but : dist(b, &GK) <= LIM || pris ? -1 : 0; if (J->r < 0) J->par = but ? 3 : pris ? 1 : 2;
  J->nch = 0; for (int i = 0; i < J->NA; i++) for (int j = i + 1; j < J->NA; j++) { const int x = HYP(A(i).x - A(j).x, A(i).y - A(j).y) < 2 * PR + 3; if (x && !J->colles[i][j]) { J->contacts++; J->ch[J->nch++] = i; J->ch[J->nch++] = j; } J->colles[i][j] = (char)x; }
  J->nchq = 0; if (J->app) for (int i = 0; i < J->ND; i++) for (int j = i + 1; j < J->ND; j++) { const int x = HYP(Q(i).x - Q(j).x, Q(i).y - Q(j).y) < 2 * PR + 3; if (x && !J->collesq[i][j]) { J->contactsq++; J->chq[J->nchq++] = i; J->chq[J->nchq++] = j; } J->collesq[i][j] = (char)x; }
  if (!J->r) { int n = -1; for (int i = 0; i < J->NA && n < 0; i++) if (i != c && dist(b, &A(i)) <= LIM) n = i; const double l = c >= 0 ? dist(b, &A(c)) : 1e9;
    if (J->libre) change = porteur(J, n, &o);
    else if (l > 40 && n >= 0) { J->c = n; if (o.geste == PASSER) J->passes++; change = 1; } }
  return change; }
static void fin_image(Partie *J) { J->t++; if (!J->r && J->t >= 900) J->r = 2; }
/* les choix du moment, chaque camp à son rythme ; renvoie 1 si l'attaque choisit */
static int rythme(Partie *J, Memoire *M) { const int a = J->t % J->pas == 0; if (a) decide(J, M); if (J->app && J->t % J->pasq == 0) decideq(J, M); return a; }
static void pas(Partie *J, Memoire *M) { rythme(J, M); if (image(J)) tous(J, M); fin_image(J); }

/* joue les parties g0 à g0 + n − 1. out : les choix (une ligne de LONG nombres chacun), ou NULL. Renvoie le nombre de lignes, −1 s'il n'y a plus de place */
int64_t jeu_joue(const Equipe *E, const Reglages *c, int64_t g0, int n, float *out, int64_t max, Bilan *B) { prepare(); Memoire M = memoire(E, c); M.r = mul(g0 * 7 + 3); M.garde = out != NULL; if (out) for (int i = 0; i < MAXL; i++) M.L[i] = malloc(sizeof(float) * LONG * MAXLIG); int64_t nl = 0; memset(B, 0, sizeof *B);
  for (int k = 0; k < n; k++) { Partie J; partie(&J, g0 + k, c); memset(M.n, 0, sizeof M.n); M.num = k; while (!J.r) { pas(&J, &M); if (out && c->choc != 0) { if (c->garde < 2) for (int i = 0; i < J.nch; i++) M.L[J.ch[i]][M.n[J.ch[i]] - 1][FIXE + 2] -= (float)c->choc; if (c->garde > 0) for (int i = 0; i < J.nchq; i++) { const int p = MAXA + J.chq[i]; M.L[p][M.n[p] - 1][FIXE + 2] -= (float)c->choc; } } }
    B->parties++; B->passes += J.passes; B->demi += J.demi; B->courses += J.courses; B->contacts += J.contacts; if (J.contacts) B->avecContact++; if (J.r == 1) { B->buts++; B->img += J.t; if (J.passes) B->avecPasse++; } else if (J.r == 2) B->temps++; else { B->perdus++; if (J.par == 2) B->arrets++; }
    B->coursesq += J.coursesq; B->demiq += J.demiq; B->contactsq += J.contactsq; if (J.contactsq) B->avecContactq++;
    if (out) for (int p = 0; p < MAXL; p++) { if (!M.n[p]) continue; if (nl + M.n[p] > max) { nl = -1; goto fin; } float *z = M.L[p][M.n[p] - 1]; z[FIXE + 2] += p >= MAXA ? (J.r == 1 ? (float)(J.t / 1500.0 - 1) : J.r == -1 ? (float)c->gagne : 0) : J.r == 1 ? (float)(1 - J.t / 1500.0) : 0; z[FIXE + 3] = 1; memcpy(out + nl * LONG, M.L[p], sizeof(float) * LONG * M.n[p]); nl += M.n[p]; } }
fin: B->lignes = nl; B->trop = M.trop; if (out) for (int i = 0; i < MAXL; i++) free(M.L[i]); return nl; }
/* plafond (« professeur ») : à chaque décision, la suite est simulée jusqu'au bout avec le réseau ; si elle ne marque pas, chaque option de chaque joueur est essayée (le porteur d'abord) et la première qui marque le plus tôt est suivie.
   Il connaît donc d'avance ce que feront les défenseurs : c'est une borne de ce que permettent les gestes, pas un joueur. */
static double suite(Partie K, Memoire *M, const int *impose, int debut) { M->impose = impose; decide(&K, M); M->impose = NULL; if (K.app) decideq(&K, M); if (debut && image(&K)) tous(&K, M); fin_image(&K); while (!K.r) pas(&K, M); return K.r == 1 ? 1 - K.t / 1500.0 : 0; }
static void decide_prof(Partie *J, Memoire *M, int debut, int *acquis, int64_t *essais) { int F[MAXA]; for (int i = 0; i < MAXA; i++) F[i] = -1; if (!*acquis) { ++*essais; if (suite(*J, M, F, debut) > 0) *acquis = 1; }
  if (!*acquis) for (int q = 0; q < J->NA && !*acquis; q++) { const int porteur = J->c >= 0 && q == 0, n = porteur ? M->E->np + 2 * (J->NA - 1) + (M->E->lance ? NK : 0) : M->E->so; double m = 0; int km = -1; for (int k = 0; k < n; k++) { F[q] = k; ++*essais; const double v = suite(*J, M, F, debut); if (v > m) { m = v; km = k; } } F[q] = km; if (km >= 0) *acquis = 1; }
  M->impose = F; decide(J, M); M->impose = NULL; if (J->app) decideq(J, M); }
int64_t jeu_prof(const Equipe *E, const Reglages *c, int64_t g0, int n, Bilan *B) { prepare(); Memoire M = memoire(E, c); memset(B, 0, sizeof *B); int64_t essais = 0;
  for (int k = 0; k < n; k++) { Partie J; partie(&J, g0 + k, c); int acquis = 0; while (!J.r) { if (J.t % J.pas == 0) decide_prof(&J, &M, 1, &acquis, &essais); if (image(&J)) decide_prof(&J, &M, 0, &acquis, &essais); fin_image(&J); }
    B->parties++; B->passes += J.passes; B->demi += J.demi; B->courses += J.courses; B->contacts += J.contacts; if (J.contacts) B->avecContact++; if (J.r == 1) { B->buts++; B->img += J.t; if (J.passes) B->avecPasse++; } else if (J.r == 2) B->temps++; else { B->perdus++; if (J.par == 2) B->arrets++; } }
  return essais; }
/* plafond honnête : chaque option est jugée sur m suites où tout est légèrement décalé (sigma en px, vitesses, réglages des défenseurs) : seules comptent les options qui marchent en moyenne, pas celles qui tombent juste par chance.
   q, si non nul, reçoit la valeur moyenne de chaque option (pour apprendre), dans l'ordre des choix. */
static void secoue(Partie *K, Alea *a, double sigma, const Reglages *c) { Bl *b = &K->b; b->x += (alea(a) * 2 - 1) * sigma; b->y += (alea(a) * 2 - 1) * sigma; b->vx += (alea(a) * 2 - 1) * sigma / 40; b->vy += (alea(a) * 2 - 1) * sigma / 40; for (int i = 0; i < K->NA + 1 + K->ND; i++) { Jr *p = &K->P[i]; const double z = i < K->NA ? sigma / 2 : sigma * 2; p->x += (alea(a) * 2 - 1) * z; p->y += (alea(a) * 2 - 1) * z; p->vx += (alea(a) * 2 - 1) * z / 40; p->vy += (alea(a) * 2 - 1) * z / 40; }
  if (c->def == D_VARIE) { K->rayon = 45 + alea(a) * 65; K->recul = 50 + alea(a) * 110; K->part = 0.3 + alea(a) * 0.4; K->force = 0.8 + alea(a) * 0.2; } }
static double moyenne(const Partie *J, Memoire *M, const int *F, int debut, int m, double sigma, int64_t g) { double som = 0; for (int i = 0; i < m; i++) { Partie K = *J; Alea a = mul(g * 1009 + i); secoue(&K, &a, sigma, M->c); som += suite(K, M, F, debut); } return som / m; }
static void decide_juste(Partie *J, Memoire *M, int debut, int m, double sigma, int64_t g, int64_t *essais) { int F[MAXA]; for (int i = 0; i < MAXA; i++) F[i] = -1; double v0 = moyenne(J, M, F, debut, m, sigma, g); *essais += m; if (v0 < 0.62) for (int q = 0; q < J->NA; q++) { const int porteur = J->c >= 0 && q == 0, n = porteur ? M->E->np + 2 * (J->NA - 1) + (M->E->lance ? NK : 0) : M->E->so; int km = -1; for (int k = 0; k < n; k++) { F[q] = k; *essais += m; const double v = moyenne(J, M, F, debut, m, sigma, g); if (v > v0 + 0.01) { v0 = v; km = k; } } F[q] = km; }
  M->impose = F; decide(J, M); M->impose = NULL; if (J->app) decideq(J, M); }
int64_t jeu_juste(const Equipe *E, const Reglages *c, int64_t g0, int n, int m, double sigma, Bilan *B) { prepare(); Memoire M = memoire(E, c); memset(B, 0, sizeof *B); int64_t essais = 0;
  for (int k = 0; k < n; k++) { Partie J; partie(&J, g0 + k, c); while (!J.r) { const int64_t g = (g0 + k) * 2000 + 2 * J.t; if (J.t % J.pas == 0) decide_juste(&J, &M, 1, m, sigma, g, &essais); if (image(&J)) decide_juste(&J, &M, 0, m, sigma, g + 1, &essais); fin_image(&J); }
    B->parties++; B->passes += J.passes; B->demi += J.demi; B->courses += J.courses; B->contacts += J.contacts; if (J.contacts) B->avecContact++; if (J.r == 1) { B->buts++; B->img += J.t; if (J.passes) B->avecPasse++; } else if (J.r == 2) B->temps++; else { B->perdus++; if (J.par == 2) B->arrets++; } }
  return essais; }
/* L'avis du simulateur (27 décembre 2026) : l'équipe joue ses parties ; à une part de ses décisions, un joueur est tiré, et chacune de ses options est simulée m fois jusqu'au bout, tout légèrement décalé (les mêmes décalages pour toutes les options).
   Ceux qui ont choisi avant lui gardent leur choix ; tous les autres, puis la suite de la partie, jouent leur préféré. Une ligne : la ligne habituelle d'un choix (vue, option jouée), puis le nombre d'options, puis pour chacune la valeur moyenne sur les suites paires, puis sur les suites impaires (deux avis indépendants). */
#define NQ 36
#define LAV (LONG + 1 + 2 * NQ)
int jeu_long_avis(void) { return LAV; }
int64_t jeu_avis(const Equipe *E, const Reglages *c, int64_t g0, int n, int m, double sigma, double part, double porte, float *out, int64_t max, Bilan *B) { prepare(); Memoire M = memoire(E, c), S = memoire(E, c); M.r = mul(g0 * 7 + 3); S.ta = 0; Alea R_ = mul(g0 * 19 + 1); int64_t nl = 0; memset(B, 0, sizeof *B); Vue vu[MAXA]; M.garde_vue = vu;
  for (int k = 0; k < n; k++) { Partie J; partie(&J, g0 + k, c);
    while (!J.r) { int debut = 1, faire = J.t % J.pas == 0; for (;;) { if (faire) { const Partie A0 = J; tous(&J, &M); if (alea(&R_) < part) { const int q = A0.c >= 0 && alea(&R_) < porte ? 0 : (A0.c >= 0) + (int)(alea(&R_) * (A0.NA - (A0.c >= 0))), no = A0.c >= 0 && q == 0 ? E->np + 2 * (A0.NA - 1) : E->so; if (nl >= max) return -1; float *v = out + nl++ * LAV; memset(v, 0, sizeof(float) * LAV); const Vue *u = &vu[q];
            v[0] = A0.c >= 0 && q == 0; v[1] = (float)M.note[q]; for (int i = 0; i < NS; i++) v[2 + i] = (float)u->S[i]; for (int j = 0; j < u->nt; j++) for (int i = 0; i < NT; i++) v[2 + NS + j * NT + i] = (float)u->T[j][i]; for (int j = 0; j < u->no; j++) for (int i = 0; i < NO; i++) v[2 + NS + MT * NT + j * NO + i] = (float)u->O[j][i]; v[FIXE] = (float)u->nt; v[FIXE + 1] = (float)u->no; v[FIXE + 4] = (float)q; v[FIXE + 5] = (float)A0.t; v[FIXE + 6] = (float)k;
            int F[MAXA]; for (int i = 0; i < MAXA; i++) F[i] = i < q ? M.note[i] : -1; const int64_t g = (g0 + k) * 2000 + 2 * A0.t + !debut; v[LONG] = (float)no; for (int z = 0; z < no; z++) { F[q] = z; for (int i = 0; i < m; i++) { Partie K = A0; Alea a = mul(g * 1009 + i); S.r = mul(g * 31 + i); secoue(&K, &a, sigma, c); v[LONG + 1 + (i & 1) * NQ + z] += (float)(suite(K, &S, F, debut) / ((i & 1) ? m / 2 : m - m / 2)); } } } }
        if (!debut) break; debut = 0; faire = image(&J); if (!faire) break; }
      fin_image(&J); }
    B->parties++; B->passes += J.passes; if (J.r == 1) { B->buts++; B->img += J.t; } else if (J.r == 2) B->temps++; else B->perdus++; }
  B->lignes = nl; return nl; }
/* contrôle : positions image par image (ballon, attaquants, gardien, défenseurs), puis qui a le ballon et le résultat */
int jeu_trace(const Equipe *E, const Reglages *c, int64_t g, double *out, int max) { prepare(); Memoire M = memoire(E, c); M.r = mul(g * 7 + 3); Partie J; partie(&J, g, c); int n = 0; while (!J.r && n < max) { pas(&J, &M); double *o = out + n * 32; memset(o, 0, 256); o[0] = J.b.x; o[1] = J.b.y; for (int i = 0; i < J.NA + 1 + J.ND; i++) { o[2 + 2 * i] = J.P[i].x; o[3 + 2 * i] = J.P[i].y; } o[30] = J.c; o[31] = J.r; n++; } return n; }
int jeu_long(void) { return LONG; }
/* ---------- les gestes appris en situation ----------
   Une partie d'attaque contre défense ; chaque image où le porteur joue un geste donne une ligne : [geste, nombre d'entrées, entrées (32), touches tirées avant la sigmoïde (5), récompense, fin, essai, image, libre].
   Un essai = un geste choisi, tant que le porteur garde ce choix. Passe : 1 si le destinataire touche le ballon le premier (0,3 si c'est un autre partenaire). Finition : 1 si but. Conduite : l'avancée du ballon dans la direction choisie (1 pour 150 px), −1 si le ballon est perdu.
   La récompense d'une passe ou d'un tir arrive après le lâcher : elle est décotée (gam par image) et portée par la dernière image de l'essai. Fin : 1 si l'essai est jugé, 2 s'il est interrompu par un autre choix. */
#define LG 44
struct Bruit { double sig[5][5]; Alea r; float (*L)[LG]; int64_t n, max; int essai, t; };
static void bruite(Bruit *B, int q, int n, const R *x, R *o) { if (B->n >= B->max) { for (int k = 0; k < 5; k++) o[k] = 1 / (1 + exp(-o[k])); B->n++; return; } float *v = B->L[B->n++]; memset(v, 0, sizeof(float) * LG); v[0] = (float)q; v[1] = (float)n; for (int i = 0; i < n; i++) v[2 + i] = (float)x[i];
  for (int k = 0; k < 5; k++) { const double u = alea(&B->r), w = alea(&B->r), e = sqrt(-2 * log(u + 1e-12)) * cos(2 * M_PI * w), a = o[k] + B->sig[q][k] * e; v[34 + k] = (float)a; o[k] = (R)(1 / (1 + exp(-a))); } v[41] = (float)B->essai; v[42] = (float)B->t; }
typedef struct { int64_t parties, buts, perdus, essais[5], reussis[5], rates[5], coupes[5], images[5]; } BilanG;
typedef struct { int q, a, t; int64_t l; } Attente;
static inline int geste_de(const Dit *o) { return o->geste == LANCER ? G_LANCER : o->geste == FRAPPER ? G_CONDUITE : o->geste == PASSER ? (o->w == 2 ? G_PRESSION : G_PASSE) : o->geste == FINIR ? G_FINITION : G_CONDUITE; }
int64_t jeu_gestes(const Equipe *E, const Reglages *c, const double *sig, double gam, int64_t g0, int n, float *out, int64_t max, BilanG *B) { prepare(); Memoire M = memoire(E, c); M.r = mul(g0 * 7 + 3); Bruit T; memset(&T, 0, sizeof T); memcpy(T.sig, sig, sizeof T.sig); T.r = mul(g0 * 13 + 5); T.L = (float (*)[LG])out; T.max = max; memset(B, 0, sizeof *B);
#define JUGE(at, r_, z_) do { if ((at).l < max) { T.L[(at).l][39] += (float)((r_) * pow(gam, J.t - (at).t)); T.L[(at).l][40] = (z_); } if ((z_) == 1) { if ((r_) > 0.9) B->reussis[(at).q]++; else B->rates[(at).q]++; } else B->coupes[(at).q]++; } while (0)
  for (int k = 0; k < n; k++) { Partie J; partie(&J, g0 + k, c); int cle = -1; Attente cours = { -1, -1, 0, -1 }, vol = { -1, -1, 0, -1 };   /* cours : l'essai du porteur ; vol : une passe ou un tir parti, pas encore jugé */
    while (!J.r) { rythme(&J, &M); const int p = J.c; Dit o = { RIEN, -1, 0, -1, 0, 0 }; if (p >= 0) o = J.dit[p]; const int f = p < 0 ? -1 : p * 1000 + o.geste * 100 + (o.geste == PASSER ? o.a * 10 + o.w : o.geste == CONDUIRE ? o.d : 0);
      if (f != cle) { if (cours.l >= 0) JUGE(cours, 0, 2); cours.l = -1; cle = f; if (p >= 0) { cours.q = geste_de(&o); cours.a = o.a; T.essai++; B->essais[cours.q]++; } }
      const double bx = J.b.x, by = J.b.y; const int attendait = J.attend; T.t = J.t; BRUIT = &T; const int change = image(&J); BRUIT = NULL; if (p >= 0) { cours.l = T.n - 1; cours.t = J.t; B->images[cours.q]++; if (o.geste == CONDUIRE && !attendait && cours.l < max) T.L[cours.l][39] += (float)(((J.b.x - bx) * C8[o.d] + (J.b.y - by) * S8[o.d]) / 150); }
      if (J.r) { if (J.r == 1) { if (vol.l >= 0) JUGE(vol, vol.q == G_FINITION ? 1 : 0, vol.q == G_FINITION ? 1 : 2); if (cours.l >= 0) JUGE(cours, cours.q == G_FINITION ? 1 : 0, cours.q == G_FINITION ? 1 : 2); } else if (J.r == -1) { if (vol.l >= 0) JUGE(vol, 0, 1); if (cours.l >= 0) JUGE(cours, cours.q == G_CONDUITE ? -1 : 0, 1); } else { if (vol.l >= 0) JUGE(vol, 0, 2); if (cours.l >= 0) JUGE(cours, 0, 2); } cours.l = vol.l = -1; }
      else if (change) { const int nc = J.c;
        if (vol.l >= 0) { if (vol.q == G_FINITION) JUGE(vol, 0, 2); else if (nc == vol.a) JUGE(vol, 1, 1); else if (nc >= 0) JUGE(vol, 0.3, 1); else JUGE(vol, 0, 1); vol.l = -1; if (attendait && nc == p && cours.l >= 0) { tous(&J, &M); fin_image(&J); continue; } }   /* reçu par celui qui l'attendait : son essai continue, sauf s'il change d'avis */
        if (p >= 0 && cours.l >= 0 && !attendait) { if (o.geste == PASSER && J.de == p) { vol = cours; vol.a = o.a; } else if (o.geste == PASSER && nc >= 0 && nc != p) { if (nc == o.a) JUGE(cours, 1, 1); else JUGE(cours, 0.3, 1); } else if (o.geste == FINIR && nc < 0) { vol = cours; vol.a = -1; } else if (o.geste == CONDUIRE) JUGE(cours, nc < 0 ? -0.5 : 0, 1); else JUGE(cours, 0, 2); cours.l = -1; cle = -2; }
        tous(&J, &M); }
      fin_image(&J); if (J.r == 2) { if (vol.l >= 0) JUGE(vol, 0, 2); if (cours.l >= 0) JUGE(cours, 0, 2); } }
    B->parties++; if (J.r == 1) B->buts++; else if (J.r == -1) B->perdus++; }
#undef JUGE
  return T.n > max ? -1 : T.n; }
int jeu_long_geste(void) { return LG; }
/* ---------- le match (js/match-jeu.js) ---------- */
typedef struct { int n, duree, entier, muet, muetq, tire[2], garde[2]; double hasard, dedit, choc, acc, kick, but, vite; int avance[2]; double ouvert; int pas[2]; double calme, loin, laisse, offre; } ReglagesM;   /* calme : gain par seconde de l'équipe qui a le ballon au pied quand aucun adversaire n'est à moins de « loin » px (75 si 0) du ballon, perdu par l'autre */   /* entier : tout le match, avec engagements (mesure) ; sinon la partie s'arrête au premier but (entraînement) ; hasard : part des départs en plein jeu */
typedef struct { int64_t parties, images, buts[2], victoires[2], nuls, passes[2], pertes[2], contacts[2], possession, demi, courses, demiq, coursesq, lignes, trop, calme[2], melee, frappes[2], degage[2], lances[2]; int64_t tenu, chez, sol, solv; } BilanM;
typedef struct { Partie J; Jr P[MAXL]; Bl b; Alea r; int n, k, eq, t, neuf, carte[MAXA + MAXD], score[2], passes[2], pertes[2], contacts[2], demi, courses, demiq, coursesq, calme[2], melee, frappes[2], degage[2], lances[2]; } Match;
static void suit(Match *M) { Partie *J = &M->J; const double s = M->eq ? -1 : 1; J->b.x = s * M->b.x; J->b.y = M->b.y; J->b.vx = s * M->b.vx; J->b.vy = M->b.vy; const int k = M->k, a = M->eq * k, d = (1 - M->eq) * k; for (int i = 0; i < 2 * k; i++) { const Jr *p = &M->P[i < k ? a + i : i == k ? d + M->n : d + i - k - 1]; Jr *z = &J->P[i]; *z = *p; z->x = s * p->x; z->vx = s * p->vx; } }
static void vers_vue(Match *M, int c, const ReglagesM *R) { Partie *J = &M->J; const int t = J->t; memset(J, 0, sizeof *J); J->NA = M->k; J->ND = M->n; J->gk = M->n; J->libre = 1; J->muet = R->muet; J->muetq = R->muetq; J->app = 1; J->avance = R->avance[M->eq]; J->pas = R->pas[M->eq] > 0 ? R->pas[M->eq] : PAS; J->pasq = R->pas[1 - M->eq] > 0 ? R->pas[1 - M->eq] : PAS; J->vite = R->vite > 0 ? R->vite : 1; J->force = 1; J->vers = J->de = -1; J->c = c; J->t = t; for (int i = 0; i < MAXA; i++) { J->dit[i].geste = RIEN; J->dit[i].d = -1; } for (int i = 0; i < MAXD; i++) { J->ditq[i].geste = RIEN; J->ditq[i].d = -1; }
  for (int i = 0; i < M->k; i++) M->carte[i] = M->eq * M->k + i; for (int i = 0; i < M->n; i++) M->carte[MAXA + i] = (1 - M->eq) * M->k + i; M->neuf = 1; suit(M); }
static void pose(Match *M, int e, const Pt *L, double bx, double by, double vx, double vy, const ReglagesM *R) { const double s = e ? -1 : 1; const int k = M->k; for (int i = 0; i < 2 * k; i++) { Jr *p = &M->P[(e * k + i) % (2 * k)]; memset(p, 0, sizeof *p); p->x = s * L[i].x; p->y = L[i].y; p->acc = R->acc; p->kick = R->kick; } M->b = (Bl){ s * bx, by, s * vx, vy }; M->eq = e; vers_vue(M, 0, R); }
static void engage(Match *M, int e, const ReglagesM *R) { const int n = M->n; Pt L[MAXL]; L[0] = (Pt){ -25.5, 0 }; L[n + 1] = (Pt){ 170, 0 }; for (int i = 1; i < n; i++) { const int c = (i - 1) >> 1; const double y = (i % 2 ? -1 : 1) * (170 + 80 * c); double u = alea(&M->r), w = alea(&M->r); L[i] = (Pt){ -130 - 110 * c + (u - 0.5) * 60, y + (w - 0.5) * 60 }; u = alea(&M->r); w = alea(&M->r); L[n + 1 + i] = (Pt){ 260 + 90 * c + (u - 0.5) * 60, y * 0.85 + (w - 0.5) * 60 }; } L[n] = (Pt){ -FW + 12, 0 }; L[2 * n + 1] = (Pt){ FW - 12, 0 }; pose(M, e, L, 0, 0, 0, 0, R); }
static int assez_loin(const Pt *L, int m, double x, double y, double d) { if (!(fabs(y) < FH - 25 && fabs(x) < FW - 45)) return 0; for (int i = 0; i < m; i++) if (!(HYP(L[i].x - x, L[i].y - y) > d)) return 0; return 1; }
static void tire_place(Pt *L, int *m, Alea *a, double bx, double by, double cx, double lx, double d) { for (int k = 0;; k++) { const double u = alea(a), w = alea(a), x = k > 5000 ? (u - 0.5) * 2 * (FW - 50) : cx + (u - 0.5) * 2 * lx, y = k > 5000 ? (w - 0.5) * 2 * (FH - 30) : by * 0.3 + (w - 0.5) * 2 * (FH - 40); if (assez_loin(L, *m, x, y, 70) && (k > 9000 || HYP(x - bx, y - by) > d)) { L[(*m)++] = (Pt){ x, y }; return; } } }
/* ouvert : part des départs où l'équipe qui défend est prise à revers (chaque défenseur derrière le ballon six fois sur dix au lieu d'une sur quatre), pour qu'il y ait assez de buts à l'entraînement sans ralentir personne */
static void plein_jeu(Match *M, Alea *r, const ReglagesM *R) { const int n = M->n; Pt L[MAXL], Z[MAXL]; int m = 0; const int ouvre = R->ouvert > 0 && alea(r) < R->ouvert; const double devant = ouvre ? 0.4 : 0.75, bx = ouvre ? alea(r) * 800 - 250 : (alea(r) - 0.45) * 2 * (FW - 160), by = (alea(r) - 0.5) * 2 * (FH - 60), a = alea(r) * 2 * M_PI; const int e = alea(r) < 0.5 ? 0 : 1; L[m++] = (Pt){ bx - cos(a) * 25.5, by - sin(a) * 25.5 };
  for (int i = 1; i < n; i++) tire_place(L, &m, r, bx, by, bx + 40, 320, 80); for (int i = 0; i < n; i++) { const double cx = alea(r) < devant ? mn(FW - 200, bx + 220) : bx - 150; tire_place(L, &m, r, bx, by, cx, 260, 120); } const double v = alea(r) < 0.5 ? 0 : alea(r) * 1.8;
  for (int i = 0; i < n; i++) { Z[i] = L[i]; Z[n + 1 + i] = L[n + i]; } Z[n] = (Pt){ -FW + 12, 0 }; Z[2 * n + 1] = (Pt){ FW - 12, 0 }; pose(M, e, Z, bx, by, cos(a) * v, sin(a) * v, R); Jr *p = &M->P[e * (n + 1)]; p->vx = (e ? -1 : 1) * cos(a) * v; p->vy = sin(a) * v; suit(M); }
typedef struct { const Equipe *E[2], *D[2]; } Cerveaux;
static void tous_match(Match *M, Memoire *m, const Cerveaux *C, const ReglagesM *R) { Partie *J = &M->J; const int e = M->eq; if (J->c != J->gk) { J->dit[J->gk].geste = RIEN; J->dit[J->gk].d = -1; } m->E = C->E[e]; m->D = C->D[1 - e]; m->ta = R->tire[e]; m->td = R->tire[1 - e]; m->ga = R->garde[e]; m->gd = R->garde[1 - e]; m->carte = M->carte; decide(J, m); decideq(J, m); M->neuf = 0; }
/* les choix du moment, chaque équipe à son rythme */
static void rythme_match(Match *M, Memoire *m, const Cerveaux *C, const ReglagesM *R) { Partie *J = &M->J; const int a = J->t % J->pas == 0, d = J->t % J->pasq == 0; if (M->neuf || (a && d)) { tous_match(M, m, C, R); return; } if (!a && !d) return; const int e = M->eq; m->E = C->E[e]; m->D = C->D[1 - e]; m->ta = R->tire[e]; m->td = R->tire[1 - e]; m->ga = R->garde[e]; m->gd = R->garde[1 - e]; m->carte = M->carte; if (a) { if (J->c != J->gk) { J->dit[J->gk].geste = RIEN; J->dit[J->gk].d = -1; } decide(J, m); } else decideq(J, m); }
/* une image ; renvoie 1 ou 2 si l'équipe 0 ou 1 vient de marquer */
static int pas_match(Match *M, Memoire *m, const Cerveaux *C, const ReglagesM *R) { Partie *J = &M->J; rythme_match(M, m, C, R); double T[MAXL][5], T0[MAXL][5]; commandes(J, T); const int k = M->k, n = M->n; for (int i = 0; i < n; i++) if (J->ditq[i].geste == FRAPPER && T[k + 1 + i][4] > 0) M->degage[1 - M->eq]++; const int a = M->eq * k, d = (1 - M->eq) * k; for (int i = 0; i < 2 * k; i++) { double *z = T0[i < k ? a + i : i == k ? d + n : d + i - k - 1]; memcpy(z, T[i], 40); if (M->eq) { const double t = z[2]; z[2] = z[3]; z[3] = t; } }
  const int c = J->c; const Dit o = c < 0 ? (Dit){ RIEN, -1, 0, -1, 0, 0 } : J->dit[c]; const int but = etape(M->P, 2 * k, &M->b, T0); suit(M); M->t++; J->t++; if (but) { const int e = but > 0 ? 0 : 1; M->score[e]++; return 1 + e; }
  const Bl *b = &J->b; const double l = c >= 0 ? dist(b, &A(c)) : 1e9;
  if (l > LIM) { int q = -1; double dm = LIM; for (int i = 0; i <= n; i++) { const double e = dist(b, i < n ? &Q(i) : &GK); if (e <= dm) { dm = e; q = i; } } if (q >= 0) { int libre = 1; for (int i = 0; i < k; i++) if (i != c && dist(b, &A(i)) <= dm) libre = 0; if (libre) { M->pertes[M->eq]++; M->demi += J->demi; M->courses += J->courses; M->demiq += J->demiq; M->coursesq += J->coursesq; M->eq = 1 - M->eq; vers_vue(M, q, R); tous_match(M, m, C, R); return 0; } } }
  { double da = 1e9, dn = 1e9; for (int i = 0; i <= n; i++) { da = mn(da, dist(b, i < n ? &Q(i) : &GK)); dn = mn(dn, dist(b, &A(i))); } if (da < LIM + 15 && dn < LIM + 15) M->melee++;
    if (dn < 60 && da > (R->loin > 0 ? R->loin : 75)) { M->calme[M->eq]++; if (m->garde && R->calme != 0) for (int i = 0; i < k + n; i++) { const int d_ = i >= k, li = M->carte[d_ ? MAXA + i - k : i]; if (R->garde[d_ ? 1 - M->eq : M->eq] && m->n[li]) m->L[li][m->n[li] - 1][FIXE + 2] += (float)((d_ ? -1 : 1) * R->calme / 60); } } }
  J->nch = 0; for (int i = 0; i < n; i++) for (int j = i + 1; j < n; j++) { const int x = HYP(A(i).x - A(j).x, A(i).y - A(j).y) < 2 * PR + 3; if (x && !J->colles[i][j]) { M->contacts[M->eq]++; J->ch[J->nch++] = i; J->ch[J->nch++] = j; } J->colles[i][j] = (char)x; }
  if (m->garde && R->choc != 0 && R->garde[M->eq]) for (int i = 0; i < J->nch; i++) { const int li = M->carte[J->ch[i]]; if (m->n[li]) m->L[li][m->n[li] - 1][FIXE + 2] -= (float)R->choc; }
  int w = -1; for (int i = 0; i < k && w < 0; i++) if (i != c && dist(b, &A(i)) <= LIM) w = i;
  if (c >= 0 && o.geste == FRAPPER && l > 40 && w < 0) M->frappes[M->eq]++; if (c >= 0 && o.geste == LANCER && l > 40 && w < 0) M->lances[M->eq]++;
  const int v = J->passes; if (porteur(J, w, &o)) { M->passes[M->eq] += J->passes - v; tous_match(M, m, C, R); }
  return 0; }
static void commence(Match *M, int64_t g, const ReglagesM *R) { memset(M, 0, sizeof *M); M->n = R->n; M->k = R->n + 1; M->r = mul(g * 101 + 3); Alea a = mul(g * 7919 + 13); if (!R->entier && alea(&a) < R->hasard) { Alea r = mul(g * 31 + 7); plein_jeu(M, &r, R); } else engage(M, (int)(g % 2), R); }
/* joue n matchs ou parties à partir de la graine g0 ; out : les choix gardés, à la suite par joueur (fin de suite : 1 si but, 2 si coupée par le temps) */
int64_t match_joue(const Cerveaux *C, const ReglagesM *R, int64_t g0, int n, float *out, int64_t max, BilanM *B) { prepare(); Memoire m; memset(&m, 0, sizeof m); m.r = mul(g0 * 7 + 3); m.garde = out != NULL; m.dedit = R->dedit; m.laisse = R->laisse; m.offre = R->offre; if (out) for (int i = 0; i < MAXL; i++) m.L[i] = malloc(sizeof(float) * LONG * MAXLIG); int64_t nl = 0; memset(B, 0, sizeof *B);
  for (int q = 0; q < n; q++) { Match M; commence(&M, g0 + q, R); memset(m.n, 0, sizeof m.n); m.num = q; int but = 0; for (int t = 0; t < R->duree; t++) { B->possession += M.eq == 0; but = pas_match(&M, &m, C, R); if (but) { if (!R->entier) break; engage(&M, 2 - but, R); } }
    B->parties++; B->images += M.t; for (int e = 0; e < 2; e++) { B->buts[e] += M.score[e]; B->passes[e] += M.passes[e]; B->pertes[e] += M.pertes[e]; B->contacts[e] += M.contacts[e]; B->calme[e] += M.calme[e]; B->frappes[e] += M.frappes[e]; B->degage[e] += M.degage[e]; B->lances[e] += M.lances[e]; } B->melee += M.melee; if (M.score[0] > M.score[1]) B->victoires[0]++; else if (M.score[1] > M.score[0]) B->victoires[1]++; else B->nuls++; B->demi += M.demi + M.J.demi; B->courses += M.courses + M.J.courses; B->demiq += M.demiq + M.J.demiq; B->coursesq += M.coursesq + M.J.coursesq;
    if (out) for (int p = 0; p < 2 * M.k; p++) { if (!m.n[p]) continue; if (nl + m.n[p] > max) { nl = -1; goto fin; } float *z = m.L[p][m.n[p] - 1]; const int e = p >= M.k; if (but) z[FIXE + 2] += (float)(but == 1 + e ? R->but : -R->but); z[FIXE + 3] = but ? 1 : 2; memcpy(out + nl * LONG, m.L[p], sizeof(float) * LONG * m.n[p]); nl += m.n[p]; } }
fin: B->lignes = nl; B->trop = m.trop; B->tenu = m.tenu; B->chez = m.chez; B->sol = m.sol; B->solv = m.solv; if (out) for (int i = 0; i < MAXL; i++) free(m.L[i]); return nl; }
/* ---------- le lancer dans une direction (27 décembre 2026) ----------
   Des matchs se jouent ; de temps en temps, quand le porteur a le ballon au pied (adversaire collé ou non), on part de là pour un essai : frapper fort dans une direction tirée au hasard parmi seize, le plus vite possible. Tous les autres jouent comme d'habitude.
   Jugé six images après la frappe, sur le chemin du ballon : note = exp(−(écart / 15°)²) × (distance parcourue / 33 px, 1 au plus) ; −0,3 si le ballon est perdu avant ; 0 si rien n'est parti au bout de 90 images. Décote gam par image : plus tôt vaut mieux.
   S : [essais, frappés, note totale, écart total en degrés, images avant la frappe, perdus avant, écarts sous 15°, distance courte (bloqué)] */
int64_t match_vises(const Cerveaux *C, const ReglagesM *R, const double *sig, double tous_les, int64_t g0, int n, float *out, int64_t max, double *S) { prepare(); Memoire M0; memset(&M0, 0, sizeof M0); M0.r = mul(g0 * 7 + 3); Alea q = mul(g0 * 23 + 5); memset(S, 0, 64); Bruit T; memset(&T, 0, sizeof T); if (sig) memcpy(T.sig, sig, sizeof T.sig); T.r = mul(g0 * 13 + 5); T.L = (float (*)[LG])out; T.max = max;
  for (int g = 0; g < n; g++) { Match M; commence(&M, g0 + g, R); for (int t = 0; t < R->duree; t++) { const Partie *J = &M.J; if (!M.neuf && J->c >= 0 && !J->attend && dist(&J->b, &A(J->c)) < 34 && alea(&q) * tous_les < 1) {
        const int k = (int)(alea(&q) * NK), c0 = J->c, e = M.eq; Match K = M; Memoire m = M0; m.r = mul(g0 * 31 + t); T.essai++; S[0]++; int64_t der = -1; double r = 0, X = 0, Y = 0; int parti = 0; Dit w = { LANCER, -1, 0, k, 0, 0 };
        for (int h = 0; h < 90 + 6; h++) { Partie *Z = &K.J; if (!parti) { if (h % Z->pas == 0) { w.Bx = Z->b.x + C16[k] * 400; w.By = Z->b.y + S16[k] * 400; } if (h >= 90) break; rythme_match(&K, &m, C, R); K.neuf = 0; Z->c = c0; Z->dit[c0] = w; Z->t = Z->t / Z->pas * Z->pas + 1; }
          const int avant = Z->P[c0].lock; T.t = h; BRUIT = sig && !parti ? &T : NULL; const int but = pas_match(&K, &m, C, R); BRUIT = NULL; if (!parti && sig) der = T.n - 1; Z = &K.J; const double s = e ? -1 : 1, bx = s * K.b.x, by = K.b.y;
          if (parti) { if (h >= parti + 5 || but || K.eq != e) { const double dx = bx - X, dy = by - Y, l = HYP(dx, dy), ec = l > 1 ? acos(mx(-1, mn(1, (dx * C16[k] + dy * S16[k]) / l))) * 180 / M_PI : 180; r = exp(-(ec / 15) * (ec / 15)) * mn(1, l / 33); S[1]++; S[2] += r; S[3] += ec; S[4] += parti; S[6] += ec < 15; S[7] += l < 20; break; } continue; }
          if (but || K.eq != e) { r = -0.3; S[5]++; break; } const Jr *me = &K.P[e * K.k + c0]; if (!avant && me->lock) { parti = h + 1; X = bx - s * K.b.vx / BDAMP; Y = by - K.b.vy / BDAMP; } }
        if (sig && der >= 0 && der < max) { T.L[der][39] += (float)r; T.L[der][40] = 1; } }
      const int but = pas_match(&M, &M0, C, R); if (but) engage(&M, 2 - but, R); } }
  return sig ? (T.n > max ? -1 : T.n) : 0; }
/* ---------- les gestes au corps à corps (27 décembre 2026) ----------
   En match, un joueur de chaque équipe est collé au ballon les deux tiers du temps, alors qu'un partenaire est presque toujours libre : les passes n'ont jamais été apprises dans cette situation.
   Des matchs se jouent ; pendant les mêlées (le porteur et un adversaire à moins de « pres » px de toucher le ballon), une image sur « tous_les » en moyenne, on part de là pour un essai : le porteur doit passer à un partenaire libre (aucun adversaire à moins de 80 px, entre 90 et 520 px de lui), avec le réseau w (1 passe, 2 passe sous pression),
   sans pouvoir changer d'avis ; tous les autres jouent comme d'habitude. Réussi : ce partenaire touche le ballon le premier (1) ; un autre partenaire (0,3) ; ballon perdu (perte) ; toujours pas parti au bout de 150 images, ou pas arrivé au bout de 300 (0).
   Les lignes sont celles de jeu_gestes ; sig nul : aucune ligne, le geste joue sa préférence (mesure). S : [essais, réussis, autre partenaire, perdus avant de partir, perdus en route, trop longs, images avant de partir, distance] */
int64_t match_duels(const Cerveaux *C, const ReglagesM *R, const double *sig, double gam, double perte, double pres, double tous_les, int w, int64_t g0, int n, float *out, int64_t max, double *S) { prepare(); Memoire M0; memset(&M0, 0, sizeof M0); M0.r = mul(g0 * 7 + 3); Alea q = mul(g0 * 23 + 5); memset(S, 0, 64); Bruit T; memset(&T, 0, sizeof T); if (sig) memcpy(T.sig, sig, sizeof T.sig); T.r = mul(g0 * 13 + 5); T.L = (float (*)[LG])out; T.max = max;
  for (int g = 0; g < n; g++) { Match M; commence(&M, g0 + g, R); for (int t = 0; t < R->duree; t++) { const Partie *J = &M.J; if (!M.neuf && J->c >= 0 && J->c != J->gk && !J->attend && alea(&q) * tous_les < 1) { const Jr *me = &A(J->c); double da = 1e9; for (int i = 0; i < J->ND; i++) da = mn(da, dist(&J->b, &Q(i)));
        if (dist(&J->b, me) < LIM + pres && da < LIM + pres) { int L[MAXA], nl = 0; for (int i = 0; i < M.n; i++) if (i != J->c) { double d = 1e9; for (int j = 0; j < J->ND; j++) d = mn(d, HYP(Q(j).x - A(i).x, Q(j).y - A(i).y)); const double l = HYP(A(i).x - me->x, A(i).y - me->y); if (d > 80 && l > 90 && l < 520) L[nl++] = i; }
          if (nl) { const int a = L[(int)(alea(&q) * nl)], c0 = J->c, e = M.eq, rang = a - (a > c0); Match K = M; int F[MAXA], fin = 0; for (int i = 0; i < MAXA; i++) F[i] = -1; F[0] = 9 + 2 * rang + (w - 1); Memoire m = M0; m.r = mul(g0 * 31 + t); m.impose = F; S[0]++; S[7] += HYP(A(a).x - me->x, A(a).y - me->y); K.neuf = 1; T.essai++; int64_t der = -1; int td = 0, parti = 0;
            for (int h = 0; h < 300 && !fin; h++) { Partie *Z = &K.J; const int sien = !parti && Z->c == c0 && K.eq == e; if (!sien) m.impose = NULL; T.t = h; BRUIT = sig && sien ? &T : NULL; const int but = pas_match(&K, &m, C, R); BRUIT = NULL; if (sien && sig) { der = T.n - 1; td = h; } Z = &K.J;
              if (K.eq != e || but) { fin = but == 1 + e ? 2 : parti ? -2 : -1; break; }
              if (!parti && Z->c != c0) { parti = 1; S[6] += h; } if (parti && Z->c >= 0 && !Z->attend) { fin = Z->c == a ? 1 : Z->c == c0 ? -3 : 2; break; } if (!parti && h >= 150) { fin = -3; break; } }
            if (!fin) fin = -3; S[fin == 1 ? 1 : fin == 2 ? 2 : fin == -1 ? 3 : fin == -2 ? 4 : 5]++; if (sig && der >= 0 && der < max) { T.L[der][39] += (float)((fin == 1 ? 1 : fin == 2 ? 0.3 : fin == -3 ? 0 : perte) * pow(gam, fin == -1 ? 0 : 30)); T.L[der][40] = 1; } (void)td; } } }
      const int but = pas_match(&M, &M0, C, R); if (but) engage(&M, 2 - but, R); } }
  return sig ? (T.n > max ? -1 : T.n) : 0; }
/* contrôle : une partie image par image, comme « trace » dans outils/decision/match.js */
int match_trace(const Cerveaux *C, const ReglagesM *R, int64_t g, int hasard, double *out) { prepare(); Memoire m; memset(&m, 0, sizeof m); m.r = mul(g * 7 + 3); Match M; memset(&M, 0, sizeof M); M.n = R->n; M.k = R->n + 1; M.r = mul(g * 101 + 3); if (hasard) { Alea r = mul(g * 31 + 7); plein_jeu(&M, &r, R); } else engage(&M, (int)(g % 2), R); int t = 0; while (t < R->duree) { const int but = pas_match(&M, &m, C, R); double *o = out + t * 32; memset(o, 0, 256); o[0] = M.b.x; o[1] = M.b.y; for (int i = 0; i < 2 * M.k; i++) { o[2 + 2 * i] = M.P[i].x; o[3 + 2 * i] = M.P[i].y; } o[28] = M.eq; o[29] = M.J.c; o[30] = but; o[31] = but || t == R->duree - 1; t++; if (but) break; } return t; }
/* avantages avec une décote par image (g15 : décote pour 15 images) ; t : image de chaque choix ; z : 1 fin de suite, 2 suite coupée par le temps (la valeur est supposée se maintenir) */
void jeu_gae2(const float *v, const float *r, const float *z, const float *t, int64_t n, float g15, float lam, float *adv) { double g = 0; const double lg = log(g15) / 15; for (int64_t i = n - 1; i >= 0; i--) { if (z[i] > 1.5f) g = r[i]; else if (z[i] > 0.5f) g = r[i] - v[i]; else { const double d = exp(lg * (t[i + 1] - t[i])); g = r[i] + d * v[i + 1] - v[i] + d * lam * g; } adv[i] = (float)g; } }
/* avantages (GAE) : lignes à la suite par joueur, z = 1 à la fin d'une suite */
void jeu_gae(const float *v, const float *r, const float *z, int64_t n, float lam, float *adv) { float g = 0; for (int64_t i = n - 1; i >= 0; i--) { if (z[i] > 0.5f) g = r[i] - v[i]; else g = r[i] + v[i + 1] - v[i] + lam * g; adv[i] = g; } }
