// Rang d'une équipe NBA dans sa conférence (Est / Ouest), lu sur le classement officiel d'ESPN.
//
// Lecture seule d'une API publique, mise en cache 10 min côté serveur. Tout échec (réseau, format inattendu) donne un
// classement vide : la page n'affiche simplement pas de rang, jamais d'erreur. Rien n'est écrit dans Supabase.
// Le rang est le « playoffSeed » d'ESPN : il applique déjà les départages officiels de la NBA.

export type Conference = "Est" | "Ouest";

export interface RangConference {
  rang: number;
  conference: Conference;
  bilan: string | null; // « 17-9 »
}

// Clé = nom complet de l'équipe, tel que le stocke ttfl_vainqueurs_matchs (« Los Angeles Clippers »).
export type ClassementConference = Record<string, RangConference>;

const URL_CLASSEMENT = "https://site.api.espn.com/apis/v2/sports/basketball/nba/standings";

// ESPN écrit « LA Clippers » là où nos données écrivent « Los Angeles Clippers ».
const ALIAS: Record<string, string> = { "LA Clippers": "Los Angeles Clippers" };

export function nomCanonique(nom: string): string {
  return ALIAS[nom] ?? nom;
}

function nombre(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

interface Stat {
  name?: unknown;
  value?: unknown;
  displayValue?: unknown;
}

// Transforme la réponse JSON d'ESPN en { équipe -> rang }. Tolérant : tout ce qui est illisible est ignoré.
export function lireClassementEspn(json: unknown): ClassementConference {
  const out: ClassementConference = {};
  const enfants = (json as { children?: unknown })?.children;
  if (!Array.isArray(enfants)) return out;
  for (const c of enfants as Record<string, unknown>[]) {
    const etiquette = `${c?.abbreviation ?? ""} ${c?.name ?? ""}`;
    // L'Ouest d'abord : « West » contient « est ».
    const conference: Conference | null = /west|ouest/i.test(etiquette) ? "Ouest" : /east|\best\b/i.test(etiquette) ? "Est" : null;
    if (!conference) continue;
    const entrees = ((c?.standings as { entries?: unknown })?.entries ?? []) as Record<string, unknown>[];
    if (!Array.isArray(entrees)) continue;
    for (const e of entrees) {
      const nom = (e?.team as { displayName?: unknown })?.displayName;
      const stats = Array.isArray(e?.stats) ? (e.stats as Stat[]) : [];
      const graine = nombre(stats.find((s) => s?.name === "playoffSeed")?.value);
      if (typeof nom !== "string" || graine === null || graine < 1) continue;
      const bilan = stats.find((s) => s?.name === "overall")?.displayValue;
      out[nomCanonique(nom)] = { rang: Math.round(graine), conference, bilan: typeof bilan === "string" ? bilan : null };
    }
  }
  return out;
}

// « 1er », « 4e » + « E » / « O » : compact pour tenir à côté du nom d'équipe.
export function libelleRang(r: RangConference): string {
  return `${r.rang}${r.rang === 1 ? "er" : "e"} ${r.conference === "Est" ? "E" : "O"}`;
}

export function libelleRangLong(r: RangConference): string {
  return `${r.rang}${r.rang === 1 ? "er" : "e"} de la conférence ${r.conference}${r.bilan ? ` (${r.bilan})` : ""}`;
}

export async function chargerClassementConference(): Promise<ClassementConference> {
  try {
    const res = await fetch(URL_CLASSEMENT, { next: { revalidate: 600 }, signal: AbortSignal.timeout(4000) });
    if (!res.ok) return {};
    return lireClassementEspn(await res.json());
  } catch {
    return {};
  }
}
