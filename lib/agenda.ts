// Agenda des 13 comptes (refonte du 20/12/2026). Logique PURE, testable seule, aucun accès réseau.
//
// LECTURE SEULE : rien n'est calculé ici. On relie, pour chaque (compte, soirée) :
//   - le pick voulu (ttfl_picks) ;
//   - ce que le site TTFL a réellement (ttfl_envois, statut « confirme ») ;
//   - le Plan 30 du compte (ttfl_plan30), seulement pour les cases encore vides ou pour signaler que le plan a changé ;
//   - les pastilles ×2 (lib/x2-affichage) et « Out depuis le … » (lib/outs).
// Le pick secret du compte 02 n'est jamais montré (ni joueur, ni plan) tant que sa soirée n'est pas close.
import { COMPTES_CE_SOIR } from "@/lib/ce-soir-comptes";
import { JOURS_CYCLE, ajouterJours, joursEntre, normaliserNom } from "@/lib/planning";
import { x2Pour, type CarteX2, type EtatBadgeX2 } from "@/lib/x2-affichage";
import type { JourPlan30 } from "@/lib/plan30";

export const COMPTES_AGENDA = COMPTES_CE_SOIR; // 01, 02, 03 … 12, 13
export const JOURS_GRILLE = 14;

// pose : confirmé sur le site · prevu : voulu dans l'app, pas encore confirmé sur le site · plan : case vide, le Plan 30
// propose ce joueur (rien n'est posé) · vide : soirée avec matchs, rien de prévu · secret : compte 02, soirée pas close ·
// sans_match : aucune soirée TTFL ce jour-là.
export type EtatCase = "pose" | "prevu" | "plan" | "vide" | "secret" | "sans_match";

export interface CaseAgenda {
  compte: string;
  date: string;
  etat: EtatCase;
  joueur: string | null;
  planJoueur: string | null; // le Plan 30 propose maintenant un autre joueur que celui prévu (réaligné le matin)
  projection: number | null; // projection du plan pour ce joueur (null si inconnue)
  x2: EtatBadgeX2 | null;
  outDepuis: string | null; // joueur annoncé Out depuis cette soirée (dernier rapport connu)
  probleme: string | null; // envoi refusé / en échec / en conflit
}

export interface PickAgenda {
  compte: string;
  pick_date: string;
  player: string;
}

export interface EnvoiAgenda {
  compte: string;
  pick_date: string;
  joueur: string | null;
  joueur_site: string | null;
  statut: string;
  message?: string | null;
}

export interface EntreeAgenda {
  dates: string[];
  comptes?: string[];
  picks: PickAgenda[];
  envois: EnvoiAgenda[];
  plans: Record<string, JourPlan30[]>; // jours du Plan 30 retenu pour chaque compte
  x2?: CarteX2;
  outs?: Record<string, string>; // clé normalisée (normaliserNom) -> date de début de la série de Out
  estSecret?: (compte: string, date: string) => boolean;
  soireesConnues?: string[]; // dates où l'on sait qu'il y a des matchs (en plus des dates des plans)
}

const PROBLEMES: Record<string, string> = {
  echec: "envoi en échec",
  refuse: "refusé par le site",
  conflit: "conflit entre l'app et le site",
};

export function libelleProbleme(statut: string, message?: string | null): string | null {
  const base = PROBLEMES[statut];
  if (!base) return null;
  const m = (message ?? "").trim();
  return m ? `${base} (${m.length > 80 ? `${m.slice(0, 77)}…` : m})` : base;
}

/** Dates de la grille : `n` soirées à partir de `debut`. */
export function datesDepuis(debut: string, n: number): string[] {
  return Array.from({ length: Math.max(0, n) }, (_, i) => ajouterJours(debut, i));
}

/** Vue d'un compte : jusqu'à la fin du mois, et au moins `minimum` soirées. */
export function datesVueCompte(aujourdhui: string, minimum = JOURS_GRILLE): string[] {
  const [a, m] = aujourdhui.split("-").map(Number);
  const finMois = new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10); // jour 0 du mois suivant = dernier jour
  const n = Math.max(minimum, joursEntre(aujourdhui, finMois) + 1);
  return datesDepuis(aujourdhui, n);
}

export function construireAgenda(e: EntreeAgenda): CaseAgenda[] {
  const comptes = e.comptes ?? COMPTES_AGENDA;
  const picks = new Map(e.picks.map((p) => [`${p.compte}|${p.pick_date.slice(0, 10)}`, p.player]));
  const envois = new Map(e.envois.map((v) => [`${v.compte}|${v.pick_date.slice(0, 10)}`, v]));
  const plans = new Map<string, JourPlan30>();
  const soirees = new Set<string>(e.soireesConnues ?? []);
  for (const [compte, jours] of Object.entries(e.plans)) {
    for (const j of jours) {
      plans.set(`${compte}|${j.date.slice(0, 10)}`, j);
      soirees.add(j.date.slice(0, 10));
    }
  }
  const outs = e.outs ?? {};
  const outDe = (joueur: string | null) => (joueur ? outs[normaliserNom(joueur)] ?? null : null);

  const cases: CaseAgenda[] = [];
  for (const compte of comptes) {
    for (const date of e.dates) {
      const cle = `${compte}|${date}`;
      if (e.estSecret?.(compte, date)) {
        cases.push({ compte, date, etat: "secret", joueur: null, planJoueur: null, projection: null, x2: null, outDepuis: null, probleme: null });
        continue;
      }
      const voulu = picks.get(cle) ?? null;
      const envoi = envois.get(cle);
      const jourPlan = plans.get(cle);
      const probleme = envoi ? libelleProbleme(envoi.statut, envoi.message) : null;
      if (voulu) {
        const surSite = envoi?.joueur_site || envoi?.joueur || null;
        const pose = envoi?.statut === "confirme" && !!surSite && normaliserNom(surSite) === normaliserNom(voulu);
        const autre =
          jourPlan && jourPlan.statut === "plan" && jourPlan.joueur && normaliserNom(jourPlan.joueur) !== normaliserNom(voulu)
            ? jourPlan.joueur
            : null;
        const proj =
          jourPlan && jourPlan.joueur && normaliserNom(jourPlan.joueur) === normaliserNom(voulu) ? jourPlan.projection : null;
        cases.push({
          compte,
          date,
          etat: pose ? "pose" : "prevu",
          joueur: voulu,
          planJoueur: autre,
          projection: proj,
          x2: x2Pour(e.x2, compte, date, voulu),
          outDepuis: outDe(voulu),
          probleme,
        });
      } else if (jourPlan?.joueur) {
        cases.push({
          compte,
          date,
          etat: "plan",
          joueur: jourPlan.joueur,
          planJoueur: null,
          projection: jourPlan.projection,
          x2: null,
          outDepuis: outDe(jourPlan.joueur),
          probleme,
        });
      } else {
        cases.push({
          compte,
          date,
          etat: soirees.has(date) ? "vide" : "sans_match",
          joueur: null,
          planJoueur: null,
          projection: null,
          x2: null,
          outDepuis: null,
          probleme,
        });
      }
    }
  }
  return cases;
}

/** Les cases d'un compte, dans l'ordre des dates. */
export function casesDuCompte(cases: CaseAgenda[], compte: string): CaseAgenda[] {
  return cases.filter((c) => c.compte === compte).sort((a, b) => a.date.localeCompare(b.date));
}

/** Compte précédent / suivant (pour balayer d'un compte à l'autre), en boucle. */
export function voisins(compte: string, comptes: string[] = COMPTES_AGENDA): { precedent: string; suivant: string } {
  const i = Math.max(0, comptes.indexOf(compte));
  return {
    precedent: comptes[(i - 1 + comptes.length) % comptes.length],
    suivant: comptes[(i + 1) % comptes.length],
  };
}

/** Nom court pour une case de la grille : « Wembanyama », « Gilgeous-A. ». */
export function nomCourt(joueur: string, max = 11): string {
  const morceaux = joueur.replace(/\b(Jr\.?|Sr\.?|II|III|IV)$/i, "").trim().split(/\s+/);
  const nom = morceaux.length > 1 ? morceaux.slice(1).join(" ") : morceaux[0];
  return nom.length > max ? `${nom.slice(0, max - 1)}.` : nom;
}

// --- Recherche d'un joueur sur les 13 comptes --------------------------------

export interface PositionJoueur {
  compte: string;
  dernier: string | null; // dernier pick passé (ou de ce soir) de ce joueur sur ce compte
  prevus: string[]; // soirées à venir où il est prévu
  libreLe: string | null; // première soirée où il redevient possible (null = possible dès aujourd'hui)
}

/**
 * Où est ce joueur sur chaque compte, et quand redevient-il libre ? Règle du site : bloqué à moins de 30 jours d'un pick
 * du même compte, dans les deux sens. Les soirées secrètes du compte 02 sont retirées avant l'appel (masquerLignes).
 */
export function positionsJoueur(
  joueur: string,
  picks: PickAgenda[],
  aujourdhui: string,
  comptes: string[] = COMPTES_AGENDA,
): PositionJoueur[] {
  const cle = normaliserNom(joueur);
  return comptes.map((compte) => {
    const dates = picks
      .filter((p) => p.compte === compte && normaliserNom(p.player) === cle)
      .map((p) => p.pick_date.slice(0, 10))
      .sort();
    const passes = dates.filter((d) => d <= aujourdhui);
    const prevus = dates.filter((d) => d > aujourdhui);
    const dernier = passes.length > 0 ? passes[passes.length - 1] : null;
    // Bloqué aujourd'hui par un pick à moins de 30 jours (avant ou après) : libre 30 jours après le dernier de ces picks.
    const proches = dates.filter((d) => Math.abs(joursEntre(d, aujourdhui)) < JOURS_CYCLE);
    const libreLe = proches.length > 0 ? ajouterJours(proches[proches.length - 1], JOURS_CYCLE) : null;
    return { compte, dernier, prevus, libreLe };
  });
}

/** Joueurs connus (picks et plans) dont le nom contient la recherche, sans doublon, triés. */
export function suggestionsJoueurs(recherche: string, noms: string[], max = 8): string[] {
  const q = normaliserNom(recherche);
  if (q.length < 2) return [];
  const vus = new Map<string, string>();
  for (const n of noms) {
    const k = normaliserNom(n);
    if (k.includes(q) && !vus.has(k)) vus.set(k, n);
  }
  return [...vus.values()].sort((a, b) => a.localeCompare(b, "fr")).slice(0, max);
}

/** Résumé de la grille pour une soirée : combien de comptes ont un pick confirmé / prévu / rien. */
export function resumeSoiree(cases: CaseAgenda[], date: string): { poses: number; prevus: number; vides: number; secrets: number } {
  const duJour = cases.filter((c) => c.date === date);
  return {
    poses: duJour.filter((c) => c.etat === "pose").length,
    prevus: duJour.filter((c) => c.etat === "prevu").length,
    vides: duJour.filter((c) => c.etat === "vide" || c.etat === "plan").length,
    secrets: duJour.filter((c) => c.etat === "secret").length,
  };
}
