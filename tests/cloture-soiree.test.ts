import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { etatCloture, messageCloture } from "@/lib/cloture";

const CLO = "2026-12-20T20:00:00+00:00"; // 21:00 à Paris
const a = (iso: string) => Date.parse(iso);

describe("clôture d'une soirée", () => {
  it("ouverte, proche (30 min ou moins), close", () => {
    expect(etatCloture("2026-12-20", CLO, "2026-12-20", a("2026-12-20T18:00:00Z")).etat).toBe("ouverte");
    const p = etatCloture("2026-12-20", CLO, "2026-12-20", a("2026-12-20T19:58:00Z"));
    expect(p).toEqual({ etat: "proche", heure: "21:00", minutes: 2 });
    expect(messageCloture(p)).toContain("directement sur le site TTFL");
    expect(etatCloture("2026-12-20", CLO, "2026-12-20", a("2026-12-20T20:00:00Z")).etat).toBe("close");
  });
  it("soirée passée ou future, heure absente ou illisible : jamais bloquée", () => {
    const tard = a("2026-12-21T12:00:00Z");
    expect(etatCloture("2026-12-20", CLO, "2026-12-21", tard).etat).toBe("ouverte");
    expect(etatCloture("2026-12-22", CLO, "2026-12-21", tard).etat).toBe("ouverte");
    expect(etatCloture("2026-12-21", null, "2026-12-21", tard).etat).toBe("ouverte");
    expect(etatCloture("2026-12-21", "n'importe quoi", "2026-12-21", tard).etat).toBe("ouverte");
  });
});

// Actions serveur : aucune écriture une fois la soirée close.
const ecrits: string[] = [];
function from(table: string) {
  const q: Record<string, unknown> = {
    then: (r: (v: unknown) => unknown) => r({ data: [], error: null }),
    returns: () => q,
    upsert: async () => { ecrits.push(table); return { error: null }; },
    delete: () => { ecrits.push(table); return q; },
    maybeSingle: async () => ({
      data: table === "ttfl_secret_reglage" ? { actif: false, compte: "02", profil: "prudent" }
        : table === "ttfl_secret_pick" ? { cloture: CLO } : null,
      error: null,
    }),
  };
  for (const m of ["select", "eq", "in", "gte", "lte", "order"]) q[m] = () => q;
  return q;
}
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const { pickPlayer, pickPlayerComptes, pickRepartition, retirerPickComptes } = await import("@/app/actions");

describe("écritures après la clôture", () => {
  beforeEach(() => { ecrits.length = 0; vi.useFakeTimers({ toFake: ["Date"] }); });
  afterEach(() => { vi.useRealTimers(); });

  it("refuse tout changement et n'écrit rien", async () => {
    vi.setSystemTime(new Date("2026-12-20T20:01:00Z"));
    const d = "2026-12-20";
    const res = [
      await pickPlayer("regular", d, "Anthony Davis"),
      await pickPlayerComptes("regular", d, "Anthony Davis", ["12"]),
      await pickRepartition("regular", d, [{ player: "Anthony Davis", comptes: ["12"] }]),
      await retirerPickComptes("regular", d, ["12"]),
    ];
    for (const r of res) {
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toContain("Soirée close depuis 21:00");
    }
    expect(ecrits).toEqual([]);
  });
  it("accepte encore avant la clôture, et la soirée du lendemain après", async () => {
    vi.setSystemTime(new Date("2026-12-20T19:00:00Z"));
    expect((await pickPlayerComptes("regular", "2026-12-20", "Anthony Davis", ["12"])).ok).toBe(true);
    vi.setSystemTime(new Date("2026-12-20T20:30:00Z"));
    expect((await pickPlayerComptes("regular", "2026-12-21", "Anthony Davis", ["12"])).ok).toBe(true);
  });
});
