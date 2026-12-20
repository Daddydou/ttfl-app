import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { nomCourt, resumeSoiree, type CaseAgenda, type EtatCase } from "@/lib/agenda";

// Grille 13 comptes × N soirées (refonte du 20/12/2026). Défile à l'horizontale, la colonne des comptes reste en place.
// Couleurs de statut seulement (jamais l'accent, réservé aux actions : DESIGN.md).
const STYLE: Record<EtatCase, string> = {
  pose: "bg-avail/15 text-fg",
  prevu: "border border-dashed border-line-strong text-fg",
  plan: "text-fg-faint italic",
  vide: "bg-out/10 text-out",
  secret: "text-fg-muted",
  sans_match: "bg-canvas/60",
};

export const LEGENDE: { etat: EtatCase; libelle: string }[] = [
  { etat: "pose", libelle: "posé sur TTFL" },
  { etat: "prevu", libelle: "prévu, pas encore sur le site" },
  { etat: "plan", libelle: "proposé par le plan (rien de posé)" },
  { etat: "vide", libelle: "aucun pick" },
];

function enTete(date: string, aujourdhui: string): { jour: string; num: string } {
  const d = new Date(`${date}T00:00:00Z`);
  const jour = d.toLocaleDateString("fr-FR", { weekday: "short", timeZone: "UTC" }).replace(".", "");
  return { jour: date === aujourdhui ? "auj." : jour, num: `${date.slice(8, 10)}/${date.slice(5, 7)}` };
}

export function GrilleAgenda({
  cases,
  dates,
  comptes,
  aujourdhui,
}: {
  cases: CaseAgenda[];
  dates: string[];
  comptes: string[];
  aujourdhui: string;
}) {
  const index = new Map(cases.map((c) => [`${c.compte}|${c.date}`, c]));
  return (
    <div className="space-y-3">
      <div className="-mx-4 overflow-x-auto px-4 pb-1">
        <table className="border-separate border-spacing-[3px] text-[11px]">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-canvas" />
              {dates.map((d) => {
                const t = enTete(d, aujourdhui);
                const r = resumeSoiree(cases, d);
                const sansMatch = comptes.every((c) => index.get(`${c}|${d}`)?.etat === "sans_match");
                return (
                  <th key={d} scope="col" className="min-w-[72px] px-1 pb-1 text-left font-normal">
                    <span className={`block uppercase tracking-wide ${d === aujourdhui ? "text-fg" : "text-fg-muted"}`}>{t.jour}</span>
                    <span className="num block text-[12px] text-fg">{t.num}</span>
                    {!sansMatch && (
                      <span className={`num block ${r.vides > 0 ? "text-out" : "text-fg-faint"}`}>
                        {r.poses}/{comptes.length - r.secrets}
                      </span>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {comptes.map((compte) => (
              <tr key={compte}>
                <th scope="row" className="sticky left-0 z-10 bg-canvas pr-1 text-left">
                  <Link href={`/agenda?compte=${compte}`} className="num block rounded-[8px] px-1.5 py-2 font-semibold text-fg-muted active:bg-fill">
                    {compte}
                  </Link>
                </th>
                {dates.map((d) => {
                  const c = index.get(`${compte}|${d}`);
                  if (!c) return <td key={d} />;
                  const texte =
                    c.etat === "secret" ? null : c.joueur ? nomCourt(c.joueur) : c.etat === "vide" ? "—" : "";
                  return (
                    <td key={d} className="p-0">
                      <Link
                        href={`/agenda?compte=${compte}#j-${d}`}
                        className={`relative flex h-9 min-w-[72px] max-w-[88px] items-center rounded-[8px] px-1.5 ${STYLE[c.etat]}`}
                        title={c.joueur ?? undefined}
                      >
                        {c.etat === "secret" ? (
                          <Icon name="cadenas" size={13} strokeWidth={2} />
                        ) : (
                          <span className="truncate">{texte}</span>
                        )}
                        {(c.x2 || c.outDepuis || c.probleme) && (
                          <span className="absolute right-0.5 top-0.5 flex gap-0.5" aria-hidden="true">
                            {c.x2 && <span className="h-1.5 w-1.5 rounded-full bg-fg" />}
                            {(c.outDepuis || c.probleme) && <span className="h-1.5 w-1.5 rounded-full bg-out" />}
                          </span>
                        )}
                      </Link>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[12px] text-fg-muted">
        {LEGENDE.map((l) => (
          <li key={l.etat} className="inline-flex items-center gap-1.5">
            <span className={`inline-block h-3 w-5 rounded-[4px] ${STYLE[l.etat]}`} />
            {l.libelle}
          </li>
        ))}
        <li className="inline-flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-fg" /> ×2
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-out" /> Out ou problème d&apos;envoi
        </li>
      </ul>
    </div>
  );
}
