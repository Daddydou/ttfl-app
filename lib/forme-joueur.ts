// Forme récente d'un joueur (logique PURE). Les chiffres viennent du moteur (moteur/historique.py) ; ici seulement de la
// mise en forme : aucun score n'est recalculé.

import type { HistoriqueJoueur } from "@/lib/types";

export const SEUIL_BON_SOIR = 40; // même repère que « S'il joue » (chances de faire 40 ou plus)

const f1 = (n: number): string => n.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const f0 = (n: number): string => n.toLocaleString("fr-FR", { maximumFractionDigits: 0 });

// « dim. 25 oct. » : date du match à New York, sans dépendre du fuseau de l'appareil.
export function dateCourte(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("fr-FR", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export interface Repere {
  libelle: string;
  valeur: string;
}

// Repères chiffrés, dans l'ordre d'affichage. Un repère sans donnée (ou sans sens, faute de matchs) est omis.
export function reperes(h: HistoriqueJoueur): Repere[] {
  const out: Repere[] = [];
  const sur = h.n10 >= 10 ? "10 matchs" : `${h.n10} match${h.n10 > 1 ? "s" : ""}`;
  if (h.moy5 !== null && h.n10 > 5) out.push({ libelle: "Moyenne 5 matchs", valeur: f1(h.moy5) });
  if (h.moy10 !== null) out.push({ libelle: `Moyenne ${sur}`, valeur: f1(h.moy10) });
  if (h.saison.moy !== null && h.saison.n > h.n10) out.push({ libelle: `Saison (${h.saison.n} matchs)`, valeur: f1(h.saison.moy) });
  if (h.mediane10 !== null && h.n10 >= 3) out.push({ libelle: "Médiane", valeur: f1(h.mediane10) });
  if (h.meilleur10 !== null && h.pire10 !== null && h.n10 >= 2) {
    out.push({ libelle: "Meilleur · pire", valeur: `${f0(h.meilleur10)} · ${f0(h.pire10)}` });
  }
  if (h.n10 >= 3) out.push({ libelle: `Matchs à ${SEUIL_BON_SOIR}+`, valeur: `${h.bons_soirs10} sur ${h.n10}` });
  if (h.ecart10 !== null) out.push({ libelle: "Irrégularité (± pts)", valeur: f1(h.ecart10) });
  if (h.min10 !== null) out.push({ libelle: "Minutes / match", valeur: f0(h.min10) });
  if (h.pts10 !== null && h.reb10 !== null && h.pds10 !== null) {
    out.push({ libelle: "Pts · reb · pds", valeur: `${f1(h.pts10)} · ${f1(h.reb10)} · ${f1(h.pds10)}` });
  }
  return out;
}

// Historiques par nom de joueur (normalisé), en gardant la première ligne rencontrée : l'appelant trie du plus récent au
// plus ancien. Sert au Plan 30 jours, qui ne porte pas lui-même l'historique.
export function indexerHistoriques(
  lignes: { player: string; historique?: HistoriqueJoueur | null }[],
  normaliser: (nom: string) => string,
): Record<string, HistoriqueJoueur> {
  const out: Record<string, HistoriqueJoueur> = {};
  for (const l of lignes) {
    const cle = normaliser(l.player);
    if (l.historique && !(cle in out)) out[cle] = l.historique;
  }
  return out;
}
