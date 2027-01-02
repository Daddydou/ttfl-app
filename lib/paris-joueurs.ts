// Paris par joueur de la soirée (logique PURE, affichage seul) : lignes d'ouverture DraftKings relevées par le moteur
// (ttfl/pont/suivi_paris.py, table ttfl_suivi_paris, colonne `details`).
// Cette table porte aussi les picks virtuels d'un compte proche du compte 02 (secret) : ne JAMAIS lire ni transmettre ses
// colonnes `joueur*`, ni la projection corrigée par les paris (`corrigee`), qui mettrait sur la piste du pick.

import { normaliserNom } from "@/lib/planning";

export interface ParisJoueur {
  points: number | null;
  rebonds: number | null;
  passes: number | null;
  pra: number | null; // total points + rebonds + passes
}

export const COLONNES_PARIS = "pick_date,details";

export interface LigneParis {
  pick_date: string;
  details: unknown;
}

// { date: { nom normalisé: paris } }. Une soirée sans aucun pari relevé est absente.
export type ParisParSoiree = Record<string, Record<string, ParisJoueur>>;

const nombre = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) ? x : null);

export function indexerParis(lignes: LigneParis[]): ParisParSoiree {
  const out: ParisParSoiree = {};
  for (const l of lignes) {
    if (!Array.isArray(l.details)) continue;
    const soiree: Record<string, ParisJoueur> = {};
    for (const d of l.details as Record<string, unknown>[]) {
      if (typeof d?.joueur !== "string") continue;
      const p = { points: nombre(d.points), rebonds: nombre(d.rebonds), passes: nombre(d.passes), pra: nombre(d.pra) };
      if (Object.values(p).some((v) => v !== null)) soiree[normaliserNom(d.joueur)] = p;
    }
    if (Object.keys(soiree).length > 0) out[String(l.pick_date).slice(0, 10)] = soiree;
  }
  return out;
}

// Paris d'un joueur : `undefined` = aucun pari relevé pour cette soirée (rien à afficher), `null` = la soirée a des
// paris mais pas pour lui.
export function parisDe(paris: ParisParSoiree | undefined, date: string, joueur: string): ParisJoueur | null | undefined {
  const soiree = paris?.[date];
  return soiree ? (soiree[normaliserNom(joueur)] ?? null) : undefined;
}
