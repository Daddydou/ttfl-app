// Chargement de l'Agenda (refonte du 20/12/2026). Lecture seule, toutes les requêtes en parallèle.
import type { SupabaseClient } from "@supabase/supabase-js";
import { construireAgenda, type CaseAgenda, type EnvoiAgenda, type PickAgenda } from "@/lib/agenda";
import { formuleChoisie, maintenantMs, type JourPlan30, type TtflPlan30 } from "@/lib/plan30";
import { chargerSecret, masquerLignes, soireeSecrete, type EtatSecret } from "@/lib/secret";
import { construireCarteX2, lireLignesX2 } from "@/lib/x2-affichage";
import { lireOuts } from "@/lib/outs";
import { JOURS_CYCLE, ajouterJours } from "@/lib/planning";
import type { Mode } from "@/lib/types";

// Formule affichée pour chaque compte : celle que le moteur utilise vraiment pour poser ses picks.
export const PROFIL_DU_COMPTE: Record<string, string> = { "02": "prudent", "13": "ambitieux" };

export interface AgendaCharge {
  cases: CaseAgenda[];
  picks: PickAgenda[]; // picks visibles (soirées secrètes du compte 02 retirées), de J-31 à la fin de la fenêtre
  outs: Record<string, string>;
  secret: EtatSecret;
  calculeLe: string | null; // heure du dernier Plan 30 lu
}

export function plansRetenus(plans: TtflPlan30[]): { jours: Record<string, JourPlan30[]>; calculeLe: string | null } {
  const parCompte = new Map<string, TtflPlan30[]>();
  for (const p of plans) parCompte.set(p.compte, [...(parCompte.get(p.compte) ?? []), p]);
  const jours: Record<string, JourPlan30[]> = {};
  let calculeLe: string | null = null;
  for (const [compte, liste] of parCompte) {
    const p = formuleChoisie(liste, PROFIL_DU_COMPTE[compte] ?? null);
    if (!p) continue;
    jours[compte] = p.jours ?? [];
    if (!calculeLe || p.calcule_le > calculeLe) calculeLe = p.calcule_le;
  }
  return { jours, calculeLe };
}

export async function chargerAgenda(
  supabase: SupabaseClient,
  { mode, aujourdhui, dates }: { mode: Mode; aujourdhui: string; dates: string[] },
): Promise<AgendaCharge> {
  const fin = dates[dates.length - 1] ?? aujourdhui;
  const [picksRes, envoisRes, plansRes, lignesX2, secret, outs] = await Promise.all([
    supabase
      .from("ttfl_picks")
      .select("compte,pick_date,player")
      .eq("mode", mode)
      .gte("pick_date", ajouterJours(aujourdhui, -(JOURS_CYCLE + 1)))
      .lte("pick_date", fin)
      .order("pick_date", { ascending: true })
      .limit(1000)
      .returns<PickAgenda[]>(),
    supabase
      .from("ttfl_envois")
      .select("compte,pick_date,joueur,joueur_site,statut,message")
      .eq("mode", mode)
      .gte("pick_date", aujourdhui)
      .lte("pick_date", fin)
      .limit(1000)
      .returns<EnvoiAgenda[]>(),
    supabase.from("ttfl_plan30").select("compte,profil,debut,reference,calcule_le,total_projection,reglages,jours").returns<TtflPlan30[]>(),
    lireLignesX2(supabase, aujourdhui),
    chargerSecret(supabase, aujourdhui),
    lireOuts(supabase, aujourdhui),
  ]);
  const maintenant = maintenantMs();
  const estSecret = (compte: string, date: string) => soireeSecrete(secret, compte, date, aujourdhui, maintenant);
  const picks = masquerLignes(picksRes.data ?? [], secret, aujourdhui, maintenant);
  const envois = (envoisRes.data ?? []).filter((e) => !estSecret(e.compte, e.pick_date));
  const { jours, calculeLe } = plansRetenus(plansRes.data ?? []);
  const cases = construireAgenda({
    dates,
    picks,
    envois,
    plans: jours,
    x2: construireCarteX2(lignesX2, { etat: secret, aujourdhui, maintenantMs: maintenant }),
    outs,
    estSecret,
  });
  return { cases, picks, outs, secret, calculeLe };
}
