import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { chargerClassementConference, libelleRang, libelleRangLong, lireClassementEspn } from "@/lib/classement-conference";
import type { MatchVainqueur } from "@/lib/vainqueurs";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/actions", () => ({ choisirVainqueur: vi.fn(), revenirAuFavori: vi.fn() }));
const { VainqueursListe } = await import("@/components/VainqueursListe");

const entree = (displayName: string, seed: number, overall: string) => ({
  team: { displayName },
  stats: [
    { name: "playoffSeed", value: seed, displayValue: String(seed) },
    { name: "overall", displayValue: overall },
  ],
});

// Forme réduite de la réponse d'ESPN (les vrais noms de conférence y sont « Eastern/Western Conference »).
const ESPN = {
  children: [
    { name: "Eastern Conference", abbreviation: "East", standings: { entries: [entree("Boston Celtics", 2, "16-8"), entree("Miami Heat", 1, "16-8")] } },
    { name: "Western Conference", abbreviation: "West", standings: { entries: [entree("Memphis Grizzlies", 5, "17-9"), entree("LA Clippers", 14, "5-18")] } },
  ],
};

describe("lireClassementEspn", () => {
  it("lit le rang officiel (playoffSeed) et la conférence, l'Ouest n'est pas pris pour l'Est", () => {
    const c = lireClassementEspn(ESPN);
    expect(c["Memphis Grizzlies"]).toEqual({ rang: 5, conference: "Ouest", bilan: "17-9" });
    expect(c["Boston Celtics"]).toEqual({ rang: 2, conference: "Est", bilan: "16-8" });
    expect(c["Miami Heat"].rang).toBe(1);
  });

  it("traduit « LA Clippers » vers « Los Angeles Clippers »", () => {
    expect(lireClassementEspn(ESPN)["Los Angeles Clippers"]?.rang).toBe(14);
    expect(lireClassementEspn(ESPN)["LA Clippers"]).toBeUndefined();
  });

  it("ignore tout ce qui est illisible, sans jamais lever d'erreur", () => {
    expect(lireClassementEspn(null)).toEqual({});
    expect(lireClassementEspn({})).toEqual({});
    expect(lireClassementEspn({ children: [{ name: "Autre", standings: { entries: [entree("X", 1, "1-0")] } }] })).toEqual({});
    expect(lireClassementEspn({ children: [{ name: "Eastern Conference", standings: { entries: [{ team: { displayName: "X" }, stats: [] }] } }] })).toEqual({});
  });
});

describe("libellés", () => {
  it("compact (1er, 4e + E/O) et long", () => {
    expect(libelleRang({ rang: 1, conference: "Est", bilan: null })).toBe("1er E");
    expect(libelleRang({ rang: 5, conference: "Ouest", bilan: "17-9" })).toBe("5e O");
    expect(libelleRangLong({ rang: 5, conference: "Ouest", bilan: "17-9" })).toBe("5e de la conférence Ouest (17-9)");
  });
});

describe("chargerClassementConference", () => {
  it("renvoie {} si ESPN est injoignable ou répond une erreur", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("réseau")));
    expect(await chargerClassementConference()).toEqual({});
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, json: async () => ESPN }));
    expect(await chargerClassementConference()).toEqual({});
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ESPN }));
    expect((await chargerClassementConference())["Boston Celtics"].rang).toBe(2);
    vi.unstubAllGlobals();
  });
});

describe("<VainqueursListe /> : rang dans la conférence", () => {
  const match: MatchVainqueur = {
    event_id: "e1", game_date: "2026-12-12", commence_time: "2026-12-12T22:10:00Z", equipe_dom: "Memphis Grizzlies",
    equipe_ext: "Milwaukee Bucks", abbr_dom: "MEM", abbr_ext: "MIL", prob_dom: 0.75, cote_dom: 1.3, cote_ext: 3.4, nb_books: 6,
    favori: "dom", serre: false, releve_le: "2026-12-12T14:00:00Z", resultat: null,
  };
  const classement = lireClassementEspn(ESPN);

  it("affiche le rang à côté du nom de l'équipe, rien pour une équipe sans rang", () => {
    render(<VainqueursListe matchs={[match]} choix={[]} classement={classement} maintenantMs={Date.parse("2026-12-12T10:00:00Z")} />);
    expect(screen.getByText("5e O")).toBeTruthy();
    expect(screen.getByTitle("5e de la conférence Ouest (17-9)")).toBeTruthy();
    expect(screen.queryByText(/ E$/)).toBeNull(); // Milwaukee absent du classement fourni
  });

  it("fonctionne sans classement (ESPN indisponible)", () => {
    render(<VainqueursListe matchs={[match]} choix={[]} maintenantMs={Date.parse("2026-12-12T10:00:00Z")} />);
    expect(screen.getByText("Memphis Grizzlies")).toBeTruthy();
    expect(screen.queryByText("5e O")).toBeNull();
  });
});
