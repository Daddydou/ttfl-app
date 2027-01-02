import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ParisDuJoueur } from "@/components/ParisDuJoueur";
import { COLONNES_PARIS, indexerParis, parisDe } from "@/lib/paris-joueurs";

// Paris par joueur dans les fiches (02/01/2027) : lignes affichées telles quelles, et rien du pick virtuel de la table.
const details = [
  { joueur: "Luka Dončić", points: 33.5, rebonds: 6.5, passes: 7.5, pra: 49.5, projection: 54.5, corrigee: 57.23 },
  { joueur: "Klay Thompson", points: 13.5, passes: 1.5, pra: 16.5, projection: 20, corrigee: 21 },
];
const paris = indexerParis([{ pick_date: "2027-01-02", details }]);

describe("paris par joueur", () => {
  it("indexe par soirée et par nom, sans la projection corrigée", () => {
    expect(parisDe(paris, "2027-01-02", "Luka Doncic")).toEqual({ points: 33.5, rebonds: 6.5, passes: 7.5, pra: 49.5 });
    expect(JSON.stringify(paris)).not.toContain("57.23");
  });

  it("distingue « pas de paris pour lui » et « soirée sans paris »", () => {
    expect(parisDe(paris, "2027-01-02", "Inconnu")).toBeNull();
    expect(parisDe(paris, "2027-01-03", "Luka Dončić")).toBeUndefined();
    expect(indexerParis([{ pick_date: "2027-01-02", details: [] }, { pick_date: "2027-01-03", details: null }])).toEqual({});
  });

  it("ne demande à la base que la date et le détail (les autres colonnes portent des picks)", () => {
    expect(COLONNES_PARIS).toBe("pick_date,details");
  });

  it("affiche les quatre lignes, un tiret pour un marché manquant", () => {
    render(<ParisDuJoueur paris={parisDe(paris, "2027-01-02", "Klay Thompson")} />);
    expect(screen.getByText("Points").nextSibling).toHaveTextContent("13,5");
    expect(screen.getByText("Rebonds").nextSibling).toHaveTextContent("—");
    expect(screen.getByText("Total des trois").nextSibling).toHaveTextContent("16,5");
  });

  it("joueur sans paris : le dit ; soirée sans paris : rien", () => {
    const { rerender, container } = render(<ParisDuJoueur paris={null} />);
    expect(screen.getByText("Pas de paris trouvés pour ce joueur.")).toBeInTheDocument();
    rerender(<ParisDuJoueur paris={undefined} />);
    expect(container).toBeEmptyDOMElement();
  });
});
