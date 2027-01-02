\# TTFL App



Appli mobile de la chaîne TTFL : pick du soir, historique, stats, absents.

Next.js 16, Supabase Auth + RLS, PWA. Ne calcule rien elle-même : elle

affiche ce que le moteur Python (C:\\Users\\lolor\\Projets\\ttfl) a déjà

poussé dans Supabase.



\## Commandes



\- npm run dev

\- npm run build

\- npm run lint (ESLint flat, eslint.config.mjs)

\- npm test (Vitest, dossier tests/)



\## Où est quoi



\- app/(app)/ : pages protégées (accueil, ce-soir, picks, stats, absents)

\- app/login/ : connexion

\- lib/supabase/ : clients Supabase (server.ts = serveur, client.ts = navigateur)



\## Règles



\- Ne jamais recalculer un pick ou une stat ici : lecture seule depuis Supabase.

\- Next 16 : cookies()/headers() sont async (voir lib/supabase/server.ts, createClient() est async). searchParams aussi (voir app/(app)/picks et stats).

\- lib/supabase/client.ts, components/RealtimeRuns.tsx et components/NewRunNotifier.tsx utilisent le client NAVIGATEUR : toujours synchrone, ne jamais y ajouter await sur les cookies.

\- La clé service-role Supabase ne doit jamais apparaître dans ce projet (app grand public, pas de service-role côté client).



\## Je suis débutant



\- Réponds-moi toujours en français.

\- Demande avant toute suppression de fichier.




\## En attente (à rappeler à l'utilisateur quand ça se débloque)



\- Graphique du classement sur la saison : le classement n'est dans aucune table Supabase. Il faut d'abord que le moteur (ttfl/pont/push_to_supabase.py) le pousse. La courbe du score existe déjà (Stats > Progression).

\- Avis de l'agent IA sous le pick du soir (PickCard) : à faire une fois les bugs du projet Agents IA (mes-agents) corrigés.

\- Décidé : pas de Web Push (notification app fermée), la version actuelle suffit.
- Centre de surveillance TTFL (https://fantasy.trashtalk.co/?tpl=followers) : noter et garder en mémoire les picks validés par des joueurs suivis. À cadrer plus tard (l'utilisateur dit « on verra ce qu'on en fera »).
- Matchup à ×1.00 en début de saison (table défense/poste vide) : TESTÉ le 15/10/2026 (ttfl : recherche/matchup_saison_precedente.py, 4 saisons, 33 variantes) → pas de gain démontré avec la saison précédente, le rythme ou le profil statistique ; l'historique contre l'adversaire DEGRADE le classement. Seule piste à surveiller : mélange saison précédente/courante K=20, poids 0.6 (+0.1 pt/soirée sur le top 10, non significatif). Rien à activer.
- Stats : grande partie « Adversaires » à définir avec l'utilisateur.


## Mise à jour 2026-10-23
- Onglet Vainqueurs : un changement de choix est envoyé chez Thomas par le moteur cloud sous 2 à 4 minutes ; l'app affiche « Envoi chez Thomas en cours » tant que `maj_le` du choix est plus récent que celui de KT.
- Onglet Admin > Cookies : suivi de l'âge des cookies et renouvellement depuis l'app (`lib/cookies.ts`, `lib/github-secrets.ts`, `app/(app)/admin/cookies-actions.ts`). Nécessite la variable Vercel `GITHUB_SECRETS_TOKEN` (jeton GitHub fin, accès Secrets en lecture/écriture sur `ttfl-auto`). `libsodium-wrappers` est listé dans `serverExternalPackages` (next.config.mjs).
- Tests : `NODE_ENV=test npx vitest run`, `npx tsc --noEmit`, `npx eslint .` (CI GitHub `tests.yml`, seulement quand le code change). Les tests libsodium/GitHub doivent rester en environnement node (`// @vitest-environment node`).
- Supabase partagé avec d'autres apps : ne jamais exposer une table à tout le rôle authenticated ; politiques propriétaire (uid `fd0b91ef-…`).
- Ne jamais afficher ni journaliser le joueur du compte 02 tant que sa soirée est secrète.


## Onglet « Mode op. » (23/10/2026)
- Page `/mode-operatoire` (rangée dans l'onglet « Plus », `app/(app)/plus/page.tsx`) : fiches « pour quoi faire / quand / étapes / à retenir » pour chaque procédure importante.
- TOUT le contenu est dans UN fichier : `lib/modes-operatoires.ts` (`MODES`, `SECTIONS`). Pour modifier ou ajouter une fiche : éditer ce fichier, mettre à jour `misAJour`, lancer les tests (`tests/modes-operatoires.test.tsx` vérifie fiches complètes, ancres uniques, aucun secret, aucun Telegram), publier. Ne jamais y mettre de cookie, clé, jeton, ni le joueur d'un pick secret.
- Quand une procédure change dans l'app (Admin, cookies, notifications, mode cloud...), mettre la fiche correspondante à jour dans la même modification.
- Telegram est abandonné définitivement par l'utilisateur : ne jamais le proposer.

## Rapidité (24/10/2026)
- `vercel.json` : fonctions en région `dub1` (Dublin), à côté de la base Supabase (eu-west-1). Avant : `iad1` (Washington) = un aller-retour transatlantique par requête. Ne pas remettre une autre région.
- `lib/supabase/middleware.ts` : `getClaims()` (vérification locale du jeton, clés ES256 du projet) à la place de `getUser()` (appel réseau à chaque page). Si les clés de signature du projet Supabase repassent en secret partagé, `getClaims()` retombe tout seul sur un appel réseau.
- Règle pour les pages : toute requête indépendante va dans un `Promise.all` (jamais d'`await` à la suite) ; ce qui n'est pas nécessaire au premier affichage va dans un `<Suspense>` (ex. badge de mode de `app/(app)/layout.tsx`).
- « Toi vs les repères » (`lib/benchmarks.ts`) compare à soirées égales : seules les soirées où le compte 01 ET le repère ont un score comptent. RETIRÉ de l'accueil le 27/11/2026 (demande de l'utilisateur : ces comparaisons passent par les analyses) ; `components/BenchmarksCard.tsx`, `lib/benchmarks.ts` et `tests/benchmarks.test.tsx` sont gardés, non supprimés.
- Accueil « Ce soir » (27/11/2026) : les 13 comptes en une seule carte (`components/CeSoirCard.tsx`, `lib/ce-soir-comptes.ts`). Joueur en VERT + « sur TTFL » = `ttfl_envois.statut = 'confirme'` ET même joueur que le pick voulu (`comptesPosesSurTtfl`) ; la capture d'écran du PC reste un secours. Pastille ×2 via `BadgeX2`. Un clic sur la ligne mène aux Conseillés du compte (`hrefConseilles` : `?pour=cNN` pour 01/02/13, `?pour=equipe&compte=NN` pour 03 à 12). Compte 02 : cadenas tant que la soirée est secrète, jamais compté dans « N/M posés sur TTFL ».

## Navigation (24/10/2026)
- 5 onglets (`components/BottomNav.tsx`) : Accueil, Conseillés, Mes picks, Vainqueurs, Plus. « Plus » (`app/(app)/plus/page.tsx`) range Stats, Stars, Adversaires, Absents, Semaine équipe, Admin, Mode op. Une nouvelle page rare va dans « Plus », pas dans la barre.
- Admin = aperçu (état du moteur + santé) + sous-pages `/admin/{actions,journal,envois,secret,cloud,masse,notifications,cookies}`. Une action serveur Admin invalide `revalidatePath("/admin", "layout")`.
- Les sous-pages ont un retour en haut à gauche : `PageHeader retour={{ href, libelle }}`.
- Le dernier compte choisi (Conseillés `?pour=`, Mes picks `?zone=`) est retenu dans le cookie `ttfl_zone` (proxy, `lib/planning.ts` + `lib/zone-memo.ts`).
- Accent (jaune balle depuis la refonte Dark) = action ou sélection uniquement (DESIGN.md) : jamais pour un chiffre, un graphique ou un statut.

## Refonte « Dark » (16/11/2026)
- Même thème et mêmes effets que l'app Tennis (refonte « esprit Dark ») : voir DESIGN.md. Toujours sombre, jetons `--c-*` dans `app/globals.css`, polices Inter + Jost (titres en capitales espacées).
- Composants dans `components/dark/` : FondVivant (fibres), IntroOuverture, MenuTiroir (☰), Entonnoir (transition depuis le point touché, branchée dans `app/(app)/template.tsx`), TerrainDessine, SceneAccueil. `lib/origine-entonnoir.ts` retient le point de départ.
- Accent réglable dans ☰ > Apparence (balle par défaut, or, ballon) : `localStorage.ttfl-accent`, lu avant l'affichage dans `app/layout.tsx`.
- Une nouvelle page s'ajoute au menu tiroir (`components/dark/MenuTiroir.tsx`) ET à « Plus ».
- Le squelette `app/(app)/loading.tsx` doit garder `aria-busy="true"` (l'Entonnoir attend sa disparition).


## x2 (06/11/2026)
- Admin → x2 (`app/(app)/admin/x2/page.tsx`, `lib/x2.ts`, `x2-actions.ts`, composants `ReglageX2`, `PoserX2`, `GrilleX2`) : interrupteur (off | à blanc | réel + comptes cochés), pose à la main sur un pick existant, retrait, vue des 6 mois par compte. Tables `ttfl_x2`, `ttfl_x2_reglage` (RLS propriétaire). La pose/retrait réels sont faits par le robot (ttfl-auto), pas par l'app.
- Pick secret : le x2 d'une soirée secrète du compte 02 est affiché « 🔒 secret » et les actions sont refusées (`refusSecret`).
- Badge « ×2 » partout où un pick est affiché : `components/BadgeX2.tsx` + `lib/x2-affichage.ts` (`lireLignesX2` dans le `Promise.all` de la page, `construireCarteX2` avec le secret, `x2Pour(carte, compte, date, joueur)`). Le badge suit le JOUEUR (nom normalisé) ; pleine = `pose`, pointillés = `voulu` ; rien pour `a_retirer` / `annule_site` / `echec` ni pour le 02 d'une soirée secrète. Tout nouvel écran qui montre un pick doit l'ajouter. Tests : `tests/x2-affichage.test.tsx`.
- Fiche « Mode op. » : `x2` (lib/modes-operatoires.ts). Tests : `tests/x2-lib.test.ts`.


## Questionable (18/11/2026)
- Pastille « Q » à côté d'un joueur Questionable, partout où un pick est affiché : `components/BadgeQuestionable.tsx` + `lib/questionables.ts` (`lireQuestionables` : dernier statut de `ttfl_blesses_historique` pour ce soir et les 3 soirées suivantes ; `QuestionablesProvider` dans `app/(app)/layout.tsx`, chaque pastille lit dans son `<Suspense>`). Tout nouvel écran qui montre un pick doit l'ajouter (comme le badge ×2). Jamais l'accent (réservé aux actions).
- Exemption à la pose : `noterGardesQuestionable` dans `app/actions.ts` (pickPlayer, pickPlayerComptes, pickRepartition, retirerPickComptes) écrit/efface `ttfl_garde_questionable` ; erreur ignorée. Tests : `tests/badge-questionable.test.tsx`, `tests/garde-questionable-actions.test.ts`.
- Fiche « Mode op. » : `questionable` (lib/modes-operatoires.ts). Règle et interrupteur côté moteur : voir `ttfl/CLAUDE.md`.

## Photos des joueurs (18/11/2026)
- Visages = photos LIBRES de Wikimedia Commons (via Wikidata), initiales quand il n'y en a pas. Aucune photo n'est telechargee ni stockee : `lib/visages-data.json` garde seulement l'URL de la miniature, l'auteur, la licence et la page Commons. Le navigateur charge la miniature chez Wikimedia ; en cas d'echec, `components/Visage.tsx` retombe sur les initiales.
- REGLE : partout ou un nom de joueur est affiche (pick, plan, conseille, absent...), ajouter `<Visage nom={...} />` (`lib/visages.ts` : `visageDe`, `initiales`). Ne jamais afficher un joueur secret du compte 02 (le composant ne change rien a cette regle).
- Page `/credits-photos` (rangee dans Plus et le menu tiroir) : auteurs et licences, obligatoire pour l'attribution.
- Mise a jour (nouvelle recrue, nouveau joueur) : exporter les joueurs en CSV UTF-8 (`player,team`) puis `node scripts/visages-wikimedia.mjs joueurs.csv` (`--tout` pour tout refaire, `VISAGES_DETAIL=1` pour voir pourquoi un joueur n'a pas de photo). ATTENTION : un CSV mal encode (accents abimes) fait rater les etoiles (Doncic, Jokic...). Seules les licences libres sont gardees (CC BY, CC BY-SA, CC0, domaine public).

## Récap de la nuit (18/11/2026)
- Accueil : carte « Top 30 de la nuit » (`components/RecapNuit.tsx`, `lib/recap-nuit.ts`, bloc `RecapNuitBlock` dans `app/(app)/page.tsx`, en `<Suspense>`). Elle lit la table `ttfl_resultats_nuit` (une ligne par joueur et par soirée NY, politique propriétaire) : l'app ne calcule aucun score.
- Cette table est remplie par le moteur : `ttfl/pont/resultats_nuit.py`, appelé par `pont.archiver_resultats` (tâche matin, 9 h 40). Rattrapage de toute la saison : `python -m pont.archiver_resultats --rattrapage` (une fois, sans doublon). Migration : `ttfl/pont/migration_resultats_nuit.sql` (appliquée le 18/11).
- Le pick du compte 01 de la soirée est mis en évidence (ou rappelé sous la liste s'il est hors du top 30). Les autres comptes ne sont pas montrés ici.
## x2 posable partout où on pose un joueur (23/11/2026)
- Logique serveur commune : `lib/x2-pose.ts` (`chargerLignesX2`, `verifierX2`, `ecrireX2`), utilisée par `poserX2` / `poserX2Comptes` (`app/(app)/admin/x2-actions.ts`) et par `pickPlayerComptes(…, avecX2)`, `verrouillerPickManuel(…, avecX2)`, `pickRepartition(…, x2Comptes)` (`app/actions.ts`). Le x2 est VÉRIFIÉ AVANT d'écrire le pick : refusé = aucun pick enregistré.
- Écrans : `components/CaseX2.tsx` (case « Poser aussi le x2 » dans PickZoneButton, NuitPicker, Plan 30 « Valider à la main »), case par groupe dans RepartitionEquipe, `components/BoutonX2Pick.tsx` (bouton « ×2 » en deux appuis sur un pick déjà posé : « Pické », « Changer »). Tout nouvel écran qui pose ou modifie un joueur doit proposer la même case. `x2Possible(date, aujourdhui)` (lib/x2.ts) masque la case hors novembre → avril ou pour une soirée passée.
- Tests : `tests/x2-pose.test.ts` (serveur), `tests/x2-ecrans.test.tsx` (écrans). Fiche « Mode op. » `x2` mise à jour.

## Adversaires : joueurs reprenables sous 7 jours (23-24/11/2026)
- Page `app/(app)/adversaires/page.tsx` : pour chaque adversaire suivi (table `ttfl_suivis`, `suivi = true`), liste des joueurs du TOP 30 de nos projections de chaque soirée (7 prochains jours, `NB_JOURS`) qu'il peut encore prendre, rangés par première date possible. En dépliant un adversaire on ne voit que les JOURS (repliés) ; chaque jour se déplie pour montrer ses joueurs (`<details>` imbriqués, test `tests/reprises-adversaire-affichage.test.tsx`). Un joueur qu'il a pické à 30 jours ou moins (avant ou après la date, règle du site) est exclu. Les « derniers picks » ne sont plus affichés (ils servent seulement au calcul).
- Fichiers : `lib/adversaires-reprises.ts` (logique pure : `topDeLaNuit`, `reprisesAdversaires`, `grouperParDate`), `lib/adversaires-reprises-data.ts` (`chargerTopNuits`, mêmes runs que Conseillés, blessés Out et absents saisis retirés), `components/ReprisesAdversaire.tsx`. Tests : `tests/adversaires-reprises.test.ts`, `tests/adversaires.test.tsx`, `tests/adversaires-scores.test.tsx`.
- Bug d'affichage corrigé : le site TTFL colle le score au nom (« Anthony Davis · 37 pts ») ; `nomJoueurSuivi` (`lib/adversaires.ts`) ne garde que le nom. À utiliser partout où l'on lit `ttfl_suivis_picks.joueur` (déjà fait dans `lib/stats-adversaires.ts`, `picksPopulaires`).
- Limite connue : on ne connaît que les picks DÉJÀ relevés (le site ne montre que le pick de la veille) ; le pick du soir même d'un adversaire est inconnu.

## Résumé x2 par compte (23/11/2026)
- Carte « x2 de <mois> » en haut de Mes picks (Planning + Historique, mode regular) : `components/X2DuMoisBlock.tsx` (serveur, dans un `<Suspense>`), `components/X2DuMois.tsx` (affichage), `lib/x2-resume.ts` (logique pure : `resumerX2`, `synthetiser`, `lireLignesResumeX2`). Lecture seule de `ttfl_x2` (tous les statuts, mois courant + suivant).
- États : valide (posé + soirée passée), pose_avenir, prevu (voulu, soirée à venir), non_pose (voulu mais soirée passée), retrait, echec, retire_main, secret (compte 02 soirée secrète : ni date ni joueur), aucun. Pas d'accent orange pour un statut (DESIGN.md). Tests : `tests/x2-resume.test.tsx`. Fiche « Mode op. » `x2` mise à jour.

## x2 du mois : le site fait foi, et un x2 posé ne bouge plus (28-29/11/2026)
- `lib/x2-resume.ts` croise `ttfl_x2` avec `ttfl_envois.bonus_x2` (x2 lus sur le site par le robot, `lireX2VusSurSite`) : si `ttfl_x2` dit aucun / prévu / échec / retiré à la main alors que le site montre un x2 ce mois-ci, le résumé affiche le x2 du site (« lu sur le site »). Secret du compte 02 respecté. Le bloc `X2DuMois` s'ouvre seul s'il y a un point à vérifier et montre la raison d'un échec.
- Règle de Daddy (29/11) : une fois le x2 d'un mois POSÉ sur un compte, plus aucun x2 ce mois-là sur ce compte (un x2 seulement « voulu » reste déplaçable). Serveur : `validerDemandeX2` refuse (`x2DejaPose`, `messageX2DejaPose`) ; pick + x2 et répartition écartent les comptes déjà servis sans bloquer le pick (`separerX2DejaPoses`, `messageEcartes`). Écran : `lib/x2-utilises.ts` (`lireX2Utilises`, ttfl_x2 « pose » + ttfl_envois.bonus_x2) fourni par `X2UtilisesProvider` dans Mes picks, Conseillés et les alertes de l'Accueil ; `BoutonX2Pick`, `CaseX2` (prop `comptes`) et `RepartitionEquipe` masquent le x2 pour les comptes déjà servis. Tout nouvel écran qui propose un x2 doit passer `comptes` à `CaseX2` et être sous le fournisseur. Tests : `tests/x2-utilises.test.tsx`.


## Accueil : « Top 30 possible » (08/12/2026)
- Carte au-dessus du « Top 30 de la nuit » : `components/TopSoir.tsx` (10 visibles + 20 repliés), logique pure `lib/top-soir.ts` (`lignesDeLaSoiree`, `classerSoiree`), bloc `TopSoirBlock` dans `app/(app)/page.tsx` (en `<Suspense>`). Lecture seule des projections du moteur.
- Mode SANS AUCUNE RESTRICTION (demande de Daddy) : tous les joueurs projetés de la soirée, classés par projection ; cycle de 30 jours, comptes et absents saisis ne retirent personne. Manquent seulement ceux que le moteur ne projette pas (Out, Doubtful, trop peu de matchs). Run du soir s'il existe, sinon run « à l'avance » (alors « blessures pas encore vérifiées »). Soirée du jour (New York) ou, sans run (soirée sans pick), la prochaine qui en a un. Pastille « Q » pour un Questionable. Tests : `tests/top-soir.test.tsx`.


## Vainqueurs : forme des équipes (13/12/2026)
- Chaque carte de match (onglet Vainqueurs) montre sous les deux équipes leurs 5 derniers matchs TERMINÉS avant ce match, en pastilles V (vert) / D (rouge), le plus récent à droite ; survol = adversaire et date. La lettre double la couleur (lisible sans distinguer vert/rouge), jamais l'accent.
- Aucune écriture ni calcul de pick : on relit `ttfl_vainqueurs_matchs.resultat` (matchs terminés des 30 derniers jours, requête en parallèle dans `app/(app)/vainqueurs/page.tsx`). Logique pure : `lib/forme-equipes.ts` (`indexerForme`, `formeAvant`, `bilanForme`) ; affichage : `components/FormeEquipe.tsx` ; prop `forme` de `VainqueursListe` (facultative). Tests : `tests/forme-equipes.test.tsx`.
- Rang dans la conférence (13/12/2026) : à côté du nom de chaque équipe, « 5e O » (E = Est, O = Ouest ; survol = « 5e de la conférence Ouest (17-9) »). Source : classement officiel ESPN (`playoffSeed`, départages NBA compris), lu côté serveur et mis en cache 10 min (`lib/classement-conference.ts`, `chargerClassementConference`). Échec ESPN = aucun rang, jamais d'erreur. Pas calculé depuis `ttfl_vainqueurs_matchs` : il manque les résultats des soirées du 31/10 et du 30/11 (14 matchs). Tests : `tests/classement-conference.test.tsx`.


## Refonte « tour de contrôle » (20/12/2026)
- Constat (2 mois d'usage) : 790 envois confirmés pour 2 échecs, les 13 comptes se remplissent seuls → l'app sert surtout à SURVEILLER et à traiter les exceptions. Propositions et décisions : doc projet `claude/refonte-app-propositions-2026-12-20.md`.
- Barre d'onglets (`components/BottomNav.tsx`) : Aujourd'hui (`/`), Agenda (`/agenda`, rattache `/picks` et `/equipe`), Conseillés, Vainqueurs, Plus. « Stats » s'appelle « Résultats » (même adresse `/stats`), menu en 3 familles (`components/stats/StatsNav.tsx` : Mes résultats, Adversaires et NBA, Système). « Admin » s'appelle « Système » (même adresse `/admin`) : rubriques quotidiennes d'abord, le reste replié dans « Avancé ».
- Accueil « Aujourd'hui » : `components/accueil/BandeauEtat.tsx` (N/M posés sur TTFL, clôture, dernier passage du moteur `ttfl_moteur_passages`), `ATraiterCard.tsx` (alertes existantes + `lib/a-traiter.ts` : cases vides ce soir/demain, envois refusés/en échec/en conflit, joueur Out sur un pick des 3 soirs suivants, x2 du mois pas posé — compte 01 toujours, comptes auto les 7 derniers jours), `Carte01.tsx` (pick du 01 face au n°1 des conseillés du 01, et la saison du 01 face aux formules du suivi : `lib/aide-01.ts`, mêmes soirées via `rapportSuivi`). L'ancienne carte « Prochains soirs » est remplacée par un lien vers l'Agenda (composant gardé).
- Agenda : `app/(app)/agenda/page.tsx`, logique pure `lib/agenda.ts` (`construireAgenda` : posé = `ttfl_envois.confirme` + même joueur ; prévu ; plan = case vide proposée par le Plan 30 ; vide ; secret ; sans_match), chargement `lib/agenda-data.ts` (formule par compte : 02 prudent, 13 ambitieux, sinon celle par défaut), écrans `components/agenda/{GrilleAgenda,VueCompte,RechercheJoueur}.tsx`. `?compte=08` = vue d'un compte jusqu'à la fin du mois (balayage gauche/droite = compte voisin) ; `?joueur=…` = où est ce joueur et quand il redevient libre (30 jours). « Changer » renvoie aux Conseillés du compte avec `&date=` (aucune écriture depuis l'Agenda).
- « Le plan propose maintenant X » : normal, les pré-picks J+1..J+3 intacts sont libérés pour le plan et réalignés UNE fois par jour (moteur `pre_picks.realignement_du_jour`, économie de minutes GitHub).
- « Out depuis le … » : `lib/outs.ts` (`outsDepuis` : dernier statut par soirée, rapport NBA prioritaire, série rompue après 3 jours sans signalement ; lecture de 21 jours en 5 pages parallèles de 1 000 lignes, limite de l'API Supabase).
- Petit « ? » contextuel : `components/ui/Aide.tsx` (lien vers une fiche du Mode op.) dans Agenda, Conseillés, Vainqueurs, Résultats, Système, Adversaires. Nouvelle fiche `agenda`.
- « Valider à la main » (verrou du compte 02/13, jamais utilisé) : masqué (`VERROU_MANUEL_VISIBLE = false` dans `components/PlanTrenteJours.tsx`), visible seulement pour déverrouiller un verrou existant. Table, actions et moteur inchangés.
- Vainqueurs (corrigé le 21/12/2026 à la demande de Daddy) : par défaut TOUS les matchs de la prochaine soirée non jouée (`prochaineSoireeNonJouee`, `lib/vainqueurs.ts`), pour pouvoir jouer des surprises ; bouton « Tout voir » = toutes les soirées relevées. Le nombre « à regarder » (`aRegarder` : serré, sans choix, ou différent / rien chez Thomas) n’est qu’une indication. Lectures de la page en parallèle.
- Tests : `tests/agenda.test.tsx` (agenda, outs, à traiter, aide 01, vainqueurs à regarder, écrans).

## Clôture des soirées (23/12/2026)
- Le site refuse tout changement après la clôture (« LOCK0 »). `lib/cloture.ts` (`refusCloture`) est appelé par `pickPlayer`, `pickPlayerComptes`, `pickRepartition` et `retirerPickComptes` : soirée close = rien n'est écrit. Les soirées passées restent corrigeables. Toute nouvelle action qui écrit un pick doit l'appeler.
- `components/AlerteCloture.tsx` (lit `app/cloture-actions.ts`) prévient dans les 30 dernières minutes ; à poser dans toute feuille qui enregistre un pick. Tests : `tests/cloture-soiree.test.ts`.

## Conseillés : joueurs futurs dans la liste (25/12/2026)
- Règle de Daddy : dans Conseillés, seuls les picks PASSÉS (30 jours ou moins) masquent un joueur. Un joueur prévu (Plan 30) ou déjà posé un soir suivant reste proposé, avec la mention « Déjà posé le … » / « Prévu le … ». `construireConseilles({ futursVisibles: true })` (Conseillés et n° 1 de l'Accueil) ; les alertes de l'Accueil, Mes picks et la répartition gardent le blocage dans les deux sens.
- S'il est pris plus tôt : `pickPlayerComptes(…, deplacerFuturs = true)` remplace le soir suivant dans la MÊME écriture (`lib/futurs.ts`, `remplacerFuturs` : meilleur joueur libre et sain, plafond de l'équipe), avec la marque `pre_pick` pour que le moteur le réaligne sur le Plan 30. Ne jamais VIDER la case suivante : le site ne sait pas retirer un pick, l'ancien joueur y resterait et bloquerait le nouveau. Refus si le x2 est sur le soir suivant, s'il n'y a pas de remplaçant, ou pour le compte secret.
- Tests : `tests/futurs.test.tsx`, `tests/futurs-actions.test.ts`.


## Fantasy NBA (27/12/2026)
- Page `/fantasy` (rangée dans Plus et le menu tiroir) : jeu hebdomadaire de Game Tracker (5 titulaires, un par poste, 150 M$, un joueur utilisé une seule fois dans la saison). Le CALCUL est dans le moteur (`ttfl/moteur/fantasy.py`, `ttfl/pont/fantasy.py`) ; l'app lit `ttfl_fantasy_conseils` (une ligne par semaine, JSON).
- Seule écriture : `enregistrerEquipe` (`app/(app)/fantasy/actions.ts`) dans `ttfl_fantasy_equipes`. Le moteur en déduit les joueurs déjà utilisés et y écrit le score. Autorisée après le premier match (corriger, compléter une semaine oubliée). Aucun envoi vers le jeu.
- Depuis le 29/12/2026 le moteur lit l'API Fantasy du jeu (`conseil.api_jeu`) : équipe posée, scores et joueurs retirés arrivent seuls, le bouton « C'est mon équipe » n'est affiché que si l'API n'a pas répondu.
- Logique pure : `lib/fantasy.ts` ; écran : `components/fantasy/EquipeFantasy.tsx`. Tests : `tests/fantasy.test.tsx`. Migration : `ttfl/pont/migration_fantasy.sql`.

## Mise à jour 2027-01-01 — Vainqueurs : confirmation avant un choix contre le favori
- Toucher l'équipe non favorite n'enregistre plus rien directement : la carte du match rappelle la probabilité du favori et le bilan de la saison contre le favori, puis demande « Choisir … quand même » (`components/VainqueursListe.tsx`, `contreFavori` et `bilanContreFavori` dans `lib/vainqueurs.ts`). Rien n'est interdit, les choix déjà posés ne bougent pas.

## Mise à jour 2027-01-02 — Fiches joueurs : paris du soir, sans le détail du calcul
- Demande de Daddy : le paragraphe qui résumait la forme et le bloc « Calcul du moteur » (`explanation`) ne s'affichent plus. Ne pas les remettre.
- À la place, « Paris du soir » (`components/ParisDuJoueur.tsx`, `lib/paris-joueurs.ts`) dans Conseillés, Plan 30 et plan de l'équipe : lignes d'ouverture DraftKings (points, rebonds, passes, total) lues dans `ttfl_suivi_paris.details`. Ce soir seulement : le moteur ne relève pas les soirées suivantes.
- SECRET du compte 02 : de cette table, ne lire que `COLONNES_PARIS` (`pick_date`, `details`), jamais `joueur*`, et ne pas afficher `corrigee` (projection corrigée par les paris). Tests : `tests/paris-joueurs.test.tsx`.
