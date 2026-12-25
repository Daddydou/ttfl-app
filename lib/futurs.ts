// Joueurs « futurs » dans les Conseillés (demande de Daddy, 25/12/2026) : logique PURE, testable seule.
//
// Un joueur prévu (Plan 30) ou déjà posé sur une soirée SUIVANTE reste proposé aujourd'hui : seuls les picks PASSÉS de 30
// jours ou moins le bloquent. S'il est pris plus tôt, le site refuserait les deux picks : la soirée suivante doit donc
// recevoir un AUTRE joueur, dans la même écriture. On la REMPLACE (jamais de case vidée : le site ne sait pas retirer un
// pick, l'ancien joueur y resterait et bloquerait le nouveau).

import { JOURS_CYCLE, COMPTES_EQUIPE, bloquesPourSoiree, joursEntre, normaliserNom, type PickLigne } from "@/lib/planning";
import { PART_MAX } from "@/lib/repartition";
import type { JourPlan30 } from "@/lib/plan30";

export interface SoireeFuture {
  compte: string;
  date: string; // AAAA-MM-JJ
}

/** Soirées suivantes (30 jours ou moins) où ce joueur est déjà posé, compte par compte. */
export function soireesFutures(picks: PickLigne[], comptes: string[], date: string, joueur: string): SoireeFuture[] {
  const cle = normaliserNom(joueur);
  return picks
    .filter(
      (p) =>
        comptes.includes(p.compte) &&
        p.pick_date > date &&
        joursEntre(date, p.pick_date) <= JOURS_CYCLE &&
        normaliserNom(p.player) === cle,
    )
    .map((p) => ({ compte: p.compte, date: p.pick_date }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.compte.localeCompare(b.compte));
}

/** Soirées suivantes où le Plan 30 prévoit ce joueur sans qu'il soit encore posé. */
export function soireesPrevues(
  plans: Record<string, JourPlan30[]>,
  comptes: string[],
  date: string,
  joueur: string,
): SoireeFuture[] {
  const cle = normaliserNom(joueur);
  return comptes.flatMap((compte) =>
    (plans[compte] ?? [])
      .filter(
        (j) =>
          j.statut === "plan" &&
          !!j.joueur &&
          j.date > date &&
          joursEntre(date, j.date) <= JOURS_CYCLE &&
          normaliserNom(j.joueur) === cle,
      )
      .map((j) => ({ compte, date: j.date })),
  );
}

/** « 27/12 », ou « 27/12 (comptes 03, 05), 29/12 (compte 07) » quand la vue porte sur plusieurs comptes. */
export function libelleSoirees(soirees: SoireeFuture[], plusieursComptes: boolean): string {
  const parDate = new Map<string, string[]>();
  for (const s of soirees) parDate.set(s.date, [...(parDate.get(s.date) ?? []), s.compte]);
  return [...parDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([d, comptes]) => {
      const jour = `${d.slice(8, 10)}/${d.slice(5, 7)}`;
      return plusieursComptes ? `${jour} (${comptes.length > 1 ? "comptes" : "compte"} ${comptes.join(", ")})` : jour;
    })
    .join(", ");
}

export interface CandidatSoiree {
  player: string;
  projection: number | null;
  status: string | null;
}

export interface Remplacement extends SoireeFuture {
  ancien: string;
  player: string;
}

/**
 * Le joueur `joueur` est pris le `date` : qui prend sa place les soirées suivantes ? Le meilleur joueur de la soirée encore
 * libre pour le compte (picks passés ET futurs), jamais un blessé ou un absent, et jamais au-delà du plafond de l'équipe.
 * C'est provisoire : la marque « pré-pick » laisse le Plan 30 recalculé choisir mieux au passage suivant.
 */
export function remplacerFuturs({
  joueur,
  date,
  comptes,
  picks,
  candidats,
  absents,
}: {
  joueur: string;
  date: string;
  comptes: string[]; // comptes qui prennent `joueur` le `date`
  picks: PickLigne[]; // picks de ces comptes et de l'équipe, autour des soirées concernées
  candidats: Record<string, CandidatSoiree[]>; // par soirée suivante
  absents: Record<string, Set<string>>; // par soirée suivante : noms normalisés
}): { remplacements: Remplacement[]; sansJoueur: SoireeFuture[] } {
  const futurs = soireesFutures(picks, comptes, date, joueur);
  const aRemplacer = new Set(futurs.map((f) => `${f.date}|${f.compte}`));
  // L'état d'après : le joueur est pris ce soir, ses soirées suivantes sont libérées.
  const travail: PickLigne[] = [
    ...picks.filter((p) => !aRemplacer.has(`${p.pick_date}|${p.compte}`) && !(p.pick_date === date && comptes.includes(p.compte))),
    ...comptes.map((compte) => ({ pick_date: date, player: joueur, compte })),
  ];
  const plafond = Math.ceil(PART_MAX * COMPTES_EQUIPE.length);
  const remplacements: Remplacement[] = [];
  const sansJoueur: SoireeFuture[] = [];

  for (const f of futurs) {
    const bloques = bloquesPourSoiree(travail, [f.compte], f.date);
    const equipe = COMPTES_EQUIPE.includes(f.compte);
    const choix = [...(candidats[f.date] ?? [])]
      .filter((c) => c.projection !== null)
      .sort((a, b) => b.projection! - a.projection!)
      .find((c) => {
        const cle = normaliserNom(c.player);
        const statut = String(c.status ?? "").trim().toLowerCase();
        if (["out", "doubtful", "questionable"].includes(statut)) return false;
        if (absents[f.date]?.has(cle) || bloques[cle]) return false;
        if (!equipe) return true;
        const deja = travail.filter(
          (p) => p.pick_date === f.date && COMPTES_EQUIPE.includes(p.compte) && normaliserNom(p.player) === cle,
        ).length;
        return deja < plafond;
      });
    if (!choix) {
      sansJoueur.push(f);
      continue;
    }
    remplacements.push({ ...f, ancien: joueur, player: choix.player });
    travail.push({ pick_date: f.date, player: choix.player, compte: f.compte });
  }
  return { remplacements, sansJoueur };
}
