// « Out depuis le … » : depuis quand un joueur est annoncé Out (refonte du 20/12/2026).
//
// Lecture seule de ttfl_blesses_historique (une ligne par changement de statut, par soirée et par joueur ; sources
// rapport officiel NBA et ESPN). L'application n'en tire qu'un affichage, aucune décision (les remplacements vivent dans
// le moteur et le robot). Étude B11 du 20/12/2026 : un joueur Out 3 soirées de suite l'est encore au match suivant
// dans environ 9 cas sur 10.
import type { SupabaseClient } from "@supabase/supabase-js";
import { ajouterJours, joursEntre, normaliserNom } from "@/lib/planning";

export interface LigneStatut {
  game_date: string;
  joueur: string;
  statut: string;
  source?: string | null;
  vu_le?: string | null;
}

// Au-delà de cet écart entre deux soirées listées, on considère que la série est rompue (pause du calendrier comprise).
export const TROU_MAX_JOURS = 3;
export const JOURS_LUS = 21; // ≈ 3 800 lignes : tient dans les 5 pages lues

/**
 * {nom normalisé: date de début de la série de Out en cours}. Seuls les joueurs dont le DERNIER statut connu (soirée la
 * plus récente, rapport NBA prioritaire sur ESPN pour une même soirée) est Out, et dont cette soirée n'est pas plus
 * vieille que `TROU_MAX_JOURS` avant `aujourdhui`.
 */
export function outsDepuis(lignes: LigneStatut[], aujourdhui: string): Record<string, string> {
  // Dernier statut par (joueur, soirée) : le rapport NBA l'emporte sur ESPN, puis le plus récent.
  const parJour = new Map<string, Map<string, { statut: string; nba: boolean; vu: string }>>();
  for (const l of lignes) {
    const cle = normaliserNom(l.joueur);
    const d = String(l.game_date).slice(0, 10);
    const nba = l.source === "nba";
    const vu = l.vu_le ?? "";
    const jours = parJour.get(cle) ?? new Map();
    const avant = jours.get(d);
    if (!avant || (nba && !avant.nba) || (nba === avant.nba && vu >= avant.vu)) jours.set(d, { statut: l.statut, nba, vu });
    parJour.set(cle, jours);
  }
  const out: Record<string, string> = {};
  for (const [cle, jours] of parJour) {
    const dates = [...jours.keys()].filter((d) => d <= aujourdhui).sort();
    if (dates.length === 0) continue;
    const derniere = dates[dates.length - 1];
    if (jours.get(derniere)!.statut.toLowerCase() !== "out") continue;
    if (joursEntre(derniere, aujourdhui) > TROU_MAX_JOURS) continue;
    let debut = derniere;
    for (let i = dates.length - 2; i >= 0; i--) {
      const d = dates[i];
      if (jours.get(d)!.statut.toLowerCase() !== "out" || joursEntre(d, debut) > TROU_MAX_JOURS) break;
      debut = d;
    }
    out[cle] = debut;
  }
  return out;
}

/** « Out depuis le 12/12 » ; « Out ce soir » si la série commence aujourd'hui. */
export function libelleOut(depuis: string, aujourdhui: string): string {
  if (depuis >= aujourdhui) return "Out ce soir";
  return `Out depuis le ${depuis.slice(8, 10)}/${depuis.slice(5, 7)}`;
}

/** Ne lève jamais d'erreur : en cas de souci, aucune pastille. */
// L'API Supabase rend au plus 1 000 lignes par requête : on lit par pages, en parallèle (≈ 180 lignes par soirée).
const PAGE = 1000;
const PAGES = 5;

export async function lireOuts(supabase: SupabaseClient, aujourdhui: string): Promise<Record<string, string>> {
  try {
    const pages = await Promise.all(
      Array.from({ length: PAGES }, (_, i) =>
        supabase
          .from("ttfl_blesses_historique")
          .select("game_date,joueur,statut,source,vu_le")
          .gte("game_date", ajouterJours(aujourdhui, -JOURS_LUS))
          .lte("game_date", aujourdhui)
          .order("id", { ascending: true })
          .range(i * PAGE, (i + 1) * PAGE - 1)
          .returns<LigneStatut[]>(),
      ),
    );
    if (pages.some((p) => p.error)) return {};
    return outsDepuis(pages.flatMap((p) => p.data ?? []), aujourdhui);
  } catch {
    return {};
  }
}
