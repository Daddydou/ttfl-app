"use client";

import { useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { Visage } from "@/components/Visage";
import { BadgeX2 } from "@/components/BadgeX2";
import { BadgeQuestionable } from "@/components/BadgeQuestionable";
import { libelleOut } from "@/lib/outs";
import { hrefConseilles } from "@/lib/ce-soir-comptes";
import type { CaseAgenda } from "@/lib/agenda";

// Vue d'un compte, soirée par soirée jusqu'à la fin du mois (refonte du 20/12/2026). Balayer à gauche / à droite passe
// au compte suivant / précédent ; les flèches font la même chose pour qui ne balaie pas.
const SEUIL_BALAYAGE = 70; // px à l'horizontale, et nettement plus qu'à la verticale

function dateLongue(date: string, aujourdhui: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  const txt = d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  return date === aujourdhui ? `Ce soir · ${txt}` : txt.charAt(0).toUpperCase() + txt.slice(1);
}

const ETIQUETTE = {
  pose: { texte: "sur TTFL", classe: "text-avail" },
  prevu: { texte: "à envoyer", classe: "text-quest" },
  plan: { texte: "plan, rien de posé", classe: "text-fg-faint" },
  vide: { texte: "aucun pick", classe: "text-out" },
  secret: { texte: "", classe: "" },
  sans_match: { texte: "", classe: "" },
} as const;

export function VueCompte({
  compte,
  cases,
  aujourdhui,
  precedent,
  suivant,
  formule,
}: {
  compte: string;
  cases: CaseAgenda[];
  aujourdhui: string;
  precedent: string;
  suivant: string;
  formule: string | null;
}) {
  const router = useRouter();
  const depart = useRef<{ x: number; y: number } | null>(null);

  return (
    <section
      aria-label={`Compte ${compte}`}
      className="space-y-3"
      onTouchStart={(e) => {
        const t = e.touches[0];
        depart.current = { x: t.clientX, y: t.clientY };
      }}
      onTouchEnd={(e) => {
        const d = depart.current;
        depart.current = null;
        if (!d) return;
        const t = e.changedTouches[0];
        const dx = t.clientX - d.x;
        const dy = t.clientY - d.y;
        if (Math.abs(dx) < SEUIL_BALAYAGE || Math.abs(dx) < 2 * Math.abs(dy)) return;
        router.push(`/agenda?compte=${dx < 0 ? suivant : precedent}`);
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <Link href={`/agenda?compte=${precedent}`} className="btn btn-secondary !min-h-[40px] !px-3" aria-label={`Compte ${precedent}`}>
          <Icon name="chevron" size={16} className="rotate-180" /> {precedent}
        </Link>
        <div className="text-center">
          <p className="title-2 num">Compte {compte}</p>
          {formule && <p className="text-[12px] text-fg-muted">Plan 30 : formule {formule}</p>}
        </div>
        <Link href={`/agenda?compte=${suivant}`} className="btn btn-secondary !min-h-[40px] !px-3" aria-label={`Compte ${suivant}`}>
          {suivant} <Icon name="chevron" size={16} />
        </Link>
      </div>

      <ul className="card overflow-hidden">
        {cases.map((c) => {
          if (c.etat === "sans_match") {
            return (
              <li key={c.date} id={`j-${c.date}`} className="list-row scroll-mt-24 py-2 text-[13px] text-fg-faint">
                {dateLongue(c.date, aujourdhui)} · pas de soirée TTFL
              </li>
            );
          }
          const lien = `${hrefConseilles(compte)}&date=${c.date}`;
          const e = ETIQUETTE[c.etat];
          return (
            <li key={c.date} id={`j-${c.date}`} className="list-row !block scroll-mt-24 space-y-1 py-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className={`text-[13px] ${c.date === aujourdhui ? "font-semibold text-fg" : "text-fg-muted"}`}>
                  {dateLongue(c.date, aujourdhui)}
                </span>
                {e.texte && <span className={`shrink-0 text-[12px] font-medium ${e.classe}`}>{e.texte}</span>}
              </div>
              {c.etat === "secret" ? (
                <p className="inline-flex items-center gap-1.5 text-[15px] text-fg-muted">
                  <Icon name="cadenas" size={15} strokeWidth={2} /> secret jusqu&apos;à la clôture
                </p>
              ) : c.joueur ? (
                <div className="flex items-center gap-2">
                  <Visage nom={c.joueur} taille={28} />
                  <span className={`min-w-0 truncate text-[17px] font-semibold ${c.etat === "plan" ? "text-fg-muted" : "text-fg"}`}>
                    {c.joueur}
                  </span>
                  <BadgeX2 etat={c.x2} />
                  <BadgeQuestionable joueur={c.joueur} date={c.date} />
                  {c.projection !== null && <span className="num ml-auto shrink-0 text-[13px] text-fg-muted">{Math.round(c.projection)}</span>}
                </div>
              ) : (
                <p className="text-[15px] font-semibold text-out">Rien de prévu</p>
              )}
              {c.outDepuis && (
                <p className="text-[13px] font-medium text-out">{libelleOut(c.outDepuis, aujourdhui)} : risque de 0 point</p>
              )}
              {c.planJoueur && (
                <p className="text-[13px] text-fg-muted">
                  Le plan propose maintenant <span className="text-fg">{c.planJoueur}</span> (réaligné automatiquement le matin si
                  tu n&apos;as pas touché à ce pick).
                </p>
              )}
              {c.probleme && <p className="text-[13px] font-medium text-out">Envoi : {c.probleme}</p>}
              {c.etat !== "secret" && c.date >= aujourdhui && (
                <Link href={lien} className="inline-flex min-h-[36px] items-center gap-1 text-[14px] text-court-400 active:opacity-60">
                  {c.joueur && c.etat !== "plan" ? "Changer" : "Choisir un joueur"} <Icon name="chevron" size={14} />
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-center text-[12px] text-fg-faint">Balaie l&apos;écran pour passer d&apos;un compte à l&apos;autre.</p>
    </section>
  );
}
