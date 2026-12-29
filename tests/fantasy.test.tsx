import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { fakeSupabase } from "./fakeSupabase";
import { POSTES, bilan, choixDuSixieme, construireEquipe, selectionConseillee, type Choix, type Conseil, type FicheFantasy } from "@/lib/fantasy";

const createClient = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createClient: () => createClient() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const { default: FantasyPage } = await import("@/app/(app)/fantasy/page");
const { enregistrerEquipe } = await import("@/app/(app)/fantasy/actions");

const fiche = (pid: number, prix: number, plus: Partial<FicheFantasy> = {}): FicheFantasy => ({
  pid, joueur: `Joueur ${pid}`, equipe: "BOS", prix, attendu: prix + 1, presence: 0.97, valeur: prix + 1,
  adversaires: ["NYK", "MIA"], raisons: ["adversaires faciles (+1.0)"], prevu: null, ...plus,
});

function conseil(plus: Partial<Conseil> = {}): Conseil {
  const choix: Choix[] = POSTES.map((p, i): Choix => [i + 1, `Joueur ${i + 1}`, "BOS", 29, [p], 30]);
  choix.push([6, "Joueur 6", "BOS", 20, ["C"], 21], [7, "Joueur 7", "BOS", 40, ["PG"], 42]);
  return {
    semaine: "2026-12-28", fin: "2027-01-03", numero: 1, nb_semaines: 14, cloture: "2026-12-29T00:00:00+00:00", apercu: false,
    postes_exacts: true, budget: 145, total_attendu: 150,
    titulaires: POSTES.map((poste, i) => ({ ...fiche(i + 1, 29), poste, remplacants: i === 0 ? [fiche(7, 40, { prevu: "2027-01-11" })] : [] })),
    sixieme: fiche(6, 20), plus_tard: [{ joueur: "Joueur 9", equipe: "SAS", prix: 54, semaine: "2027-01-11" }], choix, equipes_manquantes: [], ...plus,
  };
}
const ligne = (c: Conseil) => ({ semaine: c.semaine, donnees: c, calcule_le: new Date().toISOString() });
const rendre = async (tables: Record<string, unknown[]>) => {
  createClient.mockReturnValue(fakeSupabase(tables));
  render(await FantasyPage());
};

describe("logique", () => {
  const c = conseil();
  it("calcule le budget sans le 6e homme", () => {
    expect(bilan(c, selectionConseillee(c))).toEqual({ cout: 145, attendu: 150 });
    const prix = [34.6, 37.3, 26.9, 25.4, 25.8];
    const pile = { ...c, choix: c.choix.map((x) => (x[0] <= 5 ? [x[0], x[1], x[2], prix[x[0] - 1], x[4], x[5]] : x)) } as Conseil;
    expect(bilan(pile, selectionConseillee(c)).cout).toBe(150);
  });
  it("limite le 6e homme à 20 M$", () => {
    expect(choixDuSixieme(c).map((x) => x[0])).toEqual([6]);
    expect(construireEquipe(c, { ...selectionConseillee(c), sixieme: 7 }).ok).toBe(false);
  });
  it("refuse une case vide, un mauvais poste et un doublon", () => {
    const s = selectionConseillee(c);
    expect(construireEquipe(c, { ...s, titulaires: [null, 2, 3, 4, 5] })).toMatchObject({ ok: false, error: expect.stringContaining("Meneur") });
    expect(construireEquipe(c, { ...s, titulaires: [2, 2, 3, 4, 5] }).ok).toBe(false);
    expect(construireEquipe(c, { titulaires: [1, 2, 3, 4, 6], sixieme: 6 })).toMatchObject({ ok: false, error: expect.stringContaining("deux fois") });
  });
  it("garde le prix et le poste de chaque titulaire, 6e homme facultatif", () => {
    const e = construireEquipe(c, { ...selectionConseillee(c), sixieme: null });
    expect(e).toMatchObject({ ok: true, sixieme: null });
    if (e.ok) expect(e.titulaires[4]).toEqual({ pid: 5, joueur: "Joueur 5", equipe: "BOS", prix: 29, poste: "C" });
  });
});

describe("page", () => {
  it("sans calcul : message d'attente", async () => {
    await rendre({});
    expect(screen.getByText(/Aucune équipe calculée/)).toBeInTheDocument();
  });

  it("montre l'équipe, le budget, la clôture à l'heure de Paris et les joueurs gardés", async () => {
    await rendre({ ttfl_fantasy_conseils: [ligne(conseil())] });
    expect(screen.getByText("Semaine 1 sur 14, du 28 décembre au 3 janvier")).toBeInTheDocument();
    expect(screen.getByText(/À poser avant mardi/)).toHaveTextContent("01:00");
    expect(screen.getByText("Joueur 9")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "C'est mon équipe" })).toBeEnabled();
  });

  it("aperçu et postes estimés sont signalés", async () => {
    await rendre({ ttfl_fantasy_conseils: [ligne(conseil({ apercu: true, postes_exacts: false }))] });
    expect(screen.getByText(/Aperçu/)).toBeInTheDocument();
    expect(screen.getByText(/postes sont estimés/)).toBeInTheDocument();
  });

  it("changer un joueur recalcule le budget, signale le dépassement et permet de revenir", async () => {
    await rendre({ ttfl_fantasy_conseils: [ligne(conseil())] });
    fireEvent.change(screen.getByRole("combobox", { name: "Meneur" }), { target: { value: "7" } });
    expect(screen.getByText(/dépasse le budget de 6\.0 M\$/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reprendre l'équipe conseillée" }));
    expect(screen.queryByText(/dépasse le budget/)).toBeNull();
  });

  it("API du jeu lue : rien à enregistrer, et l'écart avec le conseil est signalé", async () => {
    const titulaires = POSTES.map((poste, i) => ({ pid: i === 0 ? 7 : i + 1, joueur: `Joueur ${i + 1}`, equipe: "BOS", prix: 29, poste }));
    await rendre({
      ttfl_fantasy_conseils: [ligne(conseil({ api_jeu: true }))],
      ttfl_fantasy_equipes: [{ semaine: "2026-12-28", titulaires, sixieme: null, score: null, detail: null }],
    });
    expect(screen.queryByRole("button", { name: /C'est mon équipe|Équipe enregistrée/ })).toBeNull();
    expect(screen.getByText(/rien à enregistrer/)).toBeInTheDocument();
    expect(screen.getByText(/différente de l'équipe conseillée/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reprendre l'équipe conseillée" }));
    expect(screen.queryByText(/différente de l'équipe conseillée/)).toBeNull();
  });

  it("équipe déjà enregistrée : bouton inactif tant que rien ne change", async () => {
    const titulaires = POSTES.map((poste, i) => ({ pid: i + 1, joueur: `Joueur ${i + 1}`, equipe: "BOS", prix: 29, poste }));
    await rendre({
      ttfl_fantasy_conseils: [ligne(conseil())],
      ttfl_fantasy_equipes: [{ semaine: "2026-12-28", titulaires, sixieme: null, score: null, detail: null }],
    });
    expect(screen.getByRole("button", { name: "Équipe enregistrée" })).toBeDisabled();
    fireEvent.change(screen.getByRole("combobox", { name: "6e homme" }), { target: { value: "6" } });
    expect(screen.getByRole("button", { name: "C'est mon équipe" })).toBeEnabled();
  });

  it("semaine oubliée : demande l'équipe jouée", async () => {
    const suivante = conseil({ semaine: "2027-01-04", fin: "2027-01-10", numero: 2, equipes_manquantes: ["2026-12-28"] });
    await rendre({ ttfl_fantasy_conseils: [ligne(suivante), ligne(conseil())] });
    expect(screen.getByText(/Quelle équipe as-tu jouée la semaine du 28 décembre/)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "C'est mon équipe" })).toHaveLength(2);
  });

  it("semaine passée : score, moyennes et 6e homme resté sur le banc", async () => {
    const titulaires = POSTES.map((poste, i) => ({ pid: i + 1, joueur: `Titulaire ${i + 1}`, equipe: "BOS", prix: 29, poste }));
    const joueurs = Object.fromEntries([1, 2, 3, 4, 5, 6].map((p) => [p, { moyenne: p === 6 ? 21 : 31.5, matchs: 3, compte: p !== 6 }]));
    await rendre({
      ttfl_fantasy_conseils: [ligne(conseil({ semaine: "2027-01-04", fin: "2027-01-10", numero: 2 }))],
      ttfl_fantasy_equipes: [
        { semaine: "2026-12-28", titulaires, sixieme: { pid: 6, joueur: "Remplaçant", equipe: "BOS", prix: 20 }, score: 157.5, detail: { finie: true, joueurs } },
      ],
    });
    const semaine = screen.getByText("Semaine du 28 décembre").closest("details")!;
    expect(within(semaine).getByText("157.5")).toBeInTheDocument();
    expect(within(semaine).getByText("6e homme, resté sur le banc")).toBeInTheDocument();
  });
});

describe("enregistrerEquipe", () => {
  const upsert = vi.fn().mockResolvedValue({ error: null });
  beforeEach(() => {
    upsert.mockClear();
    createClient.mockReturnValue({
      from: (t: string) => ({ ...fakeSupabase({ ttfl_fantasy_conseils: [{ donnees: conseil() }] }).from(t), upsert }),
    });
  });
  it("écrit une ligne par semaine, avec les prix du moteur", async () => {
    expect(await enregistrerEquipe("2026-12-28", selectionConseillee(conseil()))).toMatchObject({ ok: true });
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ semaine: "2026-12-28", sixieme: { pid: 6, joueur: "Joueur 6", equipe: "BOS", prix: 20 } }),
      { onConflict: "semaine" },
    );
  });
  it("n'écrit rien si l'équipe est incomplète", async () => {
    expect((await enregistrerEquipe("2026-12-28", { titulaires: [null, 2, 3, 4, 5], sixieme: null })).ok).toBe(false);
    expect(upsert).not.toHaveBeenCalled();
  });
  it("depuis l'écran : confirme l'enregistrement", async () => {
    const { EquipeFantasy } = await import("@/components/fantasy/EquipeFantasy");
    render(<EquipeFantasy conseil={conseil()} enregistree={null} />);
    fireEvent.click(screen.getByRole("button", { name: "C'est mon équipe" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Équipe enregistrée."));
  });
});
