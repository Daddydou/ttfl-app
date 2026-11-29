// x2 du mois déjà POSÉ, par compte (29/11/2026, demande de Daddy) : une fois le x2 d'un mois posé sur un compte, l'écran ne
// propose plus de x2 sur ce compte ce mois-là (bouton « ×2 » et cases « poser aussi le x2 » masqués). Le serveur
// revérifie de son côté (`validerDemandeX2`, `separerX2DejaPoses`). Lecture seule.
// Deux sources : ttfl_x2 (statut « pose ») et ce que le robot a lu sur le site (ttfl_envois.bonus_x2) : le site fait foi.
import type { SupabaseClient } from "@supabase/supabase-js";
import { moisDe } from "@/lib/x2";

/** Clé « compte|AAAA-MM » → date du x2 posé (AAAA-MM-JJ). */
export type X2Utilises = Record<string, string>;

export const cleX2 = (compte: string, mois: string) => `${compte}|${mois}`;

/** Fusion pure des deux sources (la première date vue l'emporte). */
export function construireX2Utilises(
  poses: { compte: string; mois: string; pick_date: string; date_site: string | null }[],
  vusSurSite: { compte: string; pick_date: string }[],
): X2Utilises {
  const out: X2Utilises = {};
  for (const l of poses) {
    const k = cleX2(l.compte, l.mois);
    const d = String(l.date_site || l.pick_date).slice(0, 10);
    if (!out[k] || d < out[k]) out[k] = d;
  }
  for (const v of vusSurSite) {
    const d = String(v.pick_date).slice(0, 10);
    const k = cleX2(v.compte, moisDe(d));
    if (!out[k]) out[k] = d;
  }
  return out;
}

/** Date du x2 déjà posé ce mois-là sur ce compte, ou null. */
export function x2PoseLe(utilises: X2Utilises, compte: string, date: string): string | null {
  return utilises[cleX2(compte, moisDe(date))] ?? null;
}

/** Comptes qui peuvent encore recevoir le x2 du mois de cette soirée. */
export function comptesX2Libres(utilises: X2Utilises, comptes: string[], date: string): string[] {
  return comptes.filter((c) => !x2PoseLe(utilises, c, date));
}

/** Lit les x2 posés du mois en cours et des suivants. Tolérant : une erreur = rien de masqué (le serveur revérifie). */
export async function lireX2Utilises(supabase: SupabaseClient, aujourdhui: string): Promise<X2Utilises> {
  const mois = moisDe(aujourdhui);
  const [poses, vus] = await Promise.all([
    supabase
      .from("ttfl_x2")
      .select("compte,mois,pick_date,date_site")
      .eq("mode", "regular")
      .eq("statut", "pose")
      .gte("mois", mois)
      .returns<{ compte: string; mois: string; pick_date: string; date_site: string | null }[]>(),
    supabase
      .from("ttfl_envois")
      .select("compte,pick_date")
      .eq("mode", "regular")
      .eq("bonus_x2", true)
      .gte("pick_date", `${mois}-01`)
      .returns<{ compte: string; pick_date: string }[]>(),
  ]);
  return construireX2Utilises(poses.error ? [] : (poses.data ?? []), vus.error ? [] : (vus.data ?? []));
}
