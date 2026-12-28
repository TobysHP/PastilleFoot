/* le moteur du match compilé pour un navigateur (28 décembre 2026, essai de faisabilité, rien dans le labo) : un match où les deux équipes cherchent des plans */
#include "../jeu.c"
__attribute__((export_name("memoire"))) void *memoire_(int n) { return malloc(n); }
__attribute__((export_name("geste"))) void geste_(int q, int nt, const int *T, const double *th) { jeu_geste(q, nt, T, th); }
__attribute__((export_name("equipe"))) void *equipe_(const double *f, int deux, int so, int D1, int D2, int ns, int nt, int np, int lance) { return equipe_de(f, deux, so, D1, D2, ns, nt, np, lance); }
__attribute__((export_name("defense"))) void *defense_(const double *f, int so, int D1, int D2) { return defense_de(f, so, D1, D2); }
static Cerveaux CC; static ReglagesM RR;
__attribute__((export_name("prepare_match"))) void prepare_match(void *ea, void *da, void *eb, void *db, double acc, double kick) { memset(&CC, 0, sizeof CC); CC.E[0] = ea; CC.D[0] = da; CC.E[1] = eb; CC.D[1] = db; memset(&RR, 0, sizeof RR); RR.n = 3; RR.duree = 7200; RR.entier = 1; RR.acc = acc; RR.kick = kick; RR.vite = 1; RR.avance[0] = RR.avance[1] = 1; RR.pas[0] = RR.pas[1] = 8; }
__attribute__((export_name("note"))) void *note_(const double *f, int D1, int D2) { return note_de(f, D1, D2); }
__attribute__((export_name("noteur"))) void noteur_(void *e, int equipes, int H, const double *b) { match_noteur(e, equipes, H, b); }
__attribute__((export_name("budget"))) double *budget_(void) { return PQ; }
__attribute__((export_name("regle"))) double *regle_(void) { return PP; }
static int PLAN2[2] = { 1, 1 }; __attribute__((export_name("qui"))) void qui_(int a, int b) { PLAN2[0] = a; PLAN2[1] = b; }   /* 0 : le réseau seul ; 1 : réfléchit avec le ballon ; 2 : avec et sans */
__attribute__((export_name("joue"))) int joue_(int g, int duree, double *film, int *St) { return match_montre(&CC, &RR, g, PLAN2, duree, film, St); }
int main(void) { return 0; }
