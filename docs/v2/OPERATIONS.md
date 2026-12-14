# File de traitement et pilotage

Périmètre du 13 décembre 2026. Les pages `/admin`, `/admin/applications` et la section de charge de `/admin/reports` réutilisent les résultats des lectures existantes. Aucun calcul supplémentaire en base, changement de droits, écriture automatique, service externe ou nouvelle dépendance.

## Audit et parcours

| Constat V1 | Usage V2 |
| --- | --- |
| Le tableau connaissait l’agent et la prochaine action mais affichait « Ouvrir le dossier » sur chaque ligne. | Depuis la file prioritaire, lire destination, voyageur, agence, statut, temps écoulé, priorité et agent. Le nom ouvre le dossier. L’action documentaire ouvre directement l’onglet des pièces, en un clic au lieu de deux. |
| Une nouvelle recherche perdait les paramètres d’affectation, de documents et d’ancienneté. Changer de vue effaçait les autres critères. | Combiner par exemple « Non attribués » et « Même statut depuis 7 j ou plus ». Un second clic retire un seul critère. Une même dimension se remplace. Affiner par agent, pièces, période ou voyageur dans « Recherche et filtres ». Les URLs historiques avec `view` restent utilisables. |
| Les deux opérations groupées partageaient des contrôles ambigus. La désaffectation était proposée par défaut. Le motif obligatoire pour la priorité était absent. Un dossier clos faisait échouer le lot complet. | Cocher les dossiers ouverts de la page. Vérifier l’effectif dans la barre de sélection, choisir explicitement l’action puis confirmer. L’attribution exige un agent. Le retrait d’affectation est un choix distinct. La priorité demande un motif de 10 à 1 000 caractères et écarte Express comme le serveur. |
| La charge actuelle était enfouie dans les rapports. Les indicateurs réseau déjà chargés étaient absents du tableau. | « Charge par agent » mène à `/admin/reports#workload`. Le Super Admin voit aussi les créations récentes, le réseau, les inscriptions et la charge documentaire sur `/admin`. Les informations restent soumises aux permissions existantes. |

Les raccourcis changent les filtres par URL, repartent de la première page et conservent la taille de page. L’export reprend les critères actifs sur l’ensemble des résultats selon les limites du serveur. La sélection groupée est locale à la page, requiert l’hydratation de l’interface et se réinitialise en changeant de page ou de filtre. Les contrôles et écritures restent dans les actions existantes. La navigation Groupes garde son indicateur de disponibilité et les droits de consultation associés.

## Origine et portée des indications

- **File prioritaire**. `adminDashboard().workQueue` retourne au plus huit dossiers dans les statuts SUBMITTED, DOCUMENTS_CHECKING, DOCUMENTS_REQUESTED, IN_PROCESS ou EMBASSY_SENT. Le tri SQL privilégie le poids de priorité puis la date de création la plus ancienne. La liste détaillée conserve son tri de création décroissant.
- **Attente**. Le repère à sept jours signale un temps passé dans le statut actuel, calculé depuis la dernière transition vers ce statut ou, à défaut, la création. La durée finale reste figée. Une chronologie absente ou incohérente affiche « Dates à vérifier ». Aucun SLA contractuel ni prédiction de retard.
- **Analyse à réception**. Uniquement au dépôt ou au contrôle des pièces, le compteur nul de voyageurs ou de documents déclenche une indication factuelle. Le premier contrôle affiché concerne le voyageur. Une pièce présente ne prouve ni sa conformité ni la complétude du dossier. Une demande documentaire ouverte explique l’attente de l’agence. Les liens suivent la projection `staffNextAction` et les onglets existants. Une décision finale ouvre le dossier en consultation.
- **Compteurs**. Les indicateurs Urgent et Sans agent excluent les cinq codes de clôture historiques. Leurs listes acceptent tous les statuts, ce que signale le tableau. Les demandes de pièces comptent les dossiers ayant une requête ouverte, y compris une éventuelle requête historique sur un dossier clos. Les files se recoupent.
- **Rapport de charge**. Somme des dossiers attribués aux agents actifs affichés, hors statuts terminaux et hors dossiers portant une décision ou une clôture. Le ratio compte les agents ayant au moins un dossier sur les agents actifs du résultat. Les dimensions du rapport s’appliquent, la période événementielle est sans incidence. Les agents sans affectation restent visibles. Aucun classement de performance.
- **Super Admin**. Les créations couvrent les 30 derniers jours glissants. Le ratio d’agences rapporte les agences actives à l’ensemble des agences. Les inscriptions à l’étude réunissent UNDER_REVIEW et MORE_INFORMATION_REQUIRED. Le compteur documentaire couvre les dernières versions par dossier et type, en statut UPLOADED ou UNDER_REVIEW, sur dossiers non terminaux. « Dossiers à vérifier » compte pour sa part les dossiers en DOCUMENTS_CHECKING.

## Réalisation et preuves

Les aides de présentation sont dans `src/app/admin/operations.ts`, `operations-copy.ts` et `queue-cells.tsx`. La feuille locale `operations.module.css` reprend le blanc, le bleu marine, les séparateurs et l’or de sélection. Le tableau principal devient une grille de lecture par dossier quand l’espace disponible se réduit. Les contrôles utilisent des libellés FR, EN et AR, l’alignement logique et l’isolation des références. Le lien clavier après une case cochée mène à la commande groupée. Les tableaux secondaires et la présentation générale des rapports restent ceux de V1.

Vérifications locales sur données synthétiques, sans démarrer de base de données.

- Vitest 5.0.3, 20 tests réussis dans `tests/staff-operations.test.ts` et `tests/completed-dossier-duration.test.ts`, dont 12 tests nouveaux sur les URL, les destinations, la sélection, les signaux de réception et la charge.
- Deux contrôles ciblés réussis dans `tests/list-navigation-consistency.test.ts` et `tests/i18n.test.ts` avec le filtre `staff applications|admin dashboard`.
- ESLint ciblé sans diagnostic. Vérification TypeScript des huit fichiers TS et TSX du lot, y compris le test, sans diagnostic avec les déclarations CSS de Next. Contrôle des espaces de la différence Git réussi.
- Les problèmes relevés lors du premier passage élargi sur le calendrier, les locales, la navigation et la traduction de « Message posted. » ont été repris pendant l’intégration. Voir le [bilan transversal](QA_EVIDENCE.md) pour les derniers contrôles et les échecs encore ouverts.

## Qualification d’intégration

Ce lot seul ne certifie ni rendu navigateur, ni comportement hébergé, ni soumission d’actions. Les vérifications de rendu relèvent de la qualification intégrée. Sur données synthétiques, vérifier les points suivants sur ordinateur et mobile, en français, anglais et arabe RTL.

1. Sur `/admin`, contrôler la visibilité de `[data-testid=operations-overview]` pour le Super Admin uniquement et le lien documentaire de `[data-testid=priority-queue]`.
2. Sur `/admin/applications`, activer `[data-filter=mine]` puis `[data-filter=aging]`. Affiner via `#f-assigned`, `#f-documents` et `#f-aging`. Comparer l’URL, la pagination et les paramètres des liens CSV et Excel.
3. Au clavier, sélectionner une ligne ouverte et rejoindre `#bulk-operation`. Tester le choix de priorité et le champ `input[name=reason]` sans écriture. Vérifier l’absence de case sur les dossiers clos et l’état vide.
4. Depuis la file, atteindre `#workload` et rapprocher `[data-testid=team-workload]` des lignes du tableau. Sur une équipe vide, contrôler le message sans taux calculé.
