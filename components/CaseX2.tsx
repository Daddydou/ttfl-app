"use client";

import { useId } from "react";
import { aujourdhuiNY } from "@/lib/planning";
import { libelleMois, moisDe, x2Possible } from "@/lib/x2";
import { comptesX2Libres } from "@/lib/x2-utilises";
import { useX2Utilises } from "@/components/X2UtilisesContext";

// Case « poser aussi le x2 » : à mettre dans toute fenêtre où l'on pose ou modifie un joueur. Le x2 est lié au joueur
// et à la soirée (un par mois et par compte) ; le serveur revérifie et refuse tout si le x2 n'est pas possible.
// Ne s'affiche pas pour une soirée passée ou hors de la saison du x2 (novembre → avril), ni quand le x2 du mois est
// déjà posé sur tous les comptes concernés (règle du 29/11/2026). Les comptes déjà servis sont signalés.
export function CaseX2({
  date,
  coche,
  onChange,
  nbComptes = 1,
  libelle,
  comptes,
}: {
  date: string;
  coche: boolean;
  onChange: (valeur: boolean) => void;
  nbComptes?: number;
  libelle?: string; // remplace le texte par défaut (ex. « sur ce groupe »)
  comptes?: string[]; // comptes concernés : ceux dont le x2 du mois est déjà posé sont exclus
}) {
  const id = useId();
  const utilises = useX2Utilises();
  const libres = comptes ? comptesX2Libres(utilises, comptes, date) : null;
  if (!x2Possible(date, aujourdhuiNY())) return null;
  if (libres && libres.length === 0) return null;
  const deja = comptes && libres ? comptes.filter((c) => !libres.includes(c)) : [];
  const nb = libres ? libres.length : nbComptes;
  const mois = libelleMois(moisDe(date));
  return (
    <div className="mt-3 rounded-[12px] bg-surface-2 px-3 py-2.5">
      <label htmlFor={id} className="flex cursor-pointer items-start gap-3">
        <input
          id={id}
          type="checkbox"
          checked={coche}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-0.5 h-6 w-6 shrink-0 accent-court-500"
        />
        <span className="text-[14px] font-semibold leading-snug text-fg">
          {libelle ?? `Poser aussi le x2 de ${mois}`}
          {nb > 1 ? ` (${nb} comptes)` : ""}
        </span>
      </label>
      {deja.length > 0 && (
        <p className="mt-1.5 pl-9 text-[13px] leading-snug text-fg-muted">
          x2 de {mois} déjà posé : {deja.length > 1 ? "comptes" : "compte"} {deja.join(", ")} (non concerné{deja.length > 1 ? "s" : ""}).
        </p>
      )}
      {coche && (
        <p className="mt-1.5 pl-9 text-[13px] leading-snug text-fg-muted">
          Un seul x2 par mois et par compte : un x2 prévu mais pas encore posé est déplacé sur cette soirée ; un x2 déjà
          posé ne bouge plus. Lié au joueur : si le pick change, le x2 saute.
        </p>
      )}
    </div>
  );
}
