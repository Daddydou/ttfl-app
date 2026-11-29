import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { comptesX2Libres, construireX2Utilises, x2PoseLe } from "@/lib/x2-utilises";
import { validerDemandeX2, x2DejaPose } from "@/lib/x2";
import { messageEcartes, separerX2DejaPoses } from "@/lib/x2-pose";
import { X2UtilisesProvider } from "@/components/X2UtilisesContext";
import { CaseX2 } from "@/components/CaseX2";
import { BoutonX2Pick } from "@/components/BoutonX2Pick";

// Règle du 29/11/2026 (Daddy) : une fois le x2 d'un mois POSÉ sur un compte, plus aucun x2 ce mois-là sur ce compte.
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/app/(app)/admin/x2-actions", () => ({ poserX2Comptes: vi.fn() }));
vi.mock("@/lib/planning", async (orig) => ({ ...(await orig<typeof import("@/lib/planning")>()), aujourdhuiNY: () => "2026-11-29" }));

const UTILISES = construireX2Utilises(
  [{ compte: "13", mois: "2026-11", pick_date: "2026-11-21", date_site: "2026-11-21" }],
  [{ compte: "01", pick_date: "2026-11-23" }],
);

describe("x2 déjà posés : données", () => {
  it("fusionne ttfl_x2 (posés) et ce que le robot a lu sur le site", () => {
    expect(x2PoseLe(UTILISES, "13", "2026-11-29")).toBe("2026-11-21");
    expect(x2PoseLe(UTILISES, "01", "2026-11-30")).toBe("2026-11-23");
    expect(x2PoseLe(UTILISES, "13", "2026-12-02")).toBeNull(); // nouveau mois : de nouveau possible
    expect(comptesX2Libres(UTILISES, ["01", "03", "13"], "2026-11-29")).toEqual(["03"]);
  });
});

describe("x2 déjà posé : le serveur refuse ou écarte", () => {
  const lignes = [{ compte: "13", mois: "2026-11", player: "Victor Wembanyama", statut: "pose" as const, pick_date: "2026-11-21", date_site: "2026-11-21" }];
  it("validerDemandeX2 refuse un 2e x2 dans le mois, avec la date", () => {
    expect(x2DejaPose(lignes, "13", "2026-11")).toBe("2026-11-21");
    const refus = validerDemandeX2({ compte: "13", date: "2026-11-29", aujourdhui: "2026-11-29", joueurDuPick: "Deni Avdija", lignes });
    expect(refus).toMatch(/déjà posé le 21\/11 sur le compte 13/);
  });
  it("un x2 seulement prévu (pas encore posé) peut encore être déplacé", () => {
    const prevu = [{ ...lignes[0], statut: "voulu" as const }];
    expect(validerDemandeX2({ compte: "13", date: "2026-11-29", aujourdhui: "2026-11-29", joueurDuPick: "Deni Avdija", lignes: prevu })).toBeNull();
  });
  it("répartition : les comptes déjà servis sont écartés, les autres gardés", () => {
    const { gardees, ecartes } = separerX2DejaPoses(
      [{ compte: "13", joueur: "Deni Avdija" }, { compte: "03", joueur: "Deni Avdija" }], lignes, "2026-11-29");
    expect(gardees.map((a) => a.compte)).toEqual(["03"]);
    expect(messageEcartes(ecartes)).toBe("x2 non posé, déjà utilisé ce mois-ci : 13 (le 21/11).");
  });
});

describe("x2 déjà posé : rien à cocher à l'écran", () => {
  it("bouton « ×2 » masqué sur le compte 13 (x2 posé le 21/11), visible sur un compte libre", () => {
    const { rerender } = render(
      <X2UtilisesProvider value={UTILISES}><BoutonX2Pick date="2026-11-29" comptes={["13"]} /></X2UtilisesProvider>,
    );
    expect(screen.queryByRole("button", { name: /x2/i })).toBeNull();
    rerender(<X2UtilisesProvider value={UTILISES}><BoutonX2Pick date="2026-11-29" comptes={["03"]} /></X2UtilisesProvider>);
    expect(screen.getByRole("button", { name: /Poser le x2/ })).toBeInTheDocument();
  });

  it("case « poser aussi le x2 » masquée si tous les comptes sont servis ; sinon les comptes servis sont signalés", () => {
    const { container, rerender } = render(
      <X2UtilisesProvider value={UTILISES}><CaseX2 date="2026-11-29" coche={false} onChange={() => {}} comptes={["13"]} /></X2UtilisesProvider>,
    );
    expect(container.querySelector("input[type=checkbox]")).toBeNull();
    rerender(
      <X2UtilisesProvider value={UTILISES}>
        <CaseX2 date="2026-11-29" coche={false} onChange={() => {}} nbComptes={3} comptes={["01", "03", "13"]} />
      </X2UtilisesProvider>,
    );
    expect(container.querySelector("input[type=checkbox]")).not.toBeNull();
    expect(screen.getByText(/déjà posé : comptes 01, 13/)).toBeInTheDocument();
    expect(screen.queryByText(/\(3 comptes\)/)).toBeNull();
  });
});
