import { bilanForme, type MatchForme } from "@/lib/forme-equipes";

function dateCourte(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" });
}

// Les derniers matchs d'une équipe en petites pastilles V / D (du plus ancien au plus récent, le plus récent à droite).
// La lettre double la couleur : lisible aussi sans distinguer le vert du rouge. Pas d'accent (réservé aux actions).
export function FormeEquipe({ equipe, forme }: { equipe: string; forme: MatchForme[] }) {
  if (forme.length === 0) {
    return (
      <p className="px-1 text-[11px] text-fg-muted" aria-label={`Forme de ${equipe} : aucun match joué`}>
        —
      </p>
    );
  }
  const { victoires, defaites } = bilanForme(forme);
  const suite = forme.map((m) => (m.victoire ? "V" : "D")).join(", ");
  return (
    <div
      role="img"
      aria-label={`Forme de ${equipe}, du plus ancien au plus récent : ${suite} (${victoires} victoire${victoires > 1 ? "s" : ""}, ${defaites} défaite${defaites > 1 ? "s" : ""})`}
      className="flex items-center gap-1 px-1"
    >
      {forme.map((m, i) => (
        <span
          key={`${m.commence_time}-${i}`}
          aria-hidden="true"
          title={`${m.victoire ? "Victoire" : "Défaite"} ${m.domicile ? "contre" : "à"} ${m.adversaire}, ${dateCourte(m.commence_time)}`}
          className={`flex h-5 w-5 items-center justify-center rounded-[6px] text-[10px] font-bold ${
            m.victoire ? "bg-avail/15 text-avail" : "bg-out/15 text-out"
          }`}
        >
          {m.victoire ? "V" : "D"}
        </span>
      ))}
    </div>
  );
}
