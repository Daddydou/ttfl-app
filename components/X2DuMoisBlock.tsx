import { createClient } from "@/lib/supabase/server";
import { aujourdhuiNY } from "@/lib/planning";
import { maintenantMs as heureServeur } from "@/lib/plan30";
import { chargerSecret, soireeSecrete } from "@/lib/secret";
import { COMPTES_X2 } from "@/lib/x2";
import { lireLignesResumeX2, lireX2VusSurSite, resumerX2, synthetiser } from "@/lib/x2-resume";
import { X2DuMois } from "@/components/X2DuMois";

// Bloc serveur (à mettre dans un <Suspense>) : x2 du mois de chaque compte. Le pick secret du compte 02 reste masqué.
// Deux sources : ttfl_x2 (ce qui est voulu / posé) et, en filet de sécurité, les x2 que le robot a VUS sur le site
// (ttfl_envois.bonus_x2) : si les deux se contredisent, c'est le site qui a raison (cas du 23/11/2026).
export async function X2DuMoisBlock() {
  const supabase = await createClient();
  const aujourdhui = aujourdhuiNY();
  const [lignes, vus, secret] = await Promise.all([
    lireLignesResumeX2(supabase, aujourdhui),
    lireX2VusSurSite(supabase, aujourdhui),
    chargerSecret(supabase, aujourdhui),
  ]);
  const maintenant = heureServeur();
  const resume = resumerX2(
    lignes,
    aujourdhui,
    (compte, date) => soireeSecrete(secret, compte, date, aujourdhui, maintenant),
    COMPTES_X2,
    vus,
  );
  return <X2DuMois resume={resume} synthese={synthetiser(resume, aujourdhui)} />;
}
