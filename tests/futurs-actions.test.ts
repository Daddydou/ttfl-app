import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Joueur pris plus tôt que prévu : le pick et le remplaçant du soir suivant partent dans une seule écriture.
const J0 = "2026-12-26";
const J1 = "2026-12-27";
const ecritures: { table: string; valeur: Record<string, unknown>[] }[] = [];
let tables: Record<string, unknown[]>;
let secretActif = false;

function from(table: string) {
  const q: Record<string, unknown> = {
    then: (r: (v: unknown) => unknown) => r({ data: tables[table] ?? [], error: null }),
    upsert: async (valeur: Record<string, unknown>[]) => { ecritures.push({ table, valeur }); return { error: null }; },
    maybeSingle: async () => ({ data: table === "ttfl_secret_reglage" ? { id: 1, actif: secretActif, compte: "02", profil: "prudent" } : null, error: null }),
  };
  for (const m of ["select", "eq", "in", "gte", "lte", "order", "limit", "like", "or", "returns", "delete"]) q[m] = () => q;
  return q;
}
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/cloture", () => ({ refusCloture: async () => null }));
vi.mock("@/lib/secret", async (o) => ({ ...(await o<typeof import("@/lib/secret")>()), refusSecret: async () => null }));
const { pickPlayerComptes } = await import("@/app/actions");
const de = (t: string) => ecritures.filter((e) => e.table === t);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-26T12:00:00Z"));
  ecritures.length = 0;
  secretActif = false;
  tables = {
    ttfl_picks: [{ pick_date: J1, player: "Franz Wagner", compte: "01" }],
    ttfl_runs: [{ id: 1 }],
    ttfl_projections: [
      { run_id: 1, player: "Franz Wagner", projection: 50, status: null },
      { run_id: 1, player: "Remplaçant", projection: 40, status: null },
    ],
  };
});
afterEach(() => vi.useRealTimers());

describe("pickPlayerComptes avec deplacerFuturs", () => {
  it("écrit le pick ET le remplaçant ensemble, le remplaçant étant marqué pré-pick", async () => {
    const res = await pickPlayerComptes("regular", J0, "Franz Wagner", ["01"], false, true);
    expect(res.ok).toBe(true);
    expect(de("ttfl_picks")).toHaveLength(1);
    expect(de("ttfl_picks")[0].valeur).toEqual([
      expect.objectContaining({ pick_date: J0, player: "Franz Wagner", compte: "01" }),
      expect.objectContaining({ pick_date: J1, player: "Remplaçant", compte: "01" }),
    ]);
    expect(de("ttfl_picks_auto")[0].valeur).toEqual([expect.objectContaining({ pick_date: J1, player: "Remplaçant", origine: "pre_pick" })]);
  });
  it("sans l'option (Mes picks, alertes) : toujours refusé", async () => {
    expect((await pickPlayerComptes("regular", J0, "Franz Wagner", ["01"])).ok).toBe(false);
    expect(ecritures).toHaveLength(0);
  });
  it("un pick passé reste bloquant", async () => {
    tables.ttfl_picks = [{ pick_date: "2026-12-20", player: "Franz Wagner", compte: "01" }];
    expect((await pickPlayerComptes("regular", J0, "Franz Wagner", ["01"], false, true)).ok).toBe(false);
  });
  it("x2 accroché au soir suivant : refus, rien n'est écrit", async () => {
    tables.ttfl_x2 = [{ compte: "01", mois: "2026-12", pick_date: J1, player: "Franz Wagner", statut: "pose", date_site: J1 }];
    const res = await pickPlayerComptes("regular", J0, "Franz Wagner", ["01"], false, true);
    expect(!res.ok && res.error).toMatch(/porte le x2/);
    expect(ecritures).toHaveLength(0);
  });
  it("aucun remplaçant : refus, rien n'est écrit", async () => {
    tables.ttfl_projections = [];
    const res = await pickPlayerComptes("regular", J0, "Franz Wagner", ["01"], false, true);
    expect(!res.ok && res.error).toMatch(/aucun autre joueur/);
    expect(ecritures).toHaveLength(0);
  });
  it("compte secret : refus masqué, aucune date ni remplaçant", async () => {
    secretActif = true;
    tables.ttfl_picks = [{ pick_date: J1, player: "Franz Wagner", compte: "02" }];
    const res = await pickPlayerComptes("regular", J0, "Franz Wagner", ["02"], false, true);
    expect(!res.ok && res.error).toMatch(/détail masqué/);
    expect(!res.ok && res.error).not.toMatch(/27/);
    expect(ecritures).toHaveLength(0);
  });
});
