import Link from "next/link";
import { Visage } from "@/components/Visage";
import type { PositionJoueur } from "@/lib/agenda";

// Recherche d'un joueur sur les 13 comptes (refonte du 20/12/2026) : formulaire GET (marche sans JavaScript) + liste de
// noms connus proposée par le navigateur (datalist).
const fr = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

export function RechercheJoueur({
  valeur,
  noms,
  joueur,
  positions,
  aujourdhui,
}: {
  valeur: string;
  noms: string[];
  joueur: string | null; // nom retenu (le plus proche de la recherche), null = rien trouvé
  positions: PositionJoueur[];
  aujourdhui: string;
}) {
  return (
    <section className="space-y-3" aria-label="Recherche d'un joueur">
      <form action="/agenda" method="get" className="flex gap-2">
        <input
          name="joueur"
          defaultValue={valeur}
          list="agenda-noms"
          placeholder="Où est… (ex. Curry)"
          className="field min-w-0 flex-1"
          autoComplete="off"
          aria-label="Nom du joueur"
        />
        <datalist id="agenda-noms">
          {noms.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <button type="submit" className="btn btn-primary !px-4">
          Chercher
        </button>
      </form>

      {valeur && !joueur && <p className="text-[14px] text-fg-muted">Aucun joueur connu ne correspond à « {valeur} ».</p>}

      {joueur && (
        <div className="card p-4">
          <p className="mb-2 flex items-center gap-2 text-[17px] font-semibold">
            <Visage nom={joueur} taille={28} /> {joueur}
          </p>
          <ul className="divide-y divide-line">
            {positions.map((p) => {
              const libre = !p.libreLe || p.libreLe <= aujourdhui;
              return (
                <li key={p.compte} className="flex items-baseline gap-3 py-2 text-[14px]">
                  <Link href={`/agenda?compte=${p.compte}`} className="num w-8 shrink-0 font-semibold text-fg-muted">
                    {p.compte}
                  </Link>
                  <span className="min-w-0 flex-1">
                    {p.prevus.length > 0 && <span className="text-fg">prévu le {p.prevus.map(fr).join(", ")}</span>}
                    {p.prevus.length > 0 && p.dernier && " · "}
                    {p.dernier && <span className="text-fg-muted">dernier pick le {fr(p.dernier)}</span>}
                    {p.prevus.length === 0 && !p.dernier && <span className="text-fg-faint">jamais pris ces 30 derniers jours</span>}
                  </span>
                  <span className={`shrink-0 text-[13px] font-medium ${libre ? "text-avail" : "text-fg-muted"}`}>
                    {libre ? "libre" : `libre le ${fr(p.libreLe!)}`}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-[12px] text-fg-faint">
            Règle du site : un joueur est bloqué 30 jours avant et après chaque pick du même compte. Les soirées secrètes du
            compte 02 ne sont pas montrées.
          </p>
        </div>
      )}
    </section>
  );
}
