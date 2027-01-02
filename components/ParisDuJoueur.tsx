import type { ParisJoueur } from "@/lib/paris-joueurs";

// Virgule française, comme les repères juste au-dessus dans la fiche.
const ligne = (n: number | null): string =>
  n === null ? "—" : n.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const MARCHES: [keyof ParisJoueur, string][] = [
  ["points", "Points"],
  ["rebonds", "Rebonds"],
  ["passes", "Passes"],
  ["pra", "Total des trois"],
];

// « Paris du soir » de la fiche joueur : les lignes des bookmakers, telles que relevées par le moteur. Affichage seul :
// la projection affichée n'en tient pas compte. `undefined` = soirée sans paris relevés, rien ne s'affiche.
export function ParisDuJoueur({ paris }: { paris: ParisJoueur | null | undefined }) {
  if (paris === undefined) return null;
  return (
    <div>
      <p className="text-[12px] font-medium uppercase tracking-wide text-fg-muted">Paris du soir · DraftKings</p>
      {paris === null ? (
        <p className="mt-1 text-[13px] text-fg-muted">Pas de paris trouvés pour ce joueur.</p>
      ) : (
        <>
          <dl className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px]">
            {MARCHES.map(([cle, libelle]) => (
              <div key={cle} className="flex items-baseline justify-between gap-2">
                <dt className="text-fg-muted">{libelle}</dt>
                <dd className="num font-semibold text-fg">{ligne(paris[cle])}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-1.5 text-[12px] leading-snug text-fg-muted">
            Lignes d&apos;ouverture : pour le bookmaker, environ une chance sur deux de faire plus.
          </p>
        </>
      )}
    </div>
  );
}
