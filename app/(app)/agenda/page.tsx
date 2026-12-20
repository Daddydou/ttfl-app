import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/PageHeader";
import { Aide } from "@/components/ui/Aide";
import { GrilleAgenda } from "@/components/agenda/GrilleAgenda";
import { VueCompte } from "@/components/agenda/VueCompte";
import { RechercheJoueur } from "@/components/agenda/RechercheJoueur";
import { chargerAgenda, PROFIL_DU_COMPTE } from "@/lib/agenda-data";
import {
  COMPTES_AGENDA,
  JOURS_GRILLE,
  casesDuCompte,
  datesDepuis,
  datesVueCompte,
  positionsJoueur,
  suggestionsJoueurs,
  voisins,
} from "@/lib/agenda";
import { aujourdhuiNY, normaliserNom } from "@/lib/planning";
import type { Mode } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Agenda — TTFL" };

// AGENDA (refonte du 20/12/2026) : qui est prévu, sur quel compte, quels soirs. LECTURE SEULE : pour changer un joueur,
// chaque soirée renvoie vers les Conseillés du compte (mêmes règles, même case x2 que partout ailleurs).
//   /agenda               → grille 13 comptes × 14 soirées
//   /agenda?compte=08     → un compte, soirée par soirée jusqu'à la fin du mois (balayer pour changer de compte)
//   /agenda?joueur=Curry  → où est ce joueur sur les 13 comptes, et quand redevient-il libre
export default async function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<{ compte?: string; joueur?: string; mode?: string }>;
}) {
  const { compte: compteParam, joueur: rechercheBrute, mode: modeParam } = await searchParams;
  const mode: Mode = modeParam === "playoffs" ? "playoffs" : "regular";
  const aujourdhui = aujourdhuiNY();
  const compte = compteParam && COMPTES_AGENDA.includes(compteParam) ? compteParam : null;
  const recherche = (rechercheBrute ?? "").trim().slice(0, 60);
  const dates = compte ? datesVueCompte(aujourdhui) : datesDepuis(aujourdhui, JOURS_GRILLE);

  const supabase = await createClient();
  const agenda = await chargerAgenda(supabase, { mode, aujourdhui, dates });

  // Recherche : le nom connu le plus proche (picks des 30 derniers jours, picks prévus, joueurs des plans).
  const noms = [
    ...new Set([...agenda.picks.map((p) => p.player), ...agenda.cases.flatMap((c) => (c.joueur ? [c.joueur] : []))]),
  ].sort((a, b) => a.localeCompare(b, "fr"));
  const trouve = recherche
    ? (noms.find((n) => normaliserNom(n) === normaliserNom(recherche)) ?? suggestionsJoueurs(recherche, noms, 1)[0] ?? null)
    : null;

  const v = compte ? voisins(compte) : null;
  const formule = compte
    ? ({ prudent: "Prudente", equilibre: "Équilibrée", ambitieux: "Ambitieuse" } as Record<string, string>)[
        PROFIL_DU_COMPTE[compte] ?? ""
      ] ?? (compte === "01" ? "par défaut (tu choisis toi-même)" : "Prudente")
    : null;

  return (
    <div className="space-y-5">
      <PageHeader
        titre="Agenda"
        sousTitre={compte ? "Soirée par soirée, jusqu'à la fin du mois" : "Les 13 comptes sur les 14 prochaines soirées"}
        action={<Aide fiche="agenda" />}
      />

      <nav aria-label="Comptes" className="-mx-4 overflow-x-auto px-4 pb-1">
        <ul className="flex gap-2">
          <li className="shrink-0">
            <Link href="/agenda" className={`chip block ${!compte ? "chip-on" : ""}`} aria-current={!compte ? "page" : undefined}>
              Grille
            </Link>
          </li>
          {COMPTES_AGENDA.map((c) => (
            <li key={c} className="shrink-0">
              <Link
                href={`/agenda?compte=${c}`}
                className={`chip num block ${compte === c ? "chip-on" : ""}`}
                aria-current={compte === c ? "page" : undefined}
              >
                {c}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {compte && v ? (
        <VueCompte
          compte={compte}
          cases={casesDuCompte(agenda.cases, compte)}
          aujourdhui={aujourdhui}
          precedent={v.precedent}
          suivant={v.suivant}
          formule={formule}
        />
      ) : (
        <GrilleAgenda cases={agenda.cases} dates={dates} comptes={COMPTES_AGENDA} aujourdhui={aujourdhui} />
      )}

      <RechercheJoueur
        valeur={recherche}
        noms={noms}
        joueur={trouve}
        positions={trouve ? positionsJoueur(trouve, agenda.picks, aujourdhui) : []}
        aujourdhui={aujourdhui}
      />

      <div className="flex flex-wrap gap-2 text-[14px]">
        <Link href="/picks" className="btn btn-secondary">
          Mes picks (saisie, historique)
        </Link>
        <Link href="/equipe" className="btn btn-secondary">
          Semaine de l&apos;équipe
        </Link>
      </div>
      {agenda.calculeLe && (
        <p className="text-[12px] text-fg-faint">
          Plans calculés le{" "}
          {new Date(agenda.calculeLe).toLocaleString("fr-FR", {
            timeZone: "Europe/Paris",
            day: "2-digit",
            month: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
          })}
          . Les cases « plan » ne sont que des propositions : rien n&apos;est posé tant qu&apos;elles ne passent pas en « à envoyer ».
        </p>
      )}
    </div>
  );
}
