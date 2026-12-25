"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { pickPlayerComptes } from "@/app/actions";
import { frDate } from "@/lib/format";
import { Icon } from "@/components/ui/Icon";
import { libelleSoirees, type SoireeFuture } from "@/lib/futurs";
import type { Mode } from "@/lib/types";
import Portail from "@/components/ui/Portail";
import { AlerteCloture } from "@/components/AlerteCloture";
import { CaseX2 } from "@/components/CaseX2";
import { BoutonX2Pick } from "@/components/BoutonX2Pick";

// Valide un joueur pour une soirée sur les comptes d'une zone (Compte 1, Compte 2 ou les comptes libres de
// l'équipe). Confirmation avant écriture ; le serveur revérifie le cycle de 30 jours.
export function PickZoneButton({
  mode,
  date,
  player,
  comptes,
  zoneLabel,
  dejaPicke,
  libelle = "Picker",
  variante = "plain",
  futurs = [],
}: {
  mode: Mode;
  date: string;
  player: string;
  comptes: string[]; // comptes sur lesquels il est encore disponible
  zoneLabel: string;
  dejaPicke: boolean; // déjà pické sur tous ces comptes pour cette soirée
  libelle?: string;
  // « large » : action principale pleine largeur (résumé en tête de Conseillés) ; « primary » : n° 1 ; « plain » : les autres.
  variante?: "large" | "primary" | "plain";
  futurs?: SoireeFuture[]; // soirées suivantes où ce joueur est déjà posé : elles recevront un autre joueur
}) {
  const router = useRouter();
  const [confirmer, setConfirmer] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [avecX2, setAvecX2] = useState(false);
  const [pending, start] = useTransition();

  if (dejaPicke) {
    // Déjà pické : on ne change pas le joueur, mais on peut y poser le x2 (bouton « ×2 »).
    return (
      <span className="inline-flex flex-wrap items-center justify-end gap-2">
        <span className="inline-flex items-center gap-1 text-[14px] font-semibold text-avail"><Icon name="coche" size={16} strokeWidth={2.4} />Pické</span>
        <BoutonX2Pick date={date} comptes={comptes} />
      </span>
    );
  }

  function valider() {
    setErreur(null);
    start(async () => {
      const res =
        futurs.length > 0
          ? await pickPlayerComptes(mode, date, player, comptes, avecX2, true)
          : await pickPlayerComptes(mode, date, player, comptes, avecX2);
      if (res.ok) {
        setConfirmer(false);
        setAvecX2(false);
        router.refresh();
      } else {
        setErreur(res.error);
      }
    });
  }

  return (
    <>
      <button
        onClick={() => setConfirmer(true)}
        className={
          variante === "large" ? "btn btn-primary w-full" : variante === "primary" ? "btn btn-primary btn-sm" : "btn btn-plain btn-sm"
        }
      >
        {libelle}
      </button>
      {confirmer && (
        <Portail><div
          className="sheet-backdrop"
          onClick={() => setConfirmer(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Confirmer le pick de ${player}`}
            className="sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="title-2">Confirmer le pick</h3>
            <p className="mt-1 text-sm text-fg-muted">
              Enregistrer <span className="font-semibold text-fg">{player}</span> pour le{" "}
              {frDate(date)} — {zoneLabel}
              {comptes.length > 1 ? ` (${comptes.length} comptes)` : ""}. Il sera bloqué 30 jours.
            </p>
            {futurs.length > 0 && (
              <p className="mt-3 rounded-[12px] bg-quest/10 px-3 py-2 text-[13px] text-quest">
                Il est déjà posé le {libelleSoirees(futurs, comptes.length > 1)}. Un autre joueur prendra sa place, puis le
                plan se recalculera.
              </p>
            )}
            <CaseX2 date={date} coche={avecX2} onChange={setAvecX2} nbComptes={comptes.length} comptes={comptes} />
            <AlerteCloture date={date} />
            {erreur && <p className="mt-3 rounded-[10px] bg-out/10 px-3 py-2 text-sm text-out">{erreur}</p>}
            <div className="mt-5 flex gap-3">
              <button
                onClick={() => setConfirmer(false)}
                disabled={pending}
                className="btn btn-plain w-full"
              >
                Annuler
              </button>
              <button
                onClick={valider}
                disabled={pending}
                className="btn btn-primary w-full"
              >
                {pending ? "…" : "Confirmer"}
              </button>
            </div>
          </div>
        </div></Portail>
      )}
    </>
  );
}
