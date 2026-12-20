import Link from "next/link";
import { Visage } from "@/components/Visage";
import { BadgeX2 } from "@/components/BadgeX2";
import { BadgeQuestionable } from "@/components/BadgeQuestionable";
import { LIBELLE_PROFIL, PROFIL_TOI, ecartAvecMeilleureFormule } from "@/lib/aide-01";
import type { RapportSuivi } from "@/lib/suivi-formules";
import type { EtatBadgeX2 } from "@/lib/x2-affichage";
import { normaliserNom } from "@/lib/planning";

// Carte « Compte 01 ce soir » (refonte du 20/12/2026) : ton choix face au meilleur joueur encore disponible pour ce
// compte, puis tes choix de la saison face aux formules du Plan 30. Lecture seule : les projections viennent du moteur.
export function Carte01({
  date,
  joueur,
  projection,
  x2,
  meilleur,
  saison,
}: {
  date: string;
  joueur: string | null;
  projection: number | null;
  x2: EtatBadgeX2 | null;
  meilleur: { joueur: string; projection: number | null } | null; // n°1 des conseillés du compte 01 ce soir
  saison: RapportSuivi | null;
}) {
  const memeJoueur = !!joueur && !!meilleur && normaliserNom(meilleur.joueur) === normaliserNom(joueur);
  const ecart = projection !== null && meilleur?.projection != null && !memeJoueur ? Math.round(meilleur.projection - projection) : null;
  const vs = saison ? ecartAvecMeilleureFormule(saison) : null;
  return (
    <section className="card space-y-3 p-4" aria-labelledby="titre-c01">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="titre-c01" className="title-2">
          Compte 01 ce soir
        </h2>
        <Link href="/ce-soir?pour=c01" className="text-[14px] text-court-400 active:opacity-60">
          {joueur ? "Changer" : "Choisir"}
        </Link>
      </div>

      {joueur ? (
        <div className="flex items-center gap-2">
          <Visage nom={joueur} taille={32} />
          <span className="min-w-0 truncate text-[19px] font-semibold">{joueur}</span>
          <BadgeX2 etat={x2} />
          <BadgeQuestionable joueur={joueur} date={date} />
          {projection !== null && <span className="num ml-auto text-[15px] text-fg-muted">{Math.round(projection)}</span>}
        </div>
      ) : (
        <p className="text-[17px] font-semibold text-quest">Pas encore de pick</p>
      )}

      {meilleur &&
        (memeJoueur ? (
          <p className="text-[14px] text-avail">C&apos;est aussi le meilleur joueur encore disponible pour ce compte.</p>
        ) : (
          <p className="text-[14px] text-fg-muted">
            Meilleur disponible : <span className="font-semibold text-fg">{meilleur.joueur}</span>
            {meilleur.projection !== null && <span className="num"> ({Math.round(meilleur.projection)})</span>}
            {ecart !== null && ecart > 0 && <span className="num text-quest"> · +{ecart} de projection</span>}
          </p>
        ))}

      {saison && saison.soirees >= 5 && (
        <details className="rounded-[14px] bg-surface-2 px-4 py-3">
          <summary className="cursor-pointer text-[14px] text-fg">
            Ta saison face aux formules{" "}
            {vs && (
              <span className={`num ${vs.ecart >= 0 ? "text-avail" : "text-quest"}`}>
                ({vs.ecart >= 0 ? "+" : ""}
                {vs.ecart} pt/soirée vs {LIBELLE_PROFIL[vs.formule] ?? vs.formule})
              </span>
            )}
          </summary>
          <ul className="mt-2 space-y-1 text-[14px]">
            {saison.formules.map((f) => (
              <li key={f.profil} className={`flex justify-between gap-3 ${f.profil === PROFIL_TOI ? "font-semibold text-fg" : "text-fg-muted"}`}>
                <span>{LIBELLE_PROFIL[f.profil] ?? f.profil}</span>
                <span className="num">{f.moyenne === null ? "—" : f.moyenne.toFixed(1)} / soirée</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[12px] text-fg-faint">
            Sur les {saison.soirees} mêmes soirées. Les formules jouent sur des comptes virtuels (rien n&apos;est envoyé) avec leur
            propre cycle de 30 jours. Un écart de 1 à 2 points reste dans le hasard sur quelques semaines. Les cases vides du
            compte 01 sont déjà remplies d&apos;avance par son Plan 30 : tu n&apos;as qu&apos;à corriger.
          </p>
        </details>
      )}
    </section>
  );
}
