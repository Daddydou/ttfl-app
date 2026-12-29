import { createClient } from "@/lib/supabase/server";
import { EquipeFantasy } from "@/components/fantasy/EquipeFantasy";
import { Visage } from "@/components/Visage";
import { Aide } from "@/components/ui/Aide";
import { PageHeader } from "@/components/ui/PageHeader";
import { ageMs, fmtNum, humanAge } from "@/lib/format";
import { URL_JEU, dateLongue, heureCloture, selectionJouee, type Conseil, type EquipeJouee } from "@/lib/fantasy";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fantasy — TTFL" };

// Fantasy NBA : l'équipe conseillée par le moteur pour la prochaine semaine, l'équipe jouée et les scores. Lecture seule, sauf
// l'enregistrement de l'équipe jouée (actions.ts). Tables absentes ou vides : message d'attente, jamais d'erreur.
export default async function FantasyPage() {
  const supabase = await createClient();
  const [{ data: conseils }, { data: equipes }] = await Promise.all([
    supabase
      .from("ttfl_fantasy_conseils")
      .select("semaine,donnees,calcule_le")
      .order("semaine", { ascending: false })
      .limit(3)
      .returns<{ semaine: string; donnees: Conseil; calcule_le: string }[]>(),
    supabase
      .from("ttfl_fantasy_equipes")
      .select("semaine,titulaires,sixieme,score,detail")
      .order("semaine", { ascending: false })
      .returns<EquipeJouee[]>(),
  ]);

  const actuel = conseils?.[0];
  if (!actuel) {
    return (
      <div className="space-y-4">
        <PageHeader titre="Fantasy" retour={{ href: "/plus", libelle: "Plus" }} action={<Aide fiche="fantasy" />} />
        <p className="card px-4 py-8 text-center text-[15px] text-fg-muted">
          Aucune équipe calculée pour le moment. Le moteur la prépare chaque matin vers 9 h 40.
        </p>
      </div>
    );
  }

  const c = actuel.donnees;
  const jouees = equipes ?? [];
  const jouee = (semaine: string) => jouees.find((e) => e.semaine === semaine);
  const passees = jouees.filter((e) => e.semaine < c.semaine);
  const total = passees.reduce((t, e) => t + Number(e.score ?? 0), 0);
  const precedents = (conseils ?? []).slice(1);
  const enregistree = jouee(c.semaine);

  return (
    <div className="space-y-4">
      <PageHeader
        titre="Fantasy"
        sousTitre={`Semaine ${c.numero} sur ${c.nb_semaines}, du ${dateLongue(c.semaine)} au ${dateLongue(c.fin)}`}
        retour={{ href: "/plus", libelle: "Plus" }}
        action={<Aide fiche="fantasy" />}
      />

      {precedents
        .filter((p) => c.equipes_manquantes.includes(p.semaine) && !jouee(p.semaine))
        .map((p) => (
          <div key={p.semaine} className="space-y-2">
            <p className="px-1 text-[15px] text-quest">
              Quelle équipe as-tu jouée la semaine du {dateLongue(p.semaine)} ? Sans elle, le conseil peut te proposer un joueur déjà utilisé.
            </p>
            <EquipeFantasy conseil={p.donnees} enregistree={null} />
          </div>
        ))}

      <div className="card space-y-1.5 px-4 py-3 text-[13px] leading-relaxed text-fg-muted">
        <p>
          {c.apercu
            ? `Aperçu : les prix sortent le lundi à 9 h, l'équipe peut encore changer.`
            : `À poser avant ${heureCloture(c.cloture)}, début du premier match.`}{" "}
          Calculé {humanAge(Math.round(ageMs(actuel.calcule_le) / 60000))}.
        </p>
        {!c.postes_exacts && <p>Certains postes sont estimés : vérifie dans le jeu que chaque joueur y est bien au poste indiqué.</p>}
        <a href={URL_JEU} target="_blank" rel="noreferrer" className="inline-block py-1 font-semibold text-court-400">
          Ouvrir le jeu
        </a>
      </div>

      <EquipeFantasy key={c.semaine} conseil={c} enregistree={enregistree ? selectionJouee(enregistree) : null} />

      {c.plus_tard.length > 0 && (
        <section>
          <h2 className="section-label mb-2">Gardés pour plus tard</h2>
          <ul className="card divide-y divide-line overflow-hidden">
            {c.plus_tard.map((p) => (
              <li key={p.joueur} className="flex items-center gap-2.5 px-4 py-2">
                <Visage nom={p.joueur} taille={24} />
                <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-fg">
                  {p.joueur}
                  <span className="ml-1.5 text-[12px] font-medium text-fg-muted">{p.equipe}</span>
                </span>
                <span className="shrink-0 text-[13px] text-fg-muted">vers le {dateLongue(p.semaine)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-1.5 px-1 text-[13px] text-fg-muted">Prévision du jour : elle est refaite à chaque calcul.</p>
        </section>
      )}

      {passees.length > 0 && (
        <section>
          <h2 className="section-label mb-2">Semaines jouées ({fmtNum(total)} points)</h2>
          <div className="space-y-2">
            {passees.map((e) => {
              const ancien = precedents.find((p) => p.semaine === e.semaine);
              return (
                <details key={e.semaine} className="card overflow-hidden">
                  <summary className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3">
                    <span className="text-[15px] text-fg">
                      Semaine du {dateLongue(e.semaine)}
                      {e.detail && !e.detail.finie && <span className="ml-1.5 text-[12px] text-fg-muted">en cours</span>}
                    </span>
                    <span className="text-[16px] font-bold tabular-nums text-fg">{e.score === null ? "–" : fmtNum(Number(e.score))}</span>
                  </summary>
                  <ul className="divide-y divide-line border-t border-line">
                    {[...e.titulaires, ...(e.sixieme ? [e.sixieme] : [])].map((j) => {
                      const r = e.detail?.joueurs[String(j.pid)];
                      return (
                        <li key={j.pid} className="flex items-center gap-2.5 px-4 py-2 text-[14px]">
                          <Visage nom={j.joueur} taille={24} />
                          <span className="min-w-0 flex-1 truncate text-fg">
                            {j.joueur}
                            {!j.poste && <span className="ml-1.5 text-[12px] text-fg-muted">6e homme{r && !r.compte ? ", resté sur le banc" : ""}</span>}
                          </span>
                          <span className="shrink-0 tabular-nums text-fg-muted">
                            {r && r.moyenne !== null ? `${fmtNum(r.moyenne)} (${r.matchs} m.)` : "pas joué"}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  {ancien && !c.api_jeu && (
                    <details className="border-t border-line p-4">
                      <summary className="cursor-pointer text-[13px] font-semibold text-court-400">Corriger cette équipe</summary>
                      <div className="mt-3">
                        <EquipeFantasy conseil={ancien.donnees} enregistree={selectionJouee(e)} />
                      </div>
                    </details>
                  )}
                </details>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
