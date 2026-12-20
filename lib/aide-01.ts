// Aide à la décision du compte 01 (refonte du 20/12/2026). Logique PURE, testable seule.
//
// Le compte 01 est le seul choisi à la main. Pour savoir si ces choix rapportent, on les compare aux formules du Plan 30
// jouées sur des comptes VIRTUELS par le moteur (ttfl_plan30_suivi, rien n'est envoyé sur TTFL) et à la base « glouton »,
// sur exactement les mêmes soirées (rapportSuivi ne garde que les soirées notées pour tout le monde).
// Aucun calcul de projection ici : des moyennes de scores réels déjà enregistrés.
import { rapportSuivi, type LigneSuivi, type RapportSuivi } from "@/lib/suivi-formules";

export const PROFIL_TOI = "toi";

export interface Pick01 {
  pick_date: string;
  player: string;
  score: number | null;
}

export function comparer01(suivi: LigneSuivi[], picks01: Pick01[], aujourdhui: string): RapportSuivi {
  const passes = suivi.filter((l) => l.pick_date.slice(0, 10) < aujourdhui);
  const toi: LigneSuivi[] = picks01
    .filter((p) => p.pick_date.slice(0, 10) < aujourdhui)
    .map((p) => ({ profil: PROFIL_TOI, pick_date: p.pick_date.slice(0, 10), joueur: p.player, projection: null, score_reel: p.score }));
  return rapportSuivi([...passes, ...toi]);
}

export const LIBELLE_PROFIL: Record<string, string> = {
  [PROFIL_TOI]: "Toi (compte 01)",
  prudent: "Prudente",
  equilibre: "Équilibrée",
  ambitieux: "Ambitieuse",
  glouton: "Meilleur du soir",
};

/** Écart de ta moyenne avec la meilleure formule (positif = tu fais mieux), ou null si rien à comparer. */
export function ecartAvecMeilleureFormule(r: RapportSuivi): { formule: string; ecart: number } | null {
  const toi = r.formules.find((f) => f.profil === PROFIL_TOI);
  const autres = r.formules.filter((f) => f.profil !== PROFIL_TOI && f.profil !== "glouton" && f.moyenne !== null);
  if (!toi || toi.moyenne === null || autres.length === 0) return null;
  const meilleure = autres.reduce((a, b) => ((b.moyenne ?? -Infinity) > (a.moyenne ?? -Infinity) ? b : a));
  return { formule: meilleure.profil, ecart: Math.round((toi.moyenne - (meilleure.moyenne ?? 0)) * 10) / 10 };
}
