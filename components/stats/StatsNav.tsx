"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

// Menu des sous-pages Résultats (refonte du 20/12/2026) : 3 familles au lieu de 8 onglets à la suite, puis les pages de
// la famille ouverte. Garde le mode choisi (?mode=) d'une page à l'autre.
export const SOUS_PAGES = [
  { href: "/stats", libelle: "Aperçu", famille: "resultats" },
  { href: "/stats/equipe", libelle: "Comptes", famille: "resultats" },
  { href: "/stats/mes-picks", libelle: "Compte 01", famille: "resultats" },
  { href: "/stats/strategie", libelle: "Formules et x2", famille: "resultats" },
  { href: "/stats/adversaires", libelle: "Adversaires", famille: "autour" },
  { href: "/stats/joueurs-nba", libelle: "Joueurs NBA", famille: "autour" },
  { href: "/stats/vainqueurs", libelle: "Vainqueurs", famille: "autour" },
  { href: "/stats/systeme", libelle: "Système", famille: "systeme" },
] as const;

export const FAMILLES = [
  { id: "resultats", libelle: "Mes résultats" },
  { id: "autour", libelle: "Adversaires et NBA" },
  { id: "systeme", libelle: "Système" },
] as const;

export function pageActive(chemin: string) {
  return (
    [...SOUS_PAGES].reverse().find((p) => (p.href === "/stats" ? chemin === "/stats" : chemin.startsWith(p.href))) ?? SOUS_PAGES[0]
  );
}

export function StatsNav() {
  const chemin = usePathname();
  const mode = useSearchParams().get("mode");
  const suffixe = mode === "regular" || mode === "playoffs" ? `?mode=${mode}` : "";
  const active = pageActive(chemin);
  const pagesFamille = SOUS_PAGES.filter((p) => p.famille === active.famille);
  return (
    <nav aria-label="Sous-pages des résultats" className="space-y-2">
      <ul className="grid grid-cols-3 gap-1 rounded-[12px] bg-surface-2 p-1">
        {FAMILLES.map((f) => {
          const premiere = SOUS_PAGES.find((p) => p.famille === f.id)!;
          const on = f.id === active.famille;
          return (
            <li key={f.id}>
              <Link
                href={`${premiere.href}${suffixe}`}
                className={`block rounded-[9px] px-2 py-2 text-center text-[13px] ${on ? "bg-thumb font-semibold text-fg" : "text-fg-muted"}`}
                aria-current={on ? "true" : undefined}
              >
                {f.libelle}
              </Link>
            </li>
          );
        })}
      </ul>
      {pagesFamille.length > 1 && (
        <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {pagesFamille.map((p) => {
            const actif = p.href === active.href;
            return (
              <li key={p.href} className="shrink-0">
                <Link href={`${p.href}${suffixe}`} className={`chip block ${actif ? "chip-on" : ""}`} aria-current={actif ? "page" : undefined}>
                  {p.libelle}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </nav>
  );
}
