import type { ReactNode } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import type { ATraiter } from "@/lib/a-traiter";

// Boîte « À traiter » de l'accueil (refonte du 20/12/2026). Vide la plupart du temps : c'est voulu, un seul coup d'œil.
// `enTete` : alertes existantes (système, picks de ce soir devenus Out / Questionable avec leurs boutons).
const TON = {
  danger: "text-out",
  warn: "text-quest",
  info: "text-fg-muted",
} as const;

export function ATraiterCard({ items, enTete, rien }: { items: ATraiter[]; enTete?: ReactNode; rien: boolean }) {
  return (
    <section className="card space-y-3 p-4" aria-labelledby="titre-a-traiter">
      <h2 id="titre-a-traiter" className="title-2">
        À traiter
      </h2>
      {enTete}
      {items.length > 0 && (
        <ul className="overflow-hidden rounded-[14px] bg-surface-2">
          {items.map((it) => (
            <li key={it.id} className="list-row !p-0">
              <Link href={it.href} className="flex w-full items-center gap-3 px-4 py-3 active:bg-fill/60">
                <span className={`h-2 w-2 shrink-0 rounded-full ${it.ton === "danger" ? "bg-out" : it.ton === "warn" ? "bg-quest" : "bg-fg-faint"}`} aria-hidden="true" />
                <span className={`min-w-0 flex-1 text-[15px] ${TON[it.ton]}`}>{it.texte}</span>
                <Icon name="chevron" size={14} className="shrink-0 text-fg-faint" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {rien && (
        <p className="inline-flex items-center gap-2 text-[15px] text-avail">
          <Icon name="coche" size={16} strokeWidth={2.4} /> Rien à traiter : tout suit son cours.
        </p>
      )}
    </section>
  );
}
