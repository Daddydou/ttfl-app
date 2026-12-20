// Boîte « À traiter » de l'accueil (refonte du 20/12/2026). Logique PURE, testable seule.
//
// Rassemble ce qui demande une action dans les prochains jours, à partir de l'Agenda (lib/agenda.ts) et des x2 déjà
// utilisés (lib/x2-utilises.ts). Les alertes de ce soir (pick devenu Out / Questionable, avec remplaçant proposé) et
// les alertes système (cookies, moteur) restent gérées par leurs composants existants : pas de doublon ici.
import { ajouterJours, joursEntre } from "@/lib/planning";
import { libelleOut } from "@/lib/outs";
import type { CaseAgenda } from "@/lib/agenda";
import type { X2Utilises } from "@/lib/x2-utilises";

export interface ATraiter {
  id: string;
  ton: "danger" | "warn" | "info";
  texte: string;
  href: string;
}

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const MOIS_X2 = new Set([11, 12, 1, 2, 3, 4]); // x2 de novembre à avril
export const JOURS_AVANT_RAPPEL_X2 = 7; // comptes automatiques : rappel seulement à la fin du mois

const quand = (date: string, aujourdhui: string): string => {
  const n = joursEntre(aujourdhui, date);
  if (n === 0) return "ce soir";
  if (n === 1) return "demain";
  return `le ${date.slice(8, 10)}/${date.slice(5, 7)}`;
};

const lienCompte = (compte: string, date: string) => `/agenda?compte=${compte}#j-${date}`;

export function aTraiter({
  cases,
  aujourdhui,
  x2Utilises,
  comptesX2Manuels = ["01"],
  comptesX2Auto = ["02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12", "13"],
  horizonVide = 1,
  horizonOut = 3,
}: {
  cases: CaseAgenda[];
  aujourdhui: string;
  x2Utilises?: X2Utilises;
  comptesX2Manuels?: string[];
  comptesX2Auto?: string[];
  horizonVide?: number; // cases vides signalées jusqu'à J+horizonVide (ce soir et demain par défaut)
  horizonOut?: number; // picks déjà posés sur un joueur Out, de J+1 à J+horizonOut (ce soir : alertes existantes)
}): ATraiter[] {
  const items: ATraiter[] = [];
  const limiteVide = ajouterJours(aujourdhui, horizonVide);
  const limiteOut = ajouterJours(aujourdhui, horizonOut);

  for (const c of cases) {
    if (c.date < aujourdhui || c.etat === "secret") continue;
    if (c.probleme) {
      items.push({ id: `pb-${c.compte}-${c.date}`, ton: "danger", texte: `Compte ${c.compte} · ${quand(c.date, aujourdhui)} : ${c.probleme}`, href: lienCompte(c.compte, c.date) });
    }
    if ((c.etat === "vide" || c.etat === "plan") && c.date <= limiteVide) {
      items.push({
        id: `vide-${c.compte}-${c.date}`,
        ton: c.date === aujourdhui ? "danger" : "warn",
        texte: `Compte ${c.compte} · ${quand(c.date, aujourdhui)} : aucun pick${c.etat === "plan" && c.joueur ? ` (le plan propose ${c.joueur})` : ""}`,
        href: lienCompte(c.compte, c.date),
      });
    }
    if ((c.etat === "pose" || c.etat === "prevu") && c.joueur && c.outDepuis && c.date > aujourdhui && c.date <= limiteOut) {
      items.push({
        id: `out-${c.compte}-${c.date}`,
        ton: "warn",
        texte: `Compte ${c.compte} · ${quand(c.date, aujourdhui)} : ${c.joueur} est ${libelleOut(c.outDepuis, aujourdhui).toLowerCase()}`,
        href: lienCompte(c.compte, c.date),
      });
    }
  }

  // x2 du mois pas encore posé.
  const mois = Number(aujourdhui.slice(5, 7));
  if (x2Utilises && MOIS_X2.has(mois)) {
    const cleMois = aujourdhui.slice(0, 7);
    const [a, m] = aujourdhui.split("-").map(Number);
    const finMois = new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
    const restants = joursEntre(aujourdhui, finMois) + 1;
    const sansX2 = (c: string) => !x2Utilises[`${c}|${cleMois}`];
    for (const c of comptesX2Manuels.filter(sansX2)) {
      items.push({
        id: `x2-${c}`,
        ton: restants <= JOURS_AVANT_RAPPEL_X2 ? "warn" : "info",
        texte: `x2 de ${MOIS[mois - 1]} pas encore posé sur le compte ${c} (${restants} jour${restants > 1 ? "s" : ""} restant${restants > 1 ? "s" : ""})`,
        href: c === "01" ? "/ce-soir?pour=c01" : lienCompte(c, aujourdhui),
      });
    }
    const auto = comptesX2Auto.filter(sansX2);
    if (restants <= JOURS_AVANT_RAPPEL_X2 && auto.length > 0) {
      items.push({
        id: "x2-auto",
        ton: "info",
        texte: `x2 de ${MOIS[mois - 1]} pas encore posé (automatique) : compte${auto.length > 1 ? "s" : ""} ${auto.join(", ")}`,
        href: "/admin/x2",
      });
    }
  }

  const rang = { danger: 0, warn: 1, info: 2 } as const;
  return items.sort((x, y) => rang[x.ton] - rang[y.ton]);
}
