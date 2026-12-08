// « Top 30 possible » de la soirée (page d'accueil). LECTURE SEULE : les projections viennent des runs du moteur
// (ttfl_runs / ttfl_projections), rien n'est recalculé ici.
//
// MODE SANS AUCUNE RESTRICTION : on classe simplement les joueurs de la soirée par projection décroissante. Ni le cycle
// de 30 jours, ni un compte, ni les absents saisis à la main ne retirent quelqu'un (un joueur déjà pické, ou bloqué sur
// tous les comptes, apparaît quand même). Seuls manquent les joueurs que le moteur ne projette pas du tout : Out,
// Doubtful, trop peu de matchs.
import type { TtflProjection } from "@/lib/types";

export const TAILLE_TOP_SOIR = 30;

export interface LigneTopSoir {
  player: string;
  team: string | null;
  projection: number;
  /** Statut de blessure connu du moteur (« Questionable », « Available »...), null s'il n'en a pas. */
  status: string | null;
  /** Rang de la soirée : les ex aequo partagent le même rang (1, 2, 2, 4...). */
  rang: number;
}

export type SourceTopSoir = "soir" | "avance";

/**
 * Les lignes de la soirée à classer : le run du soir s'il existe (blessures fraîches ; il garde aussi les joueurs mis
 * de côté par le cycle), sinon le run « à l'avance » (blessures pas encore connues).
 */
export function lignesDeLaSoiree(
  avance: Pick<TtflProjection, "player" | "team" | "projection" | "status">[],
  soir: Pick<TtflProjection, "player" | "team" | "projection" | "status">[],
): { source: SourceTopSoir; lignes: Pick<TtflProjection, "player" | "team" | "projection" | "status">[] } {
  return soir.length > 0 ? { source: "soir", lignes: soir } : { source: "avance", lignes: avance };
}

/** Classe par projection décroissante (égalité : ordre alphabétique, même rang) et garde les `n` premiers. */
export function classerSoiree(
  lignes: Pick<TtflProjection, "player" | "team" | "projection" | "status">[],
  n: number = TAILLE_TOP_SOIR,
): LigneTopSoir[] {
  const vus = new Set<string>();
  const propres = lignes
    .filter((l) => typeof l.projection === "number" && Number.isFinite(l.projection))
    .filter((l) => (vus.has(l.player) ? false : (vus.add(l.player), true)))
    .map((l) => ({ player: l.player, team: l.team ?? null, projection: l.projection as number, status: l.status ?? null }));
  propres.sort((a, b) => b.projection - a.projection || a.player.localeCompare(b.player, "fr"));
  let rang = 0;
  return propres.slice(0, n).map((l, i, tri) => {
    if (i === 0 || l.projection !== tri[i - 1].projection) rang = i + 1;
    return { ...l, rang };
  });
}

/** Projection affichée avec une décimale (« 62,0 »). */
export function projectionAffichee(n: number): string {
  return n.toFixed(1).replace(".", ",");
}
