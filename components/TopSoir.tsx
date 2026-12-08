import { Visage } from "@/components/Visage";
import { PastilleVue } from "@/components/BadgeQuestionable";
import { nb } from "@/lib/format";
import { titreSoiree } from "@/lib/recap-nuit";
import { projectionAffichee, type LigneTopSoir, type SourceTopSoir } from "@/lib/top-soir";

const VISIBLES = 10; // les autres sont repliés (native <details>, aucun JS), comme « Top 30 de la nuit »

function Ligne({ l }: { l: LigneTopSoir }) {
  return (
    <li className="flex items-center gap-2.5 px-4 py-2">
      <span className="w-6 shrink-0 text-right text-[13px] font-bold tabular-nums text-fg-muted">{l.rang}</span>
      <Visage nom={l.player} taille={24} className="self-center" />
      <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-fg">
        {l.player}
        {l.team && <span className="ml-1.5 text-[12px] font-medium text-fg-muted">{l.team}</span>}
        {l.status === "Questionable" && <PastilleVue className="ml-1.5" />}
      </span>
      <span className="shrink-0 text-[15px] font-bold tabular-nums text-fg">{projectionAffichee(l.projection)}</span>
    </li>
  );
}

export function TopSoir({
  soiree,
  aujourdhui,
  top,
  source,
}: {
  soiree: string;
  /** Date du jour (New York) : si la soirée affichée est plus tard, on le dit. */
  aujourdhui: string;
  top: LigneTopSoir[];
  source: SourceTopSoir;
}) {
  if (top.length === 0) return null;
  const debut = top.slice(0, VISIBLES);
  const suite = top.slice(VISIBLES);
  const prochaine = soiree > aujourdhui;

  return (
    <section className="card overflow-hidden" aria-label="Top possible de la soirée">
      <div className="px-4 pb-2 pt-4">
        <p className="section-label">Top {top.length} possible</p>
        <p className="mt-0.5 text-[13px] text-fg-muted">
          {prochaine ? "Prochaine soirée : " : "Soirée du "}
          {titreSoiree(soiree)} · {nb(top.length, "joueur")} projeté{top.length > 1 ? "s" : ""}, sans aucune restriction
          (cycle de 30 jours et absents ignorés).
          {source === "avance" && " Blessures pas encore vérifiées."}
        </p>
      </div>
      <ol className="divide-y divide-line">
        {debut.map((l) => (
          <Ligne key={`${l.rang}-${l.player}`} l={l} />
        ))}
      </ol>
      {suite.length > 0 && (
        <details className="group border-t border-line">
          <summary className="cursor-pointer select-none px-4 py-2.5 text-[13px] font-semibold text-fg-muted">
            Voir les {suite.length} suivants
          </summary>
          <ol className="divide-y divide-line border-t border-line">
            {suite.map((l) => (
              <Ligne key={`${l.rang}-${l.player}`} l={l} />
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}
