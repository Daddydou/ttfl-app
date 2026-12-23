// CLÔTURE D'UNE SOIRÉE : passé cette heure, le site TTFL refuse tout changement (« LOCK0 »). Logique pure + un lecteur.
//
// Cas du 20/12/2026 : deux picks changés dans l'application 2 et 3 minutes avant la clôture sont arrivés trop tard. Le site
// a gardé les anciens joueurs, l'application a affiché les nouveaux (et compté leurs scores). D'où deux protections :
//   - soirée close : l'application refuse le changement, elle ne peut plus s'écarter du site ;
//   - clôture proche : l'écran prévient avant de confirmer (l'envoi passe par le robot, qui n'est pas immédiat).
// L'heure vient de ttfl_secret_pick.cloture, écrite par le moteur pour chaque soirée, comme partout ailleurs dans l'app.
import type { SupabaseClient } from "@supabase/supabase-js";

// Le réveil passe toutes les 5 min et espace ses relances de 20 min avant la clôture, puis l'envoi prend 1 à 2 min.
export const MINUTES_RISQUE = 30;

export type EtatCloture = { etat: "ouverte" | "proche" | "close"; heure: string | null; minutes: number | null };

const OUVERTE: EtatCloture = { etat: "ouverte", heure: null, minutes: null };

// Une soirée passée n'est jamais « close » ici : corriger l'historique reste possible, comme avant.
export function etatCloture(date: string, cloture: string | null | undefined, aujourdhui: string, maintenantMs: number): EtatCloture {
  if (date !== aujourdhui || !cloture) return OUVERTE;
  const t = Date.parse(cloture);
  if (Number.isNaN(t)) return OUVERTE;
  const heure = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" }).format(new Date(t));
  if (maintenantMs >= t) return { etat: "close", heure, minutes: 0 };
  const minutes = Math.ceil((t - maintenantMs) / 60000);
  return { etat: minutes <= MINUTES_RISQUE ? "proche" : "ouverte", heure, minutes };
}

export function messageCloture(e: EtatCloture): string | null {
  if (e.etat === "close") {
    return `Soirée close depuis ${e.heure} (heure de Paris) : le site TTFL n'accepte plus de changement, rien n'a été modifié.`;
  }
  if (e.etat === "proche") {
    return `Clôture à ${e.heure}, dans ${e.minutes} min : l'envoi automatique risque d'arriver trop tard. Change aussi ton pick directement sur le site TTFL.`;
  }
  return null;
}

/** Ne lève jamais d'erreur : heure illisible = soirée considérée ouverte (le site reste le dernier rempart). */
export async function lireCloture(supabase: unknown, date: string, aujourdhui: string): Promise<EtatCloture> {
  if (date !== aujourdhui) return OUVERTE;
  try {
    const { data } = await (supabase as SupabaseClient)
      .from("ttfl_secret_pick")
      .select("cloture")
      .eq("soiree", date)
      .maybeSingle<{ cloture: string | null }>();
    return etatCloture(date, data?.cloture, aujourdhui, Date.now());
  } catch {
    return OUVERTE;
  }
}

/** Message de refus si la soirée est close, sinon null. À appeler avant toute écriture d'un pick. */
export async function refusCloture(supabase: unknown, date: string, aujourdhui: string): Promise<string | null> {
  const e = await lireCloture(supabase, date, aujourdhui);
  return e.etat === "close" ? messageCloture(e) : null;
}
