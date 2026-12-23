"use server";

import { createClient } from "@/lib/supabase/server";
import { lireCloture, messageCloture } from "@/lib/cloture";
import { aujourdhuiNY } from "@/lib/planning";

// Lue à l'ouverture d'une feuille de confirmation : l'avertissement à montrer, ou null.
export async function avertissementCloture(date: string): Promise<string | null> {
  const supabase = await createClient();
  return messageCloture(await lireCloture(supabase, date, aujourdhuiNY()));
}
