"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { construireEquipe, type Conseil, type Selection } from "@/lib/fantasy";
import type { ActionResult } from "@/app/actions";

// Enregistre l'équipe réellement jouée (aucun envoi vers le jeu). Possible aussi après le premier match : c'est ce qui permet
// de corriger ou de compléter une semaine oubliée, et le moteur en déduit les joueurs déjà utilisés.
export async function enregistrerEquipe(semaine: string, selection: Selection): Promise<ActionResult> {
  const supabase = await createClient();
  const { data, error: lecture } = await supabase
    .from("ttfl_fantasy_conseils")
    .select("donnees")
    .eq("semaine", semaine)
    .maybeSingle<{ donnees: Conseil }>();
  if (lecture || !data) return { ok: false, error: lecture?.message ?? "Cette semaine n'est pas encore calculée." };

  const equipe = construireEquipe(data.donnees, selection);
  if (!equipe.ok) return equipe;
  const { error } = await supabase.from("ttfl_fantasy_equipes").upsert(
    { semaine, titulaires: equipe.titulaires, sixieme: equipe.sixieme, maj_le: new Date().toISOString() },
    { onConflict: "semaine" },
  );
  if (error) return { ok: false, error: error.message };
  revalidatePath("/fantasy");
  return { ok: true, message: "Équipe enregistrée." };
}
