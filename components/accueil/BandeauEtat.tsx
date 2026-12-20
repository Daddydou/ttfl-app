import Link from "next/link";
import { Cloture } from "@/components/Cloture";

// Bandeau d'état en haut de l'accueil (refonte du 20/12/2026) : en une ligne, « tout est-il posé ? » et « le moteur
// tourne-t-il ? ». Couleurs de statut uniquement (vert / ambre / framboise), jamais l'accent.
export interface EtatMoteur {
  finLe: string | null; // fin du dernier passage du moteur dans le cloud
  enEchec: boolean; // dernier passage terminé avec une erreur
}

export function texteMoteur(m: EtatMoteur, maintenantMs: number): { texte: string; ton: "ok" | "warn" | "danger" } {
  if (!m.finLe) return { texte: "moteur : aucun passage connu", ton: "warn" };
  const min = Math.max(0, Math.round((maintenantMs - Date.parse(m.finLe)) / 60000));
  const age = min < 60 ? `${min} min` : min < 48 * 60 ? `${Math.floor(min / 60)} h` : `${Math.floor(min / 1440)} j`;
  if (m.enEchec) return { texte: `moteur : dernier passage en échec (il y a ${age})`, ton: "danger" };
  // Le moteur passe à heures fixes (9 h 40, 10 h 20, 15 h 20, puis le soir) : 6 h sans passage n'est pas anormal.
  return { texte: `moteur OK · il y a ${age}`, ton: min > 8 * 60 ? "warn" : "ok" };
}

const TON = { ok: "text-avail", warn: "text-quest", danger: "text-out" } as const;

export function BandeauEtat({
  poses,
  total,
  secret,
  matchCeSoir,
  cloture,
  moteur,
  maintenantMs,
}: {
  poses: number;
  total: number;
  secret: boolean; // le compte 02 est secret ce soir (non compté)
  matchCeSoir: boolean;
  cloture: string | null;
  moteur: EtatMoteur;
  maintenantMs: number;
}) {
  const m = texteMoteur(moteur, maintenantMs);
  const complet = poses >= total;
  return (
    <section className="card flex flex-col gap-1 px-4 py-3" aria-label="État de la soirée">
      {matchCeSoir ? (
        <Link href="/agenda" className="flex items-baseline justify-between gap-3">
          <span className={`num text-[17px] font-semibold ${complet ? "text-avail" : "text-quest"}`}>
            {poses}/{total} posés sur TTFL
          </span>
          {secret && <span className="text-[12px] text-fg-muted">+ compte 02 secret</span>}
        </Link>
      ) : (
        <span className="text-[17px] font-semibold text-fg-muted">Pas de soirée TTFL ce soir</span>
      )}
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        {matchCeSoir ? <Cloture iso={cloture} /> : <span />}
        <Link href="/admin" className={`text-[13px] font-medium ${TON[m.ton]}`}>
          {m.texte}
        </Link>
      </div>
    </section>
  );
}
