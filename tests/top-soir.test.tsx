import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { TopSoir } from "@/components/TopSoir";
import { classerSoiree, lignesDeLaSoiree, projectionAffichee } from "@/lib/top-soir";

const l = (player: string, projection: number | null, status: string | null = "Available", team = "Boston Celtics") => ({
  player,
  team,
  projection,
  status: status as never,
});

describe("classerSoiree", () => {
  it("classe par projection décroissante, ex aequo au même rang", () => {
    const c = classerSoiree([l("B", 30), l("A", 55), l("C", 30), l("D", 10)]);
    expect(c.map((x) => [x.player, x.rang])).toEqual([
      ["A", 1],
      ["B", 2],
      ["C", 2],
      ["D", 4],
    ]);
  });

  it("ne retire personne : ni statut, ni joueur déjà pické ou bloqué (aucune restriction)", () => {
    const c = classerSoiree([l("Wembanyama", 62), l("Coward", 26, "Questionable"), l("Tatum", 42.9)]);
    expect(c.map((x) => x.player)).toEqual(["Wembanyama", "Tatum", "Coward"]);
    expect(c[2].status).toBe("Questionable");
  });

  it("ignore les lignes sans projection et les doublons, coupe à 30", () => {
    const beaucoup = Array.from({ length: 45 }, (_, i) => l(`J${i}`, 100 - i));
    const c = classerSoiree([...beaucoup, l("SansProj", null), l("J0", 5)]);
    expect(c).toHaveLength(30);
    expect(c.some((x) => x.player === "SansProj")).toBe(false);
    expect(c.filter((x) => x.player === "J0")).toHaveLength(1);
    expect(c[0].projection).toBe(100);
  });
});

describe("lignesDeLaSoiree", () => {
  it("préfère le run du soir, sinon le run à l'avance", () => {
    const avance = [l("A", 40)];
    const soir = [l("B", 50)];
    expect(lignesDeLaSoiree(avance, soir)).toEqual({ source: "soir", lignes: soir });
    expect(lignesDeLaSoiree(avance, [])).toEqual({ source: "avance", lignes: avance });
  });
});

it("projectionAffichee : une décimale, virgule française", () => {
  expect(projectionAffichee(62)).toBe("62,0");
  expect(projectionAffichee(42.94)).toBe("42,9");
});

describe("<TopSoir>", () => {
  const joueurs = Array.from({ length: 40 }, (_, i) => l(`Joueur ${i + 1}`, 100 - i));

  it("10 lignes visibles, 20 repliées, titre et date", () => {
    const { container } = render(
      <TopSoir soiree="2026-12-08" aujourdhui="2026-12-08" top={classerSoiree(joueurs)} source="soir" />,
    );
    expect(screen.getByText("Top 30 possible")).toBeTruthy();
    expect(screen.getByText(/mardi 8 décembre/)).toBeTruthy();
    expect(screen.getByText(/sans aucune restriction/)).toBeTruthy();
    expect(container.querySelectorAll("li")).toHaveLength(30);
    expect(screen.getByText("Voir les 20 suivants")).toBeTruthy();
    expect(container.querySelector("details")?.querySelectorAll("li")).toHaveLength(20);
    expect(screen.queryByText(/Blessures pas encore vérifiées/)).toBeNull();
  });

  it("run à l'avance : prévient que les blessures ne sont pas vérifiées", () => {
    render(<TopSoir soiree="2026-12-08" aujourdhui="2026-12-08" top={classerSoiree(joueurs)} source="avance" />);
    expect(screen.getByText(/Blessures pas encore vérifiées/)).toBeTruthy();
  });

  it("soirée plus tardive que le jour : annoncée comme la prochaine soirée", () => {
    render(<TopSoir soiree="2026-12-10" aujourdhui="2026-12-09" top={classerSoiree(joueurs)} source="soir" />);
    expect(screen.getByText(/Prochaine soirée/)).toBeTruthy();
  });

  it("moins de 10 joueurs : pas de partie repliée ; Questionable repéré ; liste vide = rien", () => {
    const { container, rerender } = render(
      <TopSoir soiree="2026-12-08" aujourdhui="2026-12-08" top={classerSoiree([l("A", 50, "Questionable"), l("B", 40)])} source="soir" />,
    );
    expect(container.querySelector("details")).toBeNull();
    expect(container.textContent).toContain("Questionable");
    rerender(<TopSoir soiree="2026-12-08" aujourdhui="2026-12-08" top={[]} source="soir" />);
    expect(container.querySelector("section")).toBeNull();
  });
});
