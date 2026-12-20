import { Suspense, type ReactNode } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatsNav } from "@/components/stats/StatsNav";
import { Aide } from "@/components/ui/Aide";

// Cadre commun de toutes les sous-pages Stats : titre, retour vers « Plus » et menu des sous-pages.
export default function StatsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-4">
      <PageHeader titre="Résultats" sousTitre="Comptes, formules, adversaires et système" retour={{ href: "/plus", libelle: "Plus" }} action={<Aide fiche="stats" />} />
      <Suspense fallback={<div className="h-9" />}>
        <StatsNav />
      </Suspense>
      {children}
    </div>
  );
}
