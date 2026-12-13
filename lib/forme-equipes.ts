// Forme d'une équipe : ses N derniers matchs terminés (victoire / défaite), logique PURE d'affichage.
//
// Aucune écriture, aucun calcul de pick : on relit seulement les résultats déjà présents dans ttfl_vainqueurs_matchs
// (colonne `resultat` = 'dom' ou 'ext' une fois le match fini).

import type { Cote } from "@/lib/vainqueurs";

export const NB_MATCHS_FORME = 5;

// Une ligne de ttfl_vainqueurs_matchs (seulement ce qui sert à la forme).
export interface ResultatPasse {
  commence_time: string; // ISO UTC
  equipe_dom: string;
  equipe_ext: string;
  resultat: Cote | null;
}

export interface MatchForme {
  victoire: boolean;
  adversaire: string;
  domicile: boolean;
  commence_time: string;
}

export type IndexForme = Map<string, (MatchForme & { ms: number })[]>;

// Regroupe les matchs terminés par équipe, du plus ancien au plus récent. Les matchs sans résultat sont ignorés.
export function indexerForme(passes: ResultatPasse[]): IndexForme {
  const index: IndexForme = new Map();
  const ajouter = (equipe: string, m: MatchForme & { ms: number }) => {
    const liste = index.get(equipe);
    if (liste) liste.push(m);
    else index.set(equipe, [m]);
  };
  for (const p of passes) {
    if (!p.resultat) continue;
    const ms = Date.parse(p.commence_time);
    if (Number.isNaN(ms)) continue;
    ajouter(p.equipe_dom, {
      victoire: p.resultat === "dom",
      adversaire: p.equipe_ext,
      domicile: true,
      commence_time: p.commence_time,
      ms,
    });
    ajouter(p.equipe_ext, {
      victoire: p.resultat === "ext",
      adversaire: p.equipe_dom,
      domicile: false,
      commence_time: p.commence_time,
      ms,
    });
  }
  for (const liste of index.values()) liste.sort((a, b) => a.ms - b.ms);
  return index;
}

// Les `n` derniers matchs terminés de `equipe` STRICTEMENT avant `avantIso` (le coup d'envoi du match affiché),
// du plus ancien au plus récent. Moins de `n` en début de saison ; liste vide si aucun.
export function formeAvant(index: IndexForme, equipe: string, avantIso: string, n: number = NB_MATCHS_FORME): MatchForme[] {
  const limite = Date.parse(avantIso);
  const liste = index.get(equipe) ?? [];
  const avant = Number.isNaN(limite) ? liste : liste.filter((m) => m.ms < limite);
  return avant.slice(-n).map(({ victoire, adversaire, domicile, commence_time }) => ({ victoire, adversaire, domicile, commence_time }));
}

export function bilanForme(forme: MatchForme[]): { victoires: number; defaites: number } {
  const victoires = forme.filter((m) => m.victoire).length;
  return { victoires, defaites: forme.length - victoires };
}
