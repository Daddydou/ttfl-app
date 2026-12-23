"use client";
import { Visage } from "@/components/Visage";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlerteCloture } from "@/components/AlerteCloture";
import { listerJoueursDuSoir, pickRepartition, type JoueurDuSoir } from "@/app/actions";
import { fmtNum, frDate } from "@/lib/format";
import { aujourdhuiNY, joursEntre, normaliserNom } from "@/lib/planning";
import { libelleMois, moisDe, x2Possible } from "@/lib/x2";
import { comptesX2Libres } from "@/lib/x2-utilises";
import { useX2Utilises } from "@/components/X2UtilisesContext";
import { MARGE_BRUIT, PART_MAX, repartirEquipe } from "@/lib/repartition";
import type { Mode } from "@/lib/types";
import Portail from "@/components/ui/Portail";

// Répartit automatiquement les comptes de l'équipe entre les joueurs de la soirée, d'après la règle « bruit »
// (étude sur 5 saisons) : on ne répartit que les joueurs à moins de 3 points du meilleur, 6 comptes au plus par
// joueur. La proposition est MONTRÉE avant toute écriture ; rien n'est enregistré sans « Valider ».
export function RepartitionEquipe({
  mode,
  date,
  comptes,
  bloques,
  aUnPick,
  dejaPose,
  parCompte = {},
  x2 = {},
}: {
  mode: Mode;
  date: string;
  comptes: string[];
  bloques: Record<string, string[]>; // nom normalisé → comptes où il est bloqué (≤ 30 jours)
  aUnPick: boolean;
  dejaPose: boolean; // au moins un compte a déjà un pick posé sur le site TTFL
  parCompte?: Record<string, string>; // joueur actuel de chaque compte pour cette soirée
  x2?: Record<string, string>; // comptes dont le joueur actuel porte un x2 (posé ou voulu)
}) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [joueurs, setJoueurs] = useState<JoueurDuSoir[] | null>(null);
  const [avanceSeule, setAvanceSeule] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [groupesX2, setGroupesX2] = useState<string[]>([]); // joueurs dont les comptes reçoivent aussi le x2 du mois
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!ouvert || joueurs !== null) return;
    let annule = false;
    listerJoueursDuSoir(mode, date).then((res) => {
      if (annule) return;
      if (res.ok) {
        setJoueurs(res.joueurs);
        setAvanceSeule(res.avanceSeule);
      } else {
        setErreur(res.error);
      }
    });
    return () => {
      annule = true;
    };
  }, [ouvert, joueurs, mode, date]);

  // La rotation décale l'ordre des comptes d'une soirée à l'autre : les mêmes comptes ne sont pas toujours servis les premiers.
  const proposition = useMemo(
    () =>
      joueurs === null
        ? null
        : repartirEquipe({ joueurs, comptes, bloques, rotation: joursEntre("2026-01-01", date) }),
    [joueurs, comptes, bloques, date],
  );

  function fermer() {
    setOuvert(false);
    setErreur(null);
    setGroupesX2([]);
  }

  const x2Autorise = x2Possible(date, aujourdhuiNY());
  const x2Utilises = useX2Utilises();
  // comptes d'un groupe qui peuvent encore recevoir le x2 du mois (un x2 déjà posé ne se déplace plus)
  const libresX2 = (comptesGroupe: string[]) => comptesX2Libres(x2Utilises, comptesGroupe, date);
  const basculerX2 = (joueur: string) =>
    setGroupesX2((l) => (l.includes(joueur) ? l.filter((j) => j !== joueur) : [...l, joueur]));

  function valider() {
    if (!proposition || proposition.groupes.length === 0) return;
    setErreur(null);
    start(async () => {
      const res = await pickRepartition(
        mode,
        date,
        proposition.groupes.map((g) => ({ player: g.player, comptes: g.comptes })),
        proposition.groupes.filter((g) => groupesX2.includes(g.player)).flatMap((g) => libresX2(g.comptes)),
      );
      if (res.ok) {
        fermer();
        setJoueurs(null); // rechargé à la prochaine ouverture
        router.refresh();
      } else {
        setErreur(res.error);
      }
    });
  }

  const nbComptes = proposition ? proposition.groupes.reduce((s, g) => s + g.comptes.length, 0) : 0;

  // Changer le joueur d'un compte retire son x2 (le x2 est lié au joueur) : on prévient AVANT de valider.
  const comptesX2Perdus = useMemo(() => {
    if (!proposition) return [] as string[];
    const perdus: string[] = [];
    for (const g of proposition.groupes) {
      for (const c of g.comptes) {
        const actuel = parCompte[c];
        if (x2[c] && actuel && normaliserNom(actuel) !== normaliserNom(g.player)) perdus.push(c);
      }
    }
    return perdus.sort();
  }, [proposition, parCompte, x2]);

  return (
    <>
      <button
        onClick={() => setOuvert(true)}
        className="btn btn-secondary mt-2 w-full !min-h-[44px] !text-[16px]"
      >
        Répartir l&apos;équipe
      </button>

      {ouvert && (
        <Portail><div
          className="sheet-backdrop"
          onClick={fermer}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Répartition de l'équipe du ${frDate(date)}`}
            className="sheet flex max-h-[88vh] flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="title-2">Répartition du {frDate(date)}</h3>
            <p className="mt-0.5 text-sm text-fg-muted">
              Joueurs à moins de {MARGE_BRUIT} points du meilleur, {Math.round(PART_MAX * 100)} % des comptes au plus
              par joueur.
            </p>

            {avanceSeule && (
              <p className="mt-2 rounded-[10px] bg-quest/10 px-3 py-2 text-[13px] text-quest">
                Projections calculées à l&apos;avance : les blessures ne sont pas encore connues (elles sont vérifiées
                à 23 h 30).
              </p>
            )}
            {aUnPick && (
              <p className="mt-2 rounded-[10px] bg-quest/10 px-3 py-2 text-[13px] text-quest">
                Cette soirée a déjà des picks : la répartition les remplace.
                {dejaPose
                  ? " Certains sont déjà posés sur le site TTFL : le robot les y remplacera dans les minutes qui suivent (jusqu'à la clôture de la soirée : début du premier match, au plus tard minuit)."
                  : ""}
              </p>
            )}

            <div className="mt-3 min-h-[8rem] flex-1 overflow-y-auto rounded-[16px] bg-surface-2">
              {proposition === null && !erreur && (
                <p className="px-4 py-8 text-center text-sm text-fg-muted">Chargement…</p>
              )}
              {proposition !== null && proposition.groupes.length === 0 && (
                <p className="px-4 py-8 text-center text-sm text-fg-muted">
                  Aucun joueur disponible pour cette soirée.
                </p>
              )}
              {proposition?.groupes.map((g) => (
                <div key={g.player} className="flex items-center gap-3 border-b border-line px-3 py-3 last:border-0">
                  <Visage nom={g.player} taille={32} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-fg">{g.player}</div>
                    <div className="text-[13px] text-fg-muted">
                      {g.comptes.length} compte{g.comptes.length > 1 ? "s" : ""} : {g.comptes.join(", ")}
                    </div>
                    {x2Autorise && libresX2(g.comptes).length > 0 && (
                      <label className="mt-1 flex cursor-pointer items-center gap-2 text-[13px] font-semibold text-fg">
                        <input
                          type="checkbox"
                          checked={groupesX2.includes(g.player)}
                          onChange={() => basculerX2(g.player)}
                          aria-label={`Poser aussi le x2 de ${libelleMois(moisDe(date))} sur ${g.player}`}
                          className="h-5 w-5 shrink-0 accent-court-500"
                        />
                        + x2 de {libelleMois(moisDe(date))} sur{" "}
                        {libresX2(g.comptes).length === g.comptes.length
                          ? g.comptes.length > 1 ? "ces comptes" : "ce compte"
                          : `${libresX2(g.comptes).join(", ")} (x2 déjà posé sur les autres)`}
                      </label>
                    )}
                  </div>
                  <div className="w-10 shrink-0 text-right font-bold tabular-nums text-fg">
                    {fmtNum(g.projection)}
                  </div>
                </div>
              ))}
            </div>

            {proposition !== null && proposition.groupes.length > 0 && (
              <p className="mt-3 text-[13px] text-fg-muted">
                {proposition.coutProjection > 0
                  ? `Coût attendu : −${fmtNum(proposition.coutProjection)} points de projection pour l'équipe, contre chaque compte sur son meilleur joueur — en échange, bien moins de risque si un joueur manque.`
                  : "Aucun coût : un seul joueur est dans la marge, tous les comptes le prennent."}
              </p>
            )}
            {comptesX2Perdus.length > 0 && (
              <p className="mt-2 rounded-[10px] bg-quest/10 px-3 py-2 text-[13px] text-quest" role="status">
                Attention : le x2 du compte {comptesX2Perdus.join(", ")} sera retiré (le joueur change). Le moteur en
                replanifiera un pour les comptes 02 à 13 ; sinon, à remettre.
              </p>
            )}
            {proposition !== null && proposition.sansPick.length > 0 && (
              <p className="mt-2 rounded-[10px] bg-out/10 px-3 py-2 text-[13px] text-out">
                Aucun joueur disponible pour le(s) compte(s) {proposition.sansPick.join(", ")}.
              </p>
            )}
            <AlerteCloture date={date} />
            {erreur && <p className="mt-3 rounded-[10px] bg-out/10 px-3 py-2 text-sm text-out">{erreur}</p>}

            <div className="mt-5 flex flex-col-reverse gap-2">
              <button
                onClick={fermer}
                disabled={pending}
                className="btn btn-plain w-full"
              >
                Annuler
              </button>
              <button
                onClick={valider}
                disabled={pending || !proposition || proposition.groupes.length === 0}
                className="btn btn-primary w-full"
              >
                {pending
                  ? "…"
                  : proposition && proposition.groupes.length > 0
                    ? (
                      <span className="flex flex-col items-center leading-tight">
                        <span>Valider la répartition</span>{" "}
                        <span className="text-[13px] font-medium opacity-80">
                          {`(${proposition.groupes.length} joueur${proposition.groupes.length > 1 ? "s" : ""}, ${nbComptes} comptes)`}
                        </span>
                      </span>
                    )
                    : "Valider la répartition"}
              </button>
            </div>
          </div>
        </div></Portail>
      )}
    </>
  );
}
