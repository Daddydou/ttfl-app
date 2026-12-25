"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { Mode, PlayerStatus, TtflManualAbsent } from "@/lib/types";
import { COMPTE_REF } from "@/lib/compte";
import { validerAffectations } from "@/lib/repartition";
import { appliquerBlesses, type StatutBlesse } from "@/lib/blesses";
import { absentsActifs } from "@/lib/conseilles";
import { remplacerFuturs, soireesFutures, type Remplacement } from "@/lib/futurs";
import { cleCompacte, cleQuestionable, questionablesDepuis } from "@/lib/questionables";
import { chargerSecret, refusSecret } from "@/lib/secret";
import { refusCloture } from "@/lib/cloture";
import { chargerLignesX2, ecrireX2, messageEcartes, separerX2DejaPoses, verifierX2, type AffectationX2 } from "@/lib/x2-pose";
import type { LigneX2 } from "@/lib/x2";
import {
  COMPTES_EQUIPE,
  COMPTE_VALIDE,
  JOURS_CYCLE,
  ajouterJours,
  aujourdhuiNY,
  bloquesPourSoiree,
  normaliserNom,
  type PickLigne,
} from "@/lib/planning";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

// --- Picks -------------------------------------------------------------------

// Règle de priorité (27/10/2026) : indisponibilité (Out / Doubtful / absent) > pick validé par l'utilisateur > pré-pick.
// Un pick enregistré ici est un pick VALIDÉ : on efface la marque « auto » (pré-pick, remplacement du contrôle…) de la
// case, sinon valider le même joueur que le pré-pick le laisserait « provisoire » et le robot pourrait le rechoisir.
// Le compte 02 garde son fonctionnement propre (n°1 du Plan 30 + verrou « pick manuel validé »). Erreur ignorée : la
// marque est un confort, l'enregistrement du pick ne doit jamais échouer à cause d'elle.
async function retirerMarquesAuto(
  supabase: Awaited<ReturnType<typeof createClient>>,
  mode: Mode,
  pickDate: string,
  comptes: string[],
): Promise<void> {
  try {
    await supabase.from("ttfl_picks_auto").delete().eq("mode", mode).eq("pick_date", pickDate).in("compte", comptes);
  } catch {
    /* ignoré */
  }
}

// Règle « Questionable » (18/11/2026) : un pick Questionable qui joue APRÈS la clôture est remplacé automatiquement, SAUF
// si tu l'as posé à la main alors qu'il était déjà Questionable (tu l'as fait en connaissance de cause). On le note ici,
// à la pose : une ligne (soirée, compte, joueur) dans ttfl_garde_questionable, lue par le moteur et le robot. Elle ne vaut
// que pour CE joueur : si tu changes de joueur, elle ne protège plus le suivant. Si le joueur n'est PAS Questionable à
// la pose, la ligne est effacée : s'il le devient plus tard, la règle générale s'applique. Erreur ignorée (table absente,
// réseau) : l'enregistrement du pick ne doit jamais échouer à cause de ce confort.
async function noterGardesQuestionable(
  supabase: Awaited<ReturnType<typeof createClient>>,
  mode: Mode,
  pickDate: string,
  affectations: { compte: string; joueur: string }[],
): Promise<void> {
  try {
    const cles = [...new Set(affectations.map((a) => cleCompacte(a.joueur)))];
    const { data } = await supabase
      .from("ttfl_blesses_historique")
      .select("game_date,joueur_norm,statut")
      .eq("game_date", pickDate)
      .in("joueur_norm", cles)
      .order("id", { ascending: true })
      .returns<{ game_date: string; joueur_norm: string; statut: string }[]>();
    const questionables = new Set(questionablesDepuis(data ?? []));
    const gardes = affectations.filter((a) => questionables.has(cleQuestionable(pickDate, a.joueur)));
    const aEffacer = affectations.filter((a) => !gardes.includes(a)).map((a) => a.compte);
    if (gardes.length > 0) {
      await supabase
        .from("ttfl_garde_questionable")
        .upsert(
          gardes.map((a) => ({ mode, pick_date: pickDate, compte: a.compte, joueur: a.joueur })),
          { onConflict: "mode,pick_date,compte" },
        );
    }
    if (aEffacer.length > 0) {
      await supabase.from("ttfl_garde_questionable").delete().eq("mode", mode).eq("pick_date", pickDate).in("compte", aEffacer);
    }
  } catch {
    /* ignoré */
  }
}
// x2 demandé EN MÊME TEMPS que le pick (case « poser aussi le x2 » des écrans où l'on choisit un joueur, 23/11/2026).
// 1) controleX2 : vérifie la demande AVANT d'écrire le pick (joueur déjà x2 sur ce compte, soirée passée, mois hors saison…) :
//    si elle est refusée, rien n'est enregistré, l'écran garde ses choix. 2) poserX2ApresPick : écrit le x2 une fois le pick
//    enregistré. Le pick reste prioritaire : si l'écriture du x2 échoue, le pick est bien là et le message le dit.
async function controleX2(
  supabase: Awaited<ReturnType<typeof createClient>>,
  pickDate: string,
  affectations: AffectationX2[],
): Promise<{ erreur: string | null; lignes: LigneX2[]; gardees: AffectationX2[]; note: string }> {
  const { lignes, erreur } = await chargerLignesX2(supabase);
  if (erreur) return { erreur, lignes: [], gardees: [], note: "" };
  // x2 du mois déjà posé sur un compte : ce compte est écarté (le pick passe quand même), jamais déplacé.
  const { gardees, ecartes } = separerX2DejaPoses(affectations, lignes, pickDate);
  const erreurX2 = gardees.length > 0 ? verifierX2({ date: pickDate, aujourdhui: aujourdhuiNY(), affectations: gardees, lignes }) : null;
  return { erreur: erreurX2, lignes, gardees, note: messageEcartes(ecartes) };
}

async function poserX2ApresPick(
  supabase: Awaited<ReturnType<typeof createClient>>,
  pickDate: string,
  affectations: AffectationX2[],
  lignes: LigneX2[],
): Promise<string> {
  const res = await ecrireX2(supabase, pickDate, affectations, lignes);
  return res.ok ? res.message : `Pick enregistré, mais le x2 n'a pas pu être posé : ${res.error}`;
}

// Enregistre le pick du soir. La table a une contrainte unique (mode, pick_date, compte)
// donc un upsert : re-picker le même soir pour le même compte remplace, il n'y a qu'un
// pick par soir ET par compte (compte 01 par défaut = écrans actuels de l'application).
export async function pickPlayer(
  mode: Mode,
  pickDate: string,
  player: string,
  compte: string = COMPTE_REF,
): Promise<ActionResult> {
  const supabase = await createClient();
  const [refus, close] = await Promise.all([
    refusSecret(supabase, [compte], [pickDate], aujourdhuiNY()),
    refusCloture(supabase, pickDate, aujourdhuiNY()),
  ]);
  if (refus ?? close) return { ok: false, error: (refus ?? close)! };
  const { error } = await supabase
    .from("ttfl_picks")
    .upsert(
      { mode, pick_date: pickDate, player, compte },
      { onConflict: "mode,pick_date,compte" },
    );

  if (error) return { ok: false, error: error.message };
  await retirerMarquesAuto(supabase, mode, pickDate, [compte]);
  await noterGardesQuestionable(supabase, mode, pickDate, [{ compte, joueur: player }]);
  revalidatePath("/");
  revalidatePath("/ce-soir");
  revalidatePath("/picks");
  revalidatePath("/stats");
  return { ok: true, message: `${player} enregistré comme pick du ${pickDate}.` };
}

// Saisit (ou corrige) le score réel d'un pick a posteriori. Le PC recalculera
// ttfl_season_stats à son prochain push ; on met aussi à jour l'affichage ici.
export async function setScore(
  pickId: number,
  score: number | null,
): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("ttfl_picks")
    .update({ score })
    .eq("id", pickId);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/picks");
  revalidatePath("/stats");
  return { ok: true };
}

export async function deletePick(pickId: number): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("ttfl_picks").delete().eq("id", pickId);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/picks");
  revalidatePath("/stats");
  return { ok: true };
}

// --- Planning « Mes picks » : plusieurs soirées, plusieurs comptes -------------

export interface JoueurDuSoir {
  player: string;
  team: string | null;
  opponent: string | null;
  projection: number | null;
  status: PlayerStatus | null;
  source: "soir" | "avance";
}

type LigneProjection = {
  run_id: number;
  player: string;
  team: string | null;
  opponent: string | null;
  projection: number | null;
  status: PlayerStatus | null;
};

const DATE_ISO = /^\d{4}-\d{2}-\d{2}$/;

// Joueurs proposés pour une soirée : projections du dernier run « à l'avance » (tous les
// joueurs, cycle non appliqué), complétées et écrasées par le dernier run du push du soir
// (blessures fraîches, mais Top 10 seulement). Appelé à l'ouverture de la liste d'une soirée.
export async function listerJoueursDuSoir(
  mode: Mode,
  date: string,
): Promise<
  | { ok: true; joueurs: JoueurDuSoir[]; avanceSeule: boolean }
  | { ok: false; error: string }
> {
  if (!DATE_ISO.test(date)) return { ok: false, error: "Date invalide." };
  const supabase = await createClient();

  const [avance, soir] = await Promise.all([
    supabase
      .from("ttfl_runs")
      .select("id")
      .eq("mode", mode)
      .eq("game_date", date)
      .like("note", "AVANCE%")
      .order("computed_at", { ascending: false })
      .limit(1)
      .returns<{ id: number }[]>(),
    supabase
      .from("ttfl_runs")
      .select("id")
      .eq("mode", mode)
      .eq("game_date", date)
      .or("note.is.null,note.not.like.AVANCE*")
      .order("computed_at", { ascending: false })
      .limit(1)
      .returns<{ id: number }[]>(),
  ]);
  const erreurRuns = avance.error ?? soir.error;
  if (erreurRuns) return { ok: false, error: erreurRuns.message };

  const idAvance = avance.data?.[0]?.id;
  const idSoir = soir.data?.[0]?.id;
  const ids = [idAvance, idSoir].filter((x): x is number => typeof x === "number");
  if (ids.length === 0) return { ok: true, joueurs: [], avanceSeule: false };

  const { data, error } = await supabase
    .from("ttfl_projections")
    .select("run_id,player,team,opponent,projection,status")
    .in("run_id", ids)
    .returns<LigneProjection[]>();
  if (error) return { ok: false, error: error.message };

  // L'« avance » d'abord, le run du soir écrase (données plus fraîches).
  const parNom = new Map<string, JoueurDuSoir>();
  for (const idRun of [idAvance, idSoir]) {
    if (idRun === undefined) continue;
    const source = idRun === idAvance ? "avance" : "soir";
    for (const l of (data ?? []).filter((x) => x.run_id === idRun)) {
      parNom.set(normaliserNom(l.player), {
        player: l.player,
        team: l.team,
        opponent: l.opponent,
        projection: l.projection,
        status: l.status,
        source,
      });
    }
  }
  // Rapport de blessures de la soirée : un joueur Out / Doubtful absent du calcul du soir (le moteur l'écarte) survit
  // sinon avec le statut vide de l'ancien calcul « à l'avance » (cas Curry, 01/11/2026).
  const { data: blesses } = await supabase
    .from("ttfl_blesses")
    .select("joueur,joueur_norm,statut")
    .eq("game_date", date)
    .returns<{ joueur: string; joueur_norm: string; statut: StatutBlesse }[]>();
  const joueurs = appliquerBlesses([...parNom.values()], blesses ?? []).sort(
    (a, b) => (b.projection ?? -1) - (a.projection ?? -1),
  );
  return { ok: true, joueurs, avanceSeule: idSoir === undefined };
}

function comptesValides(comptes: string[]): string[] | null {
  const liste = [...new Set(comptes)];
  return liste.length > 0 && liste.every((c) => COMPTE_VALIDE.test(c)) ? liste : null;
}

// Joueur pris plus tôt que prévu (Conseillés, 25/12/2026) : qui le remplace les soirées suivantes où il était posé ?
// Refus net plutôt qu'une case vide : sans remplaçant, ou si le x2 est accroché à la soirée suivante, rien n'est écrit.
async function preparerRemplacements(
  supabase: Awaited<ReturnType<typeof createClient>>,
  mode: Mode,
  pickDate: string,
  joueur: string,
  comptes: string[],
): Promise<{ ok: true; remplacements: Remplacement[] } | { ok: false; error: string }> {
  // ±30 jours autour des soirées suivantes ; l'équipe entière pour respecter le plafond de comptes par joueur.
  const [picksRes, absentsRes, x2Res] = await Promise.all([
    supabase
      .from("ttfl_picks")
      .select("pick_date,player,compte")
      .eq("mode", mode)
      .in("compte", [...new Set([...comptes, ...COMPTES_EQUIPE])])
      .gte("pick_date", ajouterJours(pickDate, -JOURS_CYCLE))
      .lte("pick_date", ajouterJours(pickDate, 2 * JOURS_CYCLE))
      .returns<PickLigne[]>(),
    supabase.from("ttfl_manual_absents").select("*").returns<TtflManualAbsent[]>(),
    chargerLignesX2(supabase),
  ]);
  const erreur = picksRes.error?.message ?? absentsRes.error?.message ?? x2Res.erreur;
  if (erreur) return { ok: false, error: erreur };
  const picks = picksRes.data ?? [];
  const futurs = soireesFutures(picks, comptes, pickDate, joueur);

  const avecX2 = futurs.find((f) =>
    x2Res.lignes.some(
      (l) => l.compte === f.compte && String(l.pick_date).slice(0, 10) === f.date && (l.statut === "pose" || l.statut === "voulu"),
    ),
  );
  if (avecX2) {
    return {
      ok: false,
      error: `${joueur} porte le x2 du compte ${avecX2.compte} le ${avecX2.date}. Change d'abord ce pick ou ce x2.`,
    };
  }

  const dates = [...new Set(futurs.map((f) => f.date))];
  const listes = await Promise.all(dates.map((d) => listerJoueursDuSoir(mode, d)));
  const echec = listes.find((l) => !l.ok);
  if (echec && !echec.ok) return { ok: false, error: echec.error };
  const { remplacements, sansJoueur } = remplacerFuturs({
    joueur,
    date: pickDate,
    comptes,
    picks,
    candidats: Object.fromEntries(dates.map((d, i) => [d, listes[i].ok ? listes[i].joueurs : []])),
    absents: Object.fromEntries(dates.map((d) => [d, absentsActifs(absentsRes.data ?? [], d)])),
  });
  if (sansJoueur.length > 0) {
    const s = sansJoueur[0];
    return {
      ok: false,
      error: `${joueur} est posé le ${s.date} sur le compte ${s.compte} et aucun autre joueur n'est libre ce soir-là. Change d'abord ce pick.`,
    };
  }
  return { ok: true, remplacements };
}

// Les remplaçants sont des pré-picks : le moteur peut encore les changer quand il recalcule le Plan 30. Erreur ignorée :
// sans la marque, le remplaçant reste simplement en place.
async function marquerPrePicks(
  supabase: Awaited<ReturnType<typeof createClient>>,
  mode: Mode,
  remplacements: Remplacement[],
): Promise<void> {
  if (remplacements.length === 0) return;
  try {
    await supabase.from("ttfl_picks_auto").upsert(
      remplacements.map((r) => ({ mode, pick_date: r.date, compte: r.compte, player: r.player, origine: "pre_pick" })),
      { onConflict: "mode,pick_date,compte" },
    );
  } catch {
    /* ignoré */
  }
}

// Enregistre le pick d'une soirée pour une liste de comptes (une zone). C'est l'état VOULU :
// le robot du PC le compare ensuite à ce qui est posé sur le site TTFL.
export async function pickPlayerComptes(
  mode: Mode,
  pickDate: string,
  player: string,
  comptes: string[],
  avecX2: boolean = false, // pose aussi le x2 du mois sur ce joueur, pour chacun de ces comptes
  deplacerFuturs: boolean = false, // Conseillés : s'il est posé une soirée SUIVANTE, un autre joueur l'y remplace
): Promise<ActionResult> {
  if (mode !== "regular") {
    return { ok: false, error: "Le planning est disponible en saison régulière." };
  }
  const joueur = player.trim();
  const liste = comptesValides(comptes);
  if (!DATE_ISO.test(pickDate)) return { ok: false, error: "Date invalide." };
  if (!joueur || joueur.length > 80) return { ok: false, error: "Joueur invalide." };
  if (!liste) return { ok: false, error: "Comptes invalides." };

  const supabase = await createClient();
  const [refus, close] = await Promise.all([
    refusSecret(supabase, liste, [pickDate], aujourdhuiNY()),
    refusCloture(supabase, pickDate, aujourdhuiNY()),
  ]);
  if (refus ?? close) return { ok: false, error: (refus ?? close)! };

  // Cycle de 30 jours revérifié côté serveur : l'écran désactive déjà ces joueurs, mais la
  // liste affichée peut être périmée (autre appareil, pick remonté du site entre-temps).
  const { data: voisins, error: errVoisins } = await supabase
    .from("ttfl_picks")
    .select("pick_date,player,compte")
    .eq("mode", mode)
    .in("compte", liste)
    .gte("pick_date", ajouterJours(pickDate, -JOURS_CYCLE))
    .lte("pick_date", ajouterJours(pickDate, JOURS_CYCLE))
    .returns<PickLigne[]>();
  if (errVoisins) return { ok: false, error: errVoisins.message };

  const futurs = deplacerFuturs ? soireesFutures(voisins ?? [], liste, pickDate, joueur) : [];
  const etatFuturs = futurs.length > 0 ? await chargerSecret(supabase, aujourdhuiNY()) : null;
  // Compte secret : jamais de déplacement (le message ou le remplaçant trahirait son pick), le refus masqué s'applique.
  const deplacer = futurs.length > 0 && !(etatFuturs?.actif && liste.includes(etatFuturs.compte));
  const bloquants = deplacer ? (voisins ?? []).filter((p) => p.pick_date <= pickDate) : (voisins ?? []);
  const bloques = bloquesPourSoiree(bloquants, liste, pickDate)[normaliserNom(joueur)];
  if (bloques && bloques.length > 0) {
    // Compte secret concerné : le détail (quel compte, donc quel pick voisin) pourrait trahir un pick encore secret.
    const etatSecret = await chargerSecret(supabase, aujourdhuiNY());
    if (etatSecret.actif && liste.includes(etatSecret.compte)) {
      return { ok: false, error: `${joueur} est refusé par le cycle de ${JOURS_CYCLE} jours (détail masqué : pick secret).` };
    }
    return {
      ok: false,
      error: `${joueur} est déjà pické à ${JOURS_CYCLE} jours ou moins sur le(s) compte(s) ${bloques.join(", ")}.`,
    };
  }

  // x2 demandé avec le pick : refusé = rien n'est enregistré (le joueur ne change pas à moitié).
  const affectationsX2 = liste.map((compte) => ({ compte, joueur }));
  const x2 = avecX2 ? await controleX2(supabase, pickDate, affectationsX2) : null;
  if (x2?.erreur) return { ok: false, error: x2.erreur };

  let remplacements: Remplacement[] = [];
  if (deplacer) {
    const res = await preparerRemplacements(supabase, mode, pickDate, joueur, liste);
    if (!res.ok) return res;
    remplacements = res.remplacements;
  }

  // UNE seule écriture pour le pick et les soirées suivantes : le robot ne peut pas lire un état à moitié changé.
  const { error } = await supabase.from("ttfl_picks").upsert(
    [
      ...liste.map((compte) => ({ mode, pick_date: pickDate, player: joueur, compte, source: "app" })),
      ...remplacements.map((r) => ({ mode, pick_date: r.date, player: r.player, compte: r.compte, source: "app" })),
    ],
    { onConflict: "mode,pick_date,compte" },
  );
  if (error) return { ok: false, error: error.message };
  await retirerMarquesAuto(supabase, mode, pickDate, liste);
  await marquerPrePicks(supabase, mode, remplacements);
  await noterGardesQuestionable(supabase, mode, pickDate, liste.map((compte) => ({ compte, joueur })));
  const messageX2 = x2
    ? [x2.gardees.length > 0 ? await poserX2ApresPick(supabase, pickDate, x2.gardees, x2.lignes) : "", x2.note].filter(Boolean).join(" ")
    : null;

  revalidatePath("/");
  revalidatePath("/ce-soir");
  revalidatePath("/picks");
  revalidatePath("/stats");
  if (remplacements.length > 0) revalidatePath("/agenda");
  if (messageX2) revalidatePath("/admin", "layout");
  const messageFuturs = remplacements.map((r) => ` Compte ${r.compte}, ${r.date} : ${r.player} à sa place.`).join("");
  return {
    ok: true,
    message: `${joueur} enregistré le ${pickDate} pour ${liste.length} compte(s).${messageFuturs}${messageX2 ? ` ${messageX2}` : ""}`,
  };
}

// --- « Pick manuel validé » du compte 02 --------------------------------------------
// Le compte 02 appartient à Claude : chaque soir il pose le n°1 de son Plan 30 recalculé, et le contrôle de 23h30 le
// remplace si son joueur est Out, Doubtful ou absent. Un pick VALIDÉ À LA MAIN échappe aux deux : tant que le joueur
// posé ce soir-là est celui du verrou, rien ne le remplace (le contrôle ne fait que signaler). Si tu changes de joueur,
// le verrou tombe de lui-même (il ne vaut que pour le joueur verrouillé). Lu par le moteur du PC (ttfl_verrous_pick).
// Depuis le 2026-10-18, le compte 13 (formule Ambitieuse) fonctionne comme le 02 : même verrou.
const COMPTES_VERROU = ["02", "13"]; // pas exportée : un fichier "use server" n'exporte que des fonctions asynchrones

// Pose le joueur sur le compte 02 (ou 13) (cycle de 30 jours revérifié) ET le verrouille.
export async function verrouillerPickManuel(
  mode: Mode,
  pickDate: string,
  player: string,
  compte: string = "02",
  avecX2: boolean = false,
): Promise<ActionResult> {
  const joueur = player.trim();
  if (!COMPTES_VERROU.includes(compte)) return { ok: false, error: "Compte invalide." };
  if (!DATE_ISO.test(pickDate)) return { ok: false, error: "Date invalide." };
  if (!joueur || joueur.length > 80) return { ok: false, error: "Joueur invalide." };

  const pose = await pickPlayerComptes(mode, pickDate, joueur, [compte], avecX2);
  if (!pose.ok) return pose;

  const supabase = await createClient();
  const { error } = await supabase
    .from("ttfl_verrous_pick")
    .upsert({ compte, pick_date: pickDate, joueur }, { onConflict: "compte,pick_date" });
  if (error) return { ok: false, error: error.message };

  revalidatePath("/ce-soir");
  return {
    ok: true,
    message: `${joueur} validé à la main le ${pickDate} : aucun remplacement automatique.${avecX2 && pose.message ? ` ${pose.message}` : ""}`,
  };
}

// Retire le verrou : le plan reprend la main (le pick posé reste en place jusqu'au prochain calcul).
export async function deverrouillerPickManuel(pickDate: string, compte: string = "02"): Promise<ActionResult> {
  if (!COMPTES_VERROU.includes(compte)) return { ok: false, error: "Compte invalide." };
  if (!DATE_ISO.test(pickDate)) return { ok: false, error: "Date invalide." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("ttfl_verrous_pick")
    .delete()
    .eq("compte", compte)
    .eq("pick_date", pickDate);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/ce-soir");
  return { ok: true, message: `Verrou retiré : le compte ${compte} suit de nouveau le plan.` };
}

// --- Jeu « vainqueur de chaque match » ---------------------------------------------
// Le PC propose le favori des bookmakers (source « auto »). Un choix posé ici est « manuel » : le moteur ne l'écrase
// jamais. Plus aucun changement possible une fois le match commencé (règle du jeu : jusqu'au coup d'envoi).
async function matchNonCommence(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
): Promise<{ ok: true; favori: "dom" | "ext" | null } | { ok: false; error: string }> {
  const { data, error } = await supabase
    .from("ttfl_vainqueurs_matchs")
    .select("commence_time,favori")
    .eq("event_id", eventId)
    .maybeSingle<{ commence_time: string; favori: "dom" | "ext" | null }>();
  if (error) return { ok: false, error: error.message };
  if (!data) return { ok: false, error: "Match inconnu." };
  if (new Date(data.commence_time).getTime() <= Date.now()) {
    return { ok: false, error: "Le match a commencé : le pronostic est fermé." };
  }
  return { ok: true, favori: data.favori };
}

export async function choisirVainqueur(eventId: string, choix: "dom" | "ext"): Promise<ActionResult> {
  if (!eventId || eventId.length > 80 || (choix !== "dom" && choix !== "ext")) {
    return { ok: false, error: "Choix invalide." };
  }
  const supabase = await createClient();
  const match = await matchNonCommence(supabase, eventId);
  if (!match.ok) return match;
  const { error } = await supabase
    .from("ttfl_vainqueurs_choix")
    .upsert(
      { event_id: eventId, choix, source: "manuel", maj_le: new Date().toISOString() },
      { onConflict: "event_id" },
    );
  if (error) return { ok: false, error: error.message };
  revalidatePath("/vainqueurs");
  return { ok: true };
}

// Redonne la main au moteur : le choix redevient le favori (source « auto »).
export async function revenirAuFavori(eventId: string): Promise<ActionResult> {
  if (!eventId || eventId.length > 80) return { ok: false, error: "Match invalide." };
  const supabase = await createClient();
  const match = await matchNonCommence(supabase, eventId);
  if (!match.ok) return match;
  if (!match.favori) return { ok: false, error: "Pas encore de favori pour ce match." };
  const { error } = await supabase
    .from("ttfl_vainqueurs_choix")
    .upsert(
      { event_id: eventId, choix: match.favori, source: "auto", maj_le: new Date().toISOString() },
      { onConflict: "event_id" },
    );
  if (error) return { ok: false, error: error.message };
  revalidatePath("/vainqueurs");
  return { ok: true };
}

// Retire le pick d'une soirée pour une liste de comptes. Ne retire RIEN sur le site TTFL :
// si le pick y est déjà posé, le robot le signalera comme conflit.
export async function retirerPickComptes(
  mode: Mode,
  pickDate: string,
  comptes: string[],
): Promise<ActionResult> {
  const liste = comptesValides(comptes);
  if (!DATE_ISO.test(pickDate)) return { ok: false, error: "Date invalide." };
  if (!liste) return { ok: false, error: "Comptes invalides." };

  const supabase = await createClient();
  const [refus, close] = await Promise.all([
    refusSecret(supabase, liste, [pickDate], aujourdhuiNY()),
    refusCloture(supabase, pickDate, aujourdhuiNY()),
  ]);
  if (refus ?? close) return { ok: false, error: (refus ?? close)! };
  const { error } = await supabase
    .from("ttfl_picks")
    .delete()
    .eq("mode", mode)
    .eq("pick_date", pickDate)
    .in("compte", liste);
  if (error) return { ok: false, error: error.message };
  try {
    await supabase.from("ttfl_garde_questionable").delete().eq("mode", mode).eq("pick_date", pickDate).in("compte", liste);
  } catch {
    /* ignoré */
  }

  revalidatePath("/");
  revalidatePath("/ce-soir");
  revalidatePath("/picks");
  revalidatePath("/stats");
  return { ok: true };
}

// Enregistre une RÉPARTITION de la soirée : plusieurs joueurs, chacun sur son groupe de comptes
// (état VOULU, comme pickPlayerComptes). Le cycle de 30 jours est revérifié côté serveur, compte par compte,
// car l'écran qui a calculé la proposition peut être périmé.
export async function pickRepartition(
  mode: Mode,
  pickDate: string,
  groupes: { player: string; comptes: string[] }[],
  x2Comptes: string[] = [], // comptes qui reçoivent AUSSI le x2 du mois sur leur joueur de la répartition
): Promise<ActionResult> {
  if (mode !== "regular") {
    return { ok: false, error: "Le planning est disponible en saison régulière." };
  }
  if (!DATE_ISO.test(pickDate)) return { ok: false, error: "Date invalide." };
  const liste = [...new Set(groupes.flatMap((g) => g.comptes))].filter((c) => COMPTE_VALIDE.test(c));
  if (liste.length === 0) return { ok: false, error: "Comptes invalides." };

  const supabase = await createClient();
  const [refus, close] = await Promise.all([
    refusSecret(supabase, liste, [pickDate], aujourdhuiNY()),
    refusCloture(supabase, pickDate, aujourdhuiNY()),
  ]);
  if (refus ?? close) return { ok: false, error: (refus ?? close)! };
  const { data: voisins, error: errVoisins } = await supabase
    .from("ttfl_picks")
    .select("pick_date,player,compte")
    .eq("mode", mode)
    .in("compte", liste)
    .gte("pick_date", ajouterJours(pickDate, -JOURS_CYCLE))
    .lte("pick_date", ajouterJours(pickDate, JOURS_CYCLE))
    .returns<PickLigne[]>();
  if (errVoisins) return { ok: false, error: errVoisins.message };

  const probleme = validerAffectations(groupes, voisins ?? [], pickDate);
  if (probleme) return { ok: false, error: probleme };

  // x2 demandé sur certains comptes de la répartition : vérifié avant d'écrire quoi que ce soit.
  const affectationsX2 = groupes.flatMap((g) =>
    g.comptes.filter((c) => x2Comptes.includes(c)).map((compte) => ({ compte, joueur: g.player.trim() })),
  );
  const x2 = affectationsX2.length > 0 ? await controleX2(supabase, pickDate, affectationsX2) : null;
  if (x2?.erreur) return { ok: false, error: x2.erreur };

  const { error } = await supabase.from("ttfl_picks").upsert(
    groupes.flatMap((g) =>
      g.comptes.map((compte) => ({
        mode,
        pick_date: pickDate,
        player: g.player.trim(),
        compte,
        source: "app",
      })),
    ),
    { onConflict: "mode,pick_date,compte" },
  );
  if (error) return { ok: false, error: error.message };
  await retirerMarquesAuto(supabase, mode, pickDate, liste);
  await noterGardesQuestionable(
    supabase,
    mode,
    pickDate,
    groupes.flatMap((g) => g.comptes.map((compte) => ({ compte, joueur: g.player.trim() }))),
  );
  const messageX2 = x2
    ? [x2.gardees.length > 0 ? await poserX2ApresPick(supabase, pickDate, x2.gardees, x2.lignes) : "", x2.note].filter(Boolean).join(" ")
    : null;

  revalidatePath("/");
  revalidatePath("/ce-soir");
  revalidatePath("/picks");
  revalidatePath("/stats");
  if (messageX2) revalidatePath("/admin", "layout");
  return {
    ok: true,
    message: `Répartition enregistrée le ${pickDate} : ${groupes.length} joueur(s) pour ${liste.length} compte(s).${messageX2 ? ` ${messageX2}` : ""}`,
  };
}

// --- Absents manuels ---------------------------------------------------------

export async function addAbsent(
  player: string,
  dateDebut: string,
  dateFin: string | null,
  raison: string | null,
): Promise<ActionResult> {
  if (!player.trim()) return { ok: false, error: "Nom du joueur requis." };
  if (dateFin && dateFin < dateDebut)
    return { ok: false, error: "La date de fin précède la date de début." };

  const supabase = await createClient();
  const { error } = await supabase.from("ttfl_manual_absents").insert({
    player: player.trim(),
    date_debut: dateDebut,
    date_fin: dateFin,
    raison: raison?.trim() || null,
  });

  if (error) return { ok: false, error: error.message };
  revalidatePath("/absents");
  return { ok: true, message: `${player.trim()} ajouté aux absents.` };
}

export async function deleteAbsent(id: number): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("ttfl_manual_absents")
    .delete()
    .eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/absents");
  return { ok: true };
}
