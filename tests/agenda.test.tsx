import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  construireAgenda,
  datesDepuis,
  datesVueCompte,
  nomCourt,
  positionsJoueur,
  resumeSoiree,
  suggestionsJoueurs,
  voisins,
  type EntreeAgenda,
} from "@/lib/agenda";
import { outsDepuis, libelleOut } from "@/lib/outs";
import { aTraiter } from "@/lib/a-traiter";
import { comparer01, ecartAvecMeilleureFormule, PROFIL_TOI } from "@/lib/aide-01";
import { aRegarder, type MatchVainqueur } from "@/lib/vainqueurs";
import type { JourPlan30 } from "@/lib/plan30";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

const AUJ = "2026-12-20";

function jourPlan(date: string, joueur: string | null, statut: JourPlan30["statut"] = "plan", projection = 40): JourPlan30 {
  return { date, statut, joueur, equipe: null, adversaire: null, position: null, projection, nb_matchs: 5, alternatives: [] };
}

function entree(extra: Partial<EntreeAgenda> = {}): EntreeAgenda {
  return {
    dates: ["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-24"],
    comptes: ["01", "02", "08"],
    picks: [
      { compte: "08", pick_date: "2026-12-20", player: "Anthony Davis" },
      { compte: "08", pick_date: "2026-12-21", player: "Devin Booker" },
      { compte: "02", pick_date: "2026-12-20", player: "JOUEUR_SECRET" },
    ],
    envois: [
      { compte: "08", pick_date: "2026-12-20", joueur: "Anthony Davis", joueur_site: "Anthony Davis", statut: "confirme" },
      { compte: "08", pick_date: "2026-12-21", joueur: "Devin Booker", joueur_site: "Autre", statut: "confirme" },
      { compte: "01", pick_date: "2026-12-21", joueur: null, joueur_site: null, statut: "refuse", message: "0" },
    ],
    plans: {
      "08": [jourPlan("2026-12-20", "Anthony Davis", "valide"), jourPlan("2026-12-21", "Joel Embiid"), jourPlan("2026-12-22", "Kawhi Leonard")],
      "01": [jourPlan("2026-12-20", null, "aucun"), jourPlan("2026-12-22", "Stephen Curry")],
      "02": [jourPlan("2026-12-22", "PLAN_SECRET")],
    },
    estSecret: (compte, date) => compte === "02" && date >= AUJ,
    ...extra,
  };
}

describe("Agenda : construireAgenda", () => {
  const cases = construireAgenda(entree());
  const c = (compte: string, date: string) => cases.find((x) => x.compte === compte && x.date === date)!;

  it("posé = confirmé par le site avec le même joueur ; sinon « prévu »", () => {
    expect(c("08", "2026-12-20").etat).toBe("pose");
    expect(c("08", "2026-12-21").etat).toBe("prevu");
  });

  it("le plan propose un autre joueur que le pick prévu : signalé, sans remplacer le pick", () => {
    expect(c("08", "2026-12-21").joueur).toBe("Devin Booker");
    expect(c("08", "2026-12-21").planJoueur).toBe("Joel Embiid");
    expect(c("08", "2026-12-20").planJoueur).toBeNull(); // soirée validée : pas de proposition
  });

  it("case sans pick : proposition du plan, ou vide, ou pas de soirée", () => {
    expect(c("08", "2026-12-22")).toMatchObject({ etat: "plan", joueur: "Kawhi Leonard" });
    expect(c("01", "2026-12-20").etat).toBe("vide"); // date connue d'un plan
    expect(c("01", "2026-12-24").etat).toBe("sans_match"); // 24/12 : aucun plan ne connaît cette soirée
  });

  it("problème d'envoi remonté même sans pick", () => {
    expect(c("01", "2026-12-21").probleme).toBe("refusé par le site (0)");
  });

  it("compte secret : jamais de joueur, jamais de plan", () => {
    for (const d of ["2026-12-20", "2026-12-22"]) {
      expect(c("02", d)).toMatchObject({ etat: "secret", joueur: null, planJoueur: null });
    }
    expect(JSON.stringify(cases)).not.toContain("SECRET");
  });

  it("pastilles : ×2 du joueur, Out depuis", () => {
    const avec = construireAgenda(
      entree({
        x2: { "08|2026-12-20": { etat: "pose", player: "Anthony Davis" } },
        outs: { "devin booker": "2026-12-15" },
      }),
    );
    expect(avec.find((x) => x.compte === "08" && x.date === "2026-12-20")!.x2).toBe("pose");
    expect(avec.find((x) => x.compte === "08" && x.date === "2026-12-21")!.outDepuis).toBe("2026-12-15");
  });

  it("résumé d'une soirée", () => {
    expect(resumeSoiree(cases, "2026-12-20")).toEqual({ poses: 1, prevus: 0, vides: 1, secrets: 1 });
  });
});

describe("Agenda : dates, voisins, noms", () => {
  it("vue compte : jusqu'à la fin du mois, au moins 14 soirées", () => {
    expect(datesVueCompte("2026-12-20")).toHaveLength(14); // 12 jours restants < 14
    const d = datesVueCompte("2026-12-01");
    expect(d[0]).toBe("2026-12-01");
    expect(d[d.length - 1]).toBe("2026-12-31");
    expect(datesDepuis("2026-12-30", 3)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
  });
  it("comptes voisins en boucle", () => {
    expect(voisins("01")).toEqual({ precedent: "13", suivant: "02" });
    expect(voisins("13")).toEqual({ precedent: "12", suivant: "01" });
  });
  it("nom court", () => {
    expect(nomCourt("Victor Wembanyama")).toBe("Wembanyama");
    expect(nomCourt("Shai Gilgeous-Alexander")).toBe("Gilgeous-A.");
    expect(nomCourt("Jimmy Butler III")).toBe("Butler");
  });
});

describe("Agenda : recherche d'un joueur", () => {
  const picks = [
    { compte: "08", pick_date: "2026-11-21", player: "Victor Wembanyama" },
    { compte: "08", pick_date: "2026-12-23", player: "Victor Wembanyama" },
    { compte: "03", pick_date: "2026-11-01", player: "Victor Wembanyama" },
    { compte: "04", pick_date: "2026-12-10", player: "Victor Wembanyama" },
  ];
  it("prévu, dernier pick, et date où il redevient libre (30 jours)", () => {
    const p = positionsJoueur("Victor Wembanyama", picks, AUJ, ["03", "04", "08"]);
    expect(p.find((x) => x.compte === "08")).toMatchObject({ dernier: "2026-11-21", prevus: ["2026-12-23"], libreLe: "2027-01-22" });
    expect(p.find((x) => x.compte === "03")).toMatchObject({ dernier: "2026-11-01", libreLe: null });
    expect(p.find((x) => x.compte === "04")!.libreLe).toBe("2027-01-09");
  });
  it("suggestions sans accents ni doublons", () => {
    expect(suggestionsJoueurs("doncic", ["Luka Dončić", "Luka Doncic", "Nikola Jokić"])).toEqual(["Luka Dončić"]);
    expect(suggestionsJoueurs("a", ["Anthony Davis"])).toEqual([]);
  });
});

describe("Out depuis le …", () => {
  it("série en cours, rapport NBA prioritaire, trou de plus de 3 jours = nouvelle série", () => {
    const lignes = [
      { game_date: "2026-12-05", joueur: "A B", statut: "Out", source: "espn", vu_le: "1" },
      { game_date: "2026-12-12", joueur: "A B", statut: "Out", source: "espn", vu_le: "2" },
      { game_date: "2026-12-14", joueur: "A B", statut: "Out", source: "espn", vu_le: "3" },
      { game_date: "2026-12-19", joueur: "A B", statut: "Questionable", source: "espn", vu_le: "4" },
      { game_date: "2026-12-19", joueur: "A B", statut: "Out", source: "nba", vu_le: "3" },
      { game_date: "2026-12-18", joueur: "A B", statut: "Out", source: "nba", vu_le: "3" },
      { game_date: "2026-12-16", joueur: "A B", statut: "Out", source: "espn", vu_le: "3" },
      { game_date: "2026-12-19", joueur: "C D", statut: "Out", source: "espn", vu_le: "1" },
      { game_date: "2026-12-20", joueur: "C D", statut: "Probable", source: "espn", vu_le: "2" },
      { game_date: "2026-12-10", joueur: "E F", statut: "Out", source: "espn", vu_le: "1" },
    ];
    const o = outsDepuis(lignes, AUJ);
    expect(o["a b"]).toBe("2026-12-12");
    expect(o["c d"]).toBeUndefined(); // de nouveau probable
    expect(o["e f"]).toBeUndefined(); // dernier signalement trop ancien
    expect(libelleOut("2026-12-12", AUJ)).toBe("Out depuis le 12/12");
    expect(libelleOut(AUJ, AUJ)).toBe("Out ce soir");
  });
});

describe("À traiter", () => {
  it("cases vides proches, problèmes d'envoi, joueur Out les soirs suivants, x2 du mois", () => {
    const cases = construireAgenda(entree({ outs: { "kawhi leonard": "2026-12-18", "devin booker": "2026-12-18" } }));
    const items = aTraiter({ cases, aujourdhui: AUJ, x2Utilises: { "08|2026-12": "2026-12-20" }, comptesX2Auto: ["08", "13"] });
    const textes = items.map((i) => i.texte);
    expect(textes).toContain("Compte 01 · ce soir : aucun pick");
    expect(textes).toContain("Compte 01 · demain : refusé par le site (0)");
    expect(textes).toContain("Compte 08 · demain : Devin Booker est out depuis le 18/12");
    expect(textes.some((t) => t.startsWith("x2 de décembre pas encore posé sur le compte 01"))).toBe(true);
    expect(textes.some((t) => t.includes("13"))).toBe(false); // comptes auto : rappel seulement les 7 derniers jours
    expect(JSON.stringify(items)).not.toContain("SECRET");
    expect(items[0].ton).toBe("danger");
  });
  it("fin du mois : rappel x2 des comptes automatiques", () => {
    const items = aTraiter({ cases: [], aujourdhui: "2026-12-27", x2Utilises: {}, comptesX2Manuels: [], comptesX2Auto: ["02", "13"] });
    expect(items.map((i) => i.texte)).toEqual(["x2 de décembre pas encore posé (automatique) : comptes 02, 13"]);
  });
  it("pas de x2 en dehors de novembre → avril", () => {
    expect(aTraiter({ cases: [], aujourdhui: "2026-10-27", x2Utilises: {} })).toEqual([]);
  });
});

describe("Aide au compte 01", () => {
  it("mêmes soirées pour tout le monde, écart avec la meilleure formule", () => {
    const suivi = [
      { profil: "prudent", pick_date: "2026-12-18", joueur: "X", projection: 40, score_reel: 40 },
      { profil: "prudent", pick_date: "2026-12-19", joueur: "Y", projection: 40, score_reel: 30 },
      { profil: "ambitieux", pick_date: "2026-12-18", joueur: "Z", projection: 40, score_reel: 50 },
      { profil: "ambitieux", pick_date: "2026-12-19", joueur: "W", projection: 40, score_reel: 40 },
      { profil: "prudent", pick_date: AUJ, joueur: "AUJ", projection: 40, score_reel: null },
    ];
    const picks = [
      { pick_date: "2026-12-18", player: "A", score: 30 },
      { pick_date: "2026-12-19", player: "B", score: 34 },
      { pick_date: "2026-12-17", player: "C", score: 60 }, // pas de formule notée ce soir-là : hors comparaison
    ];
    const r = comparer01(suivi, picks, AUJ);
    expect(r.soirees).toBe(2);
    expect(r.formules.find((f) => f.profil === PROFIL_TOI)!.moyenne).toBe(32);
    expect(ecartAvecMeilleureFormule(r)).toEqual({ formule: "ambitieux", ecart: -13 });
  });
});

describe("Vainqueurs : matchs à regarder", () => {
  const base: MatchVainqueur = {
    event_id: "1",
    game_date: AUJ,
    commence_time: "2026-12-21T01:00:00Z",
    equipe_dom: "A",
    equipe_ext: "B",
    abbr_dom: "A",
    abbr_ext: "B",
    prob_dom: 0.6,
    cote_dom: 1.6,
    cote_ext: 2.4,
    nb_books: 5,
    favori: "dom",
    serre: false,
    releve_le: null,
    resultat: null,
  } as MatchVainqueur;
  const avant = Date.parse("2026-12-20T20:00:00Z");
  it("favori envoyé chez Thomas : rien à regarder ; serré ou pas encore chez Thomas : à regarder", () => {
    expect(aRegarder(base, undefined, { event_id: "1", cote: "dom", statut: null, maj_le: null }, avant)).toBe(false);
    expect(aRegarder({ ...base, serre: true }, undefined, { event_id: "1", cote: "dom", statut: null, maj_le: null }, avant)).toBe(true);
    expect(aRegarder(base, undefined, { event_id: "1", cote: null, statut: null, maj_le: null }, avant)).toBe(true);
    expect(aRegarder(base, undefined, undefined, avant)).toBe(false); // pas encore relu : on n'alarme pas
    expect(aRegarder(base, undefined, undefined, Date.parse("2026-12-21T02:00:00Z"))).toBe(false); // commencé
  });
});

describe("Écrans de l'Agenda", async () => {
  const { GrilleAgenda } = await import("@/components/agenda/GrilleAgenda");
  const { RechercheJoueur } = await import("@/components/agenda/RechercheJoueur");
  it("grille : la case secrète n'affiche aucun nom", () => {
    const e = entree();
    render(<GrilleAgenda cases={construireAgenda(e)} dates={e.dates} comptes={e.comptes!} aujourdhui={AUJ} />);
    expect(screen.getByText("Davis")).toBeInTheDocument();
    expect(screen.queryByText(/SECRET/)).not.toBeInTheDocument();
  });
  it("recherche : libre / libre le", () => {
    render(
      <RechercheJoueur
        valeur="wemby"
        noms={["Victor Wembanyama"]}
        joueur="Victor Wembanyama"
        positions={[
          { compte: "08", dernier: "2026-11-21", prevus: ["2026-12-23"], libreLe: "2027-01-22" },
          { compte: "03", dernier: null, prevus: [], libreLe: null },
        ]}
        aujourdhui={AUJ}
      />,
    );
    expect(screen.getByText("libre le 22/01")).toBeInTheDocument();
    expect(screen.getByText("libre")).toBeInTheDocument();
  });
});

describe("Vainqueurs : prochaine soirée non jouée", async () => {
  const { prochaineSoireeNonJouee } = await import("@/lib/vainqueurs");
  const m = (id: string, date: string, heure: string, resultat: "dom" | null = null) =>
    ({ event_id: id, game_date: date, commence_time: heure, resultat }) as unknown as MatchVainqueur;
  it("saute la veille jouée et la soirée en cours dont tous les matchs ont commencé", () => {
    const soirees = [
      { date: "2026-12-20", matchs: [m("a", "2026-12-20", "2026-12-21T00:00:00Z", "dom")] },
      { date: "2026-12-21", matchs: [m("b", "2026-12-21", "2026-12-22T00:00:00Z")] },
      { date: "2026-12-22", matchs: [m("c", "2026-12-22", "2026-12-23T00:00:00Z")] },
    ];
    expect(prochaineSoireeNonJouee(soirees, Date.parse("2026-12-21T09:00:00Z"))).toBe("2026-12-21");
    expect(prochaineSoireeNonJouee(soirees, Date.parse("2026-12-22T01:00:00Z"))).toBe("2026-12-22");
    expect(prochaineSoireeNonJouee(soirees, Date.parse("2026-12-24T01:00:00Z"))).toBeNull();
  });
});
