import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, within, fireEvent, waitFor } from "@testing-library/react";
import { construireConseilles, type LigneSoiree } from "@/lib/conseilles";
import { libelleSoirees, remplacerFuturs, soireesPrevues } from "@/lib/futurs";
import type { JourPlan30 } from "@/lib/plan30";
import { fakeSupabase } from "./fakeSupabase";

const createClient = vi.fn();
const pickPlayerComptes = vi.fn(async (...a: unknown[]) => ({ ok: a.length > 0 }));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => createClient() }));
vi.mock("@/app/actions", () => ({ pickPlayerComptes: (...a: unknown[]) => pickPlayerComptes(...a) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/components/RealtimeRuns", () => ({ RealtimeRuns: () => null }));
const { default: PicksConseillesPage } = await import("@/app/(app)/ce-soir/page");

const J0 = "2026-12-26";
const J1 = "2026-12-27";
const pick = (pick_date: string, player: string, compte = "01") => ({ pick_date, player, compte });
const ligne = (player: string, projection: number) =>
  ({ player, projection, team: "ORL", opponent: "MIA", status: null, source: "avance" }) as unknown as LigneSoiree;
const jour = (date: string, joueur: string, statut = "plan") =>
  ({ date, joueur, statut, equipe: null, adversaire: null, position: null, projection: 40, nb_matchs: 5, alternatives: [] }) as JourPlan30;

describe("construireConseilles : joueurs futurs", () => {
  const args = {
    lignes: [ligne("Franz Wagner", 50), ligne("Star Passée", 48), ligne("Libre", 40)],
    comptes: ["01"],
    picks: [pick(J1, "Franz Wagner"), pick("2026-12-10", "Star Passée")],
    absents: [],
    date: J0,
  };
  it("un joueur posé plus tard reste dans la liste, un joueur pris récemment non", () => {
    const { conseilles, masques } = construireConseilles({ ...args, futursVisibles: true });
    expect(conseilles.map((c) => c.player)).toEqual(["Franz Wagner", "Libre"]);
    expect(conseilles[0].futurs).toEqual([{ compte: "01", date: J1 }]);
    expect(masques).toEqual([{ player: "Star Passée", raison: "cycle" }]);
  });
  it("sans l'option (alertes de l'Accueil) : bloqué dans les deux sens, comme avant", () => {
    expect(construireConseilles(args).conseilles.map((c) => c.player)).toEqual(["Libre"]);
  });
});

describe("remplacerFuturs", () => {
  const c = (player: string, projection: number, status: string | null = null) => ({ player, projection, status });
  it("prend le meilleur joueur libre et sain, sans créer un nouveau blocage", () => {
    const r = remplacerFuturs({
      joueur: "Franz Wagner", date: J0, comptes: ["01"],
      picks: [pick(J1, "Franz Wagner"), pick("2026-12-28", "Kawhi Leonard"), pick("2026-12-10", "Déjà Pris")],
      candidats: { [J1]: [c("Sain", 30), c("Franz Wagner", 50), c("Kawhi Leonard", 49), c("Déjà Pris", 48), c("Blessé", 47, "Out"), c("Absent", 46), c("Incertain", 45, "Questionable")] },
      absents: { [J1]: new Set(["absent"]) },
    });
    expect(r).toEqual({ remplacements: [{ compte: "01", date: J1, ancien: "Franz Wagner", player: "Sain" }], sansJoueur: [] });
  });
  it("équipe : au plus 6 comptes sur le même joueur", () => {
    const comptes = ["03", "04", "05", "06", "07", "08", "09", "10"];
    const { remplacements } = remplacerFuturs({
      joueur: "X", date: J0, comptes, picks: comptes.map((n) => pick(J1, "X", n)),
      candidats: { [J1]: [c("A", 40), c("B", 39)] }, absents: {},
    });
    expect(remplacements.filter((r) => r.player === "A")).toHaveLength(6);
    expect(remplacements.filter((r) => r.player === "B")).toHaveLength(2);
  });
  it("signale une soirée sans joueur possible", () => {
    const r = remplacerFuturs({ joueur: "X", date: J0, comptes: ["01"], picks: [pick(J1, "X")], candidats: {}, absents: {} });
    expect(r.sansJoueur).toEqual([{ compte: "01", date: J1 }]);
  });
});

describe("mentions", () => {
  it("prévu dans le plan : soirées suivantes seulement, jamais un pick déjà validé", () => {
    const plans = { "01": [jour(J0, "A"), jour("2026-12-29", "A"), jour("2026-12-30", "B", "valide")] };
    expect(soireesPrevues(plans, ["01"], J0, "A")).toEqual([{ compte: "01", date: "2026-12-29" }]);
    expect(soireesPrevues(plans, ["01"], J0, "B")).toEqual([]);
  });
  it("libellé avec ou sans comptes", () => {
    const s = [{ compte: "03", date: J1 }, { compte: "05", date: J1 }];
    expect(libelleSoirees(s, true)).toBe("27/12 (comptes 03, 05)");
    expect(libelleSoirees(s.slice(0, 1), false)).toBe("27/12");
  });
});

describe("écran Conseillés", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-26T12:00:00Z"));
    pickPlayerComptes.mockClear();
  });
  afterEach(() => vi.useRealTimers());
  const proj = (player: string, projection: number, id: number) => ({
    id, run_id: 1, rank: id, player, team: "ORL", opponent: "MIA", position: "F", projection, forme: 38, ceiling: 47,
    matchup_factor: 1, status: null, is_pick: false, is_urgent: false, series_state: null, expected_nights_left: null, explanation: null,
  });
  it("montre Wagner (posé le 27) et le joueur du plan, et demande le déplacement au serveur", async () => {
    createClient.mockResolvedValue(fakeSupabase({
      ttfl_runs: [{ id: 1, computed_at: "2026-12-26T10:00:00Z", mode: "regular", game_date: J0, injury_report_fresh: false, n_candidates: 2, note: "AVANCE" }],
      ttfl_nuits: [{ mode: "regular", game_date: J0, n_runs: 1, n_soir: 0, max_candidats: 2, dernier_calcul: "2026-12-26T10:00:00Z" }],
      ttfl_projections: [proj("Franz Wagner", 50, 1), proj("Joueur Du Plan", 45, 2)],
      ttfl_picks: [pick(J1, "Franz Wagner")],
      ttfl_plan30: [{ compte: "01", profil: "equilibre", debut: J0, reference: J0, calcule_le: "2026-12-26T10:00:00Z", total_projection: 0, reglages: { defaut: true }, jours: [jour("2026-12-29", "Joueur Du Plan")] }],
    }));
    render(await PicksConseillesPage({ searchParams: Promise.resolve({ pour: "c01" }) }));
    const [wagner, plan] = screen.getAllByRole("article");
    expect(within(wagner).getByText("Déjà posé le 27/12.")).toBeInTheDocument();
    expect(within(plan).getByText("Prévu le 29/12")).toBeInTheDocument();
    fireEvent.click(within(wagner).getByRole("button", { name: "Picker" }));
    const feuille = screen.getByRole("dialog");
    expect(within(feuille).getByText(/déjà posé le 27\/12\. Un autre joueur prendra sa place/)).toBeInTheDocument();
    fireEvent.click(within(feuille).getByRole("button", { name: "Confirmer" }));
    await waitFor(() => expect(pickPlayerComptes).toHaveBeenCalledWith("regular", J0, "Franz Wagner", ["01"], false, true));
  });
});
