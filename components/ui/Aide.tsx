import Link from "next/link";

// Petit « ? » à côté d'un titre : ouvre la fiche du mode opératoire concernée (refonte du 20/12/2026).
// `fiche` = id d'une fiche de lib/modes-operatoires.ts (ancre de la page /mode-operatoire).
export function Aide({ fiche, libelle = "Comment ça marche ?" }: { fiche: string; libelle?: string }) {
  return (
    <Link
      href={`/mode-operatoire#${fiche}`}
      aria-label={libelle}
      title={libelle}
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line-strong text-[14px] font-semibold text-fg-muted active:bg-fill"
    >
      ?
    </Link>
  );
}
