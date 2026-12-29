// FANTASY NBA (jeu de Game Tracker) : logique PURE d'affichage et de saisie. L'équipe conseillée est calculée par le moteur
// (ttfl/pont/fantasy.py → ttfl_fantasy_conseils) ; l'application l'affiche et enregistre l'équipe réellement jouée
// (ttfl_fantasy_equipes), dont le moteur déduit les joueurs déjà utilisés et le score.

export const BUDGET = 150;
export const PRIX_MAX_6E = 20;
export const POSTES = ["PG", "SG", "SF", "PF", "C"] as const;
export type Poste = (typeof POSTES)[number];
export const LIBELLES: Record<Poste, string> = { PG: "Meneur", SG: "Arrière", SF: "Ailier", PF: "Ailier fort", C: "Pivot" };
export const URL_JEU = "https://bowling-tracker-phi.vercel.app/fantasy";

// [pid, nom, équipe, prix, postes possibles, points attendus (risque d'absence compris)] : liste compacte du moteur.
export type Choix = [number, string, string, number, Poste[], number];

export interface FicheFantasy {
  pid: number;
  joueur: string;
  equipe: string;
  prix: number;
  attendu: number; // s'il joue
  presence: number; // probabilité de jouer au moins un match
  valeur: number; // attendu en comptant le risque d'absence
  adversaires: string[];
  raisons: string[];
  prevu: string | null; // lundi de la semaine où le plan le garde
}

export interface Conseil {
  semaine: string;
  fin: string;
  numero: number;
  nb_semaines: number;
  cloture: string;
  apercu: boolean;
  postes_exacts: boolean;
  budget: number;
  total_attendu: number;
  titulaires: (FicheFantasy & { poste: Poste; remplacants: FicheFantasy[] })[];
  sixieme: FicheFantasy | null;
  plus_tard: { joueur: string; equipe: string; prix: number; semaine: string }[];
  choix: Choix[];
  equipes_manquantes: string[];
  /** Vrai si le moteur a lu l'API du jeu : l'équipe posée et les scores en viennent, rien à enregistrer ici. */
  api_jeu?: boolean;
}

export interface JoueurJoue {
  pid: number;
  joueur: string;
  equipe: string;
  prix: number;
  poste?: Poste;
}

export interface EquipeJouee {
  semaine: string;
  titulaires: JoueurJoue[];
  sixieme: JoueurJoue | null;
  score: number | null;
  detail: { finie: boolean; joueurs: Record<string, { moyenne: number | null; matchs: number; compte: boolean }> } | null;
}

/** Les cinq titulaires (dans l'ordre des postes) puis le 6e homme : des identifiants, null = case vide. */
export type Selection = { titulaires: (number | null)[]; sixieme: number | null };

export function selectionConseillee(c: Conseil): Selection {
  return {
    titulaires: POSTES.map((p) => c.titulaires.find((t) => t.poste === p)?.pid ?? null),
    sixieme: c.sixieme?.pid ?? null,
  };
}

export function selectionJouee(e: EquipeJouee): Selection {
  return { titulaires: POSTES.map((p) => e.titulaires.find((t) => t.poste === p)?.pid ?? null), sixieme: e.sixieme?.pid ?? null };
}

export function memeSelection(a: Selection, b: Selection): boolean {
  return a.sixieme === b.sixieme && a.titulaires.every((p, i) => p === b.titulaires[i]);
}

export function choixDuPoste(c: Conseil, poste: Poste): Choix[] {
  return c.choix.filter((x) => x[4].includes(poste));
}

export function choixDuSixieme(c: Conseil): Choix[] {
  return c.choix.filter((x) => x[3] <= PRIX_MAX_6E);
}

export function bilan(c: Conseil, s: Selection): { cout: number; attendu: number } {
  const lignes = s.titulaires.map((pid) => c.choix.find((x) => x[0] === pid)).filter((x) => x !== undefined);
  // Prix à une décimale : arrondi, sinon 150,0 M$ pile pourrait passer pour un dépassement.
  const cout = Math.round(lignes.reduce((t, x) => t + x[3], 0) * 10) / 10;
  return { cout, attendu: lignes.reduce((t, x) => t + x[5], 0) };
}

/**
 * Transforme une sélection en équipe à enregistrer, ou explique ce qui ne va pas. Le dépassement de budget n'est PAS un refus
 * ici (nos prix peuvent s'écarter un peu de ceux du jeu, qui a déjà vérifié) : l'écran prévient seulement.
 */
export function construireEquipe(
  c: Conseil,
  s: Selection,
): { ok: true; titulaires: JoueurJoue[]; sixieme: JoueurJoue | null } | { ok: false; error: string } {
  const joueur = (x: Choix): JoueurJoue => ({ pid: x[0], joueur: x[1], equipe: x[2], prix: x[3] });
  const titulaires: JoueurJoue[] = [];
  for (const [i, poste] of POSTES.entries()) {
    const x = choixDuPoste(c, poste).find((y) => y[0] === s.titulaires[i]);
    if (!x) return { ok: false, error: `Choisis un joueur au poste « ${LIBELLES[poste]} ».` };
    titulaires.push({ ...joueur(x), poste });
  }
  const six = s.sixieme === null ? null : choixDuSixieme(c).find((x) => x[0] === s.sixieme);
  if (six === undefined) return { ok: false, error: `Le 6e homme doit coûter ${PRIX_MAX_6E} M$ au plus.` };
  const pids = [...titulaires.map((t) => t.pid), ...(six ? [six[0]] : [])];
  if (new Set(pids).size !== pids.length) return { ok: false, error: "Le même joueur est choisi deux fois." };
  return { ok: true, titulaires, sixieme: six ? joueur(six) : null };
}

const jour = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("fr-FR", { ...options, timeZone: "UTC" }).format(new Date(`${iso.slice(0, 10)}T12:00:00Z`));

export const dateLongue = (iso: string) => jour(iso, { day: "numeric", month: "long" });

export function heureCloture(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", { weekday: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).format(
    new Date(iso),
  );
}
