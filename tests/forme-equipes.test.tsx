import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { bilanForme, formeAvant, indexerForme, type ResultatPasse } from "@/lib/forme-equipes";
import { FormeEquipe } from "@/components/FormeEquipe";
import type { MatchVainqueur } from "@/lib/vainqueurs";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/actions", () => ({ choisirVainqueur: vi.fn(), revenirAuFavori: vi.fn() }));
const { VainqueursListe } = await import("@/components/VainqueursListe");

const p = (jour: number, dom: string, ext: string, resultat: "dom" | "ext" | null): ResultatPasse => ({
  commence_time: `2026-12-${String(jour).padStart(2, "0")}T01:00:00Z`,
  equipe_dom: dom,
  equipe_ext: ext,
  resultat,
});

const PASSES: ResultatPasse[] = [
  p(1, "MEM", "LAL", "dom"), // MEM gagne
  p(2, "BOS", "MEM", "dom"), // MEM perd (à l'extérieur)
  p(3, "MEM", "DEN", "ext"), // MEM perd
  p(4, "PHX", "MEM", "ext"), // MEM gagne (à l'extérieur)
  p(5, "MEM", "UTA", "dom"), // MEM gagne
  p(6, "MEM", "SAS", "ext"), // MEM perd
  p(7, "MEM", "OKC", null), // pas fini : ignoré
];

describe("forme des équipes", () => {
  it("garde les 5 derniers matchs terminés, du plus ancien au plus récent, victoire vue de l'équipe", () => {
    const f = formeAvant(indexerForme(PASSES), "MEM", "2026-12-20T00:00:00Z");
    expect(f.map((m) => m.victoire)).toEqual([false, false, true, true, false]);
    expect(f.map((m) => m.adversaire)).toEqual(["BOS", "DEN", "PHX", "UTA", "SAS"]);
    expect(f.map((m) => m.domicile)).toEqual([false, true, false, true, true]);
    expect(bilanForme(f)).toEqual({ victoires: 2, defaites: 3 });
  });

  it("ne regarde que les matchs AVANT le coup d'envoi donné (strictement)", () => {
    const idx = indexerForme(PASSES);
    expect(formeAvant(idx, "MEM", "2026-12-03T01:00:00Z").map((m) => m.adversaire)).toEqual(["LAL", "BOS"]);
  });

  it("ignore les matchs sans résultat et renvoie une liste vide pour une équipe inconnue", () => {
    const idx = indexerForme(PASSES);
    expect(formeAvant(idx, "OKC", "2026-12-20T00:00:00Z")).toEqual([]);
    expect(formeAvant(idx, "Inconnue", "2026-12-20T00:00:00Z")).toEqual([]);
  });

  it("tolère un ordre d'entrée quelconque", () => {
    const f = formeAvant(indexerForme([...PASSES].reverse()), "MEM", "2026-12-20T00:00:00Z");
    expect(f.map((m) => m.adversaire)).toEqual(["BOS", "DEN", "PHX", "UTA", "SAS"]);
  });
});

describe("<FormeEquipe />", () => {
  it("affiche une pastille V ou D par match et un résumé accessible", () => {
    const forme = formeAvant(indexerForme(PASSES), "MEM", "2026-12-20T00:00:00Z");
    render(<FormeEquipe equipe="MEM" forme={forme} />);
    const el = screen.getByRole("img");
    expect(el.getAttribute("aria-label")).toBe(
      "Forme de MEM, du plus ancien au plus récent : D, D, V, V, D (2 victoires, 3 défaites)",
    );
    expect(el.textContent).toBe("DDVVD");
  });

  it("sans match joué : un tiret, jamais d'erreur", () => {
    render(<FormeEquipe equipe="MEM" forme={[]} />);
    expect(screen.getByLabelText("Forme de MEM : aucun match joué")).toBeTruthy();
  });
});

describe("<VainqueursListe /> : pastilles de forme", () => {
  const match: MatchVainqueur = {
    event_id: "e1", game_date: "2026-12-12", commence_time: "2026-12-12T22:10:00Z", equipe_dom: "MEM", equipe_ext: "MIL",
    abbr_dom: "MEM", abbr_ext: "MIL", prob_dom: 0.75, cote_dom: 1.3, cote_ext: 3.4, nb_books: 6, favori: "dom", serre: false,
    releve_le: "2026-12-12T14:00:00Z", resultat: null,
  };

  it("montre la forme de chaque équipe de la carte, sans compter les matchs postérieurs", () => {
    const forme = [...PASSES, p(14, "MEM", "GSW", "dom")]; // après le match affiché : ne compte pas
    render(<VainqueursListe matchs={[match]} choix={[]} forme={forme} maintenantMs={Date.parse("2026-12-12T10:00:00Z")} />);
    const mem = screen.getByLabelText(/^Forme de MEM,/);
    expect(mem.textContent).toBe("DDVVD");
    expect(screen.getByLabelText("Forme de MIL : aucun match joué")).toBeTruthy();
  });

  it("fonctionne sans la prop forme (anciens appels)", () => {
    render(<VainqueursListe matchs={[match]} choix={[]} maintenantMs={Date.parse("2026-12-12T10:00:00Z")} />);
    expect(screen.getAllByLabelText(/aucun match joué/)).toHaveLength(2);
  });
});
