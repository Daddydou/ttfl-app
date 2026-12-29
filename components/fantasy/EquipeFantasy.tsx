"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { enregistrerEquipe } from "@/app/(app)/fantasy/actions";
import { Visage } from "@/components/Visage";
import { fmtNum, majuscule } from "@/lib/format";
import {
  BUDGET,
  LIBELLES,
  POSTES,
  bilan,
  choixDuPoste,
  choixDuSixieme,
  dateLongue,
  memeSelection,
  selectionConseillee,
  type Choix,
  type Conseil,
  type FicheFantasy,
  type Selection,
} from "@/lib/fantasy";

// L'équipe de la semaine : préremplie avec l'équipe enregistrée, sinon avec le conseil du moteur. Changer un joueur recalcule
// le budget et les points attendus ; rien n'est écrit avant « C'est mon équipe ».
export function EquipeFantasy({ conseil, enregistree }: { conseil: Conseil; enregistree: Selection | null }) {
  const router = useRouter();
  const conseillee = selectionConseillee(conseil);
  const [sel, setSel] = useState<Selection>(enregistree ?? conseillee);
  const [retour, setRetour] = useState<{ ok: boolean; texte: string } | null>(null);
  const [pending, start] = useTransition();
  const { cout, attendu } = bilan(conseil, sel);
  const trop = cout > BUDGET;
  const inchangee = enregistree !== null && memeSelection(sel, enregistree);

  function choisir(i: number | "6e", pid: number | null) {
    setRetour(null);
    setSel((s) => (i === "6e" ? { ...s, sixieme: pid } : { ...s, titulaires: s.titulaires.map((p, k) => (k === i ? pid : p)) }));
  }

  function enregistrer() {
    start(async () => {
      const r = await enregistrerEquipe(conseil.semaine, sel);
      setRetour({ ok: r.ok, texte: r.ok ? (r.message ?? "Équipe enregistrée.") : r.error });
      if (r.ok) router.refresh();
    });
  }

  return (
    <section className="card overflow-hidden" aria-label={`Équipe de la semaine du ${dateLongue(conseil.semaine)}`}>
      <dl className="grid grid-cols-2 border-b border-line">
        <div className="px-4 py-3">
          <dt className="text-[13px] text-fg-muted">Budget</dt>
          <dd className={`text-[20px] font-bold tabular-nums ${trop ? "text-out" : "text-fg"}`}>
            {fmtNum(cout)} <span className="text-[13px] font-medium">/ {BUDGET} M$</span>
          </dd>
        </div>
        <div className="border-l border-line px-4 py-3">
          <dt className="text-[13px] text-fg-muted">Points attendus</dt>
          <dd className="text-[20px] font-bold tabular-nums text-fg">{fmtNum(attendu)}</dd>
        </div>
      </dl>
      <ul className="divide-y divide-line">
        {POSTES.map((poste, i) => {
          const t = conseil.titulaires.find((x) => x.poste === poste);
          return (
            <Case
              key={poste}
              libelle={LIBELLES[poste]}
              pid={sel.titulaires[i]}
              choix={choixDuPoste(conseil, poste)}
              fiches={t ? [t, ...t.remplacants] : []}
              conseille={conseillee.titulaires[i]}
              onChoisir={(pid) => choisir(i, pid)}
            />
          );
        })}
        <Case
          libelle="6e homme"
          pid={sel.sixieme}
          choix={choixDuSixieme(conseil)}
          fiches={conseil.sixieme ? [conseil.sixieme] : []}
          conseille={conseillee.sixieme}
          onChoisir={(pid) => choisir("6e", pid)}
        />
      </ul>
      <div className="space-y-2 border-t border-line p-4">
        {trop && <p className="text-[13px] text-out">Cette équipe dépasse le budget de {fmtNum(cout - BUDGET)} M$.</p>}
        {inchangee && !memeSelection(sel, conseillee) && (
          <p className="text-[13px] text-quest">Voici ton équipe posée : elle est différente de l&apos;équipe conseillée au dernier calcul.</p>
        )}
        {!memeSelection(sel, conseillee) && (
          <button type="button" className="btn btn-plain w-full" disabled={pending} onClick={() => { setRetour(null); setSel(conseillee); }}>
            Reprendre l&apos;équipe conseillée
          </button>
        )}
        {conseil.api_jeu ? (
          <p className="text-[13px] leading-relaxed text-fg-muted">
            Pose ton équipe dans le jeu : elle est relue ici à chaque calcul, tu n&apos;as rien à enregistrer. « Changer » sert à essayer un
            autre joueur et à voir ce que cela donne.
          </p>
        ) : (
          <button type="button" className="btn btn-primary w-full" disabled={pending || inchangee} onClick={enregistrer}>
            {pending ? "Enregistrement…" : inchangee ? "Équipe enregistrée" : "C'est mon équipe"}
          </button>
        )}
        {retour && (
          <p role="status" className={`text-[13px] ${retour.ok ? "text-avail" : "text-out"}`}>
            {retour.texte}
          </p>
        )}
      </div>
    </section>
  );
}

function Case({
  libelle,
  pid,
  choix,
  fiches,
  conseille,
  onChoisir,
}: {
  libelle: string;
  pid: number | null;
  choix: Choix[];
  fiches: FicheFantasy[];
  conseille: number | null;
  onChoisir: (pid: number | null) => void;
}) {
  const x = choix.find((c) => c[0] === pid);
  const fiche = fiches.find((f) => f.pid === pid);
  const autres = fiches.filter((f) => f.pid !== pid);
  return (
    <li className="px-4 py-3">
      <div className="flex items-center gap-3">
        <Visage nom={x?.[1]} taille={36} />
        <div className="min-w-0 flex-1">
          <p className="text-[12px] text-fg-muted">
            {libelle}
            {pid !== null && pid === conseille && " · conseillé"}
          </p>
          <p className="truncate text-[16px] font-semibold text-fg">
            {x ? x[1] : "À choisir"}
            {x && <span className="ml-1.5 text-[12px] font-medium text-fg-muted">{x[2]}</span>}
          </p>
        </div>
        {x && (
          <p className="shrink-0 text-right tabular-nums">
            <span className="block text-[16px] font-bold text-fg">{fmtNum(x[5])} pts</span>
            <span className="block text-[12px] text-fg-muted">{x[3]} M$</span>
          </p>
        )}
      </div>
      {fiche && (
        <p className="mt-1.5 text-[13px] leading-relaxed text-fg-muted">
          {fiche.adversaires.length} match{fiche.adversaires.length > 1 ? "s" : ""} : {fiche.adversaires.join(", ")}.
          {fiche.presence < 0.9 && <span className="text-quest"> {Math.round(fiche.presence * 100)} % de chances de jouer.</span>}
          {fiche.raisons.length > 0 && ` ${majuscule(fiche.raisons.join(", "))}.`}
        </p>
      )}
      <details className="mt-1.5">
        <summary className="cursor-pointer select-none py-1 text-[13px] font-semibold text-court-400">Changer</summary>
        <div className="mt-1 space-y-2">
          {autres.map((f) => (
            <button
              key={f.pid}
              type="button"
              onClick={() => onChoisir(f.pid)}
              className="flex min-h-[44px] w-full items-center gap-2.5 rounded-[8px] border border-line px-3 py-2 text-left active:bg-fill"
            >
              <Visage nom={f.joueur} taille={24} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold text-fg">{f.joueur}</span>
                {f.prevu && <span className="block text-[12px] text-fg-muted">gardé pour la semaine du {dateLongue(f.prevu)}</span>}
              </span>
              <span className="shrink-0 text-[13px] tabular-nums text-fg-muted">
                {fmtNum(f.valeur)} pts · {fmtNum(f.prix)} M$
              </span>
            </button>
          ))}
          <label className="block">
            <span className="mb-1 block text-[13px] text-fg-muted">Tous les joueurs du poste, du plus cher au moins cher</span>
            <select className="field w-full" aria-label={libelle} value={pid ?? ""} onChange={(e) => onChoisir(e.target.value ? Number(e.target.value) : null)}>
              <option value="">{libelle === "6e homme" ? "Aucun" : "À choisir"}</option>
              {choix.map((c) => (
                <option key={c[0]} value={c[0]}>
                  {c[1]} ({c[2]}) : {c[3]} M$, {fmtNum(c[5])} pts
                </option>
              ))}
            </select>
          </label>
        </div>
      </details>
    </li>
  );
}
