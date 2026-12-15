# Qualification V2

## Mise à jour du 15 décembre 2026

Branche `codex/essafaria-v2-worldclass`, suite de `86c897b`. Les huit fichiers de `73ceadb` sont repris à l’identique. Le build n’a ni connexion à la Production ni droit de modifier le schéma Preview.

- **Compilation locale.** 244 tests du build dans 35 fichiers et 10 pages statiques. Les quatre polices et le logo figurent dans la trace de déploiement de la route PDF. Les 179 tests ciblés dans 29 fichiers recouvrent une partie des contrôles du build.
- **Public.** Sur la version compilée, les trois scènes ont été parcourues au clavier en français à 320 et 1440 px, en anglais à 820 px et en arabe à 390 px. Le lien vers la démonstration est resté disponible et aucun actif local demandé n’a échoué.
- **Portail avec suivi local.** Sur données fictives, 32 vérifications fonctionnelles ont abouti en français à 320 et 1440 px, anglais à 768 px et arabe à 390 et 1600 px. Elles couvrent les vues, la navigation clavier, la recherche, le cumul des filtres, la direction du texte, les animations et leur réduction, l’évaluation et les téléchargements. Le passage sur la route supprimée déclenche également une erreur de mesure de temps de Next.js en développement. La 404 a été reproduite séparément sur les deux serveurs. Seul le serveur de développement a remonté cette erreur JavaScript.
- **Version compilée sans suivi.** 12 vérifications sur 12 en français et en arabe, spécimen disponible, URL de l’ancienne rubrique introuvable et accès nominatif refusé. Aucune erreur JavaScript détectée pendant ces essais.
- **PDF.** Une réussite locale à 8/8 permet le téléchargement. Le document conserve le score et le titulaire enregistrés malgré des paramètres contradictoires. Refus pour une tentative inachevée, une référence invalide, un collègue, une autre agence, un utilisateur interne et un accès sans session. Les documents internes et les spécimens comportent chacun une page.
- **Limites.** Ces essais sur données fictives ne couvrent pas une session hébergée avec MFA. La Preview n’avait pas les tables Academy lors de la vérification en lecture. La réussite et l’émission nominative hébergées restent à qualifier sur un environnement doté du suivi.

## Référence historique du 14 décembre 2026

Les essais ci-dessous décrivent la version antérieure. La rubrique de chiffrage et sa sortie imprimée ont été retirées le 15 décembre.

**Périmètre** · Base Git `94d2d9b`, branche `codex/essafaria-v2-worldclass`. Les contrôles d’interface utilisent Chrome local et une base PostgreSQL éphémère avec des agences et dossiers fictifs. Les captures et PDF restent hors du dépôt public. Les résultats par sous-ensemble se recoupent et ne doivent pas être additionnés.

## Contrôles d’ingénierie

| Contrôle | Résultat observé |
| --- | --- |
| Dépendances | Installation propre depuis le verrou. Next.js 16.4.6, Vitest et couverture 5.0.3. L’audit npm initial comptait 13 avis, dont 1 critique et 1 élevé. Aucun avis signalé lors du contrôle du verrou final. |
| Compilation | `npm run build` réussi, 239 tests du contrat de build dans 34 fichiers et génération des 10 pages statiques. L’absence de connexion distante est volontaire pendant le build local. |
| Types, conventions et dépôt | `npm run typecheck`, `npm run lint`, `git diff --check` réussis. Contrôle AST de 594 fichiers source réussi. |
| SEO et outils de performance | `npm run verify:seo:contracts` et `npm run verify:perf:tooling` réussis, respectivement 50 et 88 tests. Ces contrôles portent sur les contrats du logiciel. |
| Périmètre V2 | 113 réussites sur 113 dans 13 fichiers ciblés, dont cas Academy, recherche publique, opérations, calendrier, langues, navigation, politique de Preview et formulaires partenaires. |
| Finance et autorisations | 82 réussites dans 12 fichiers avec clôture de la base. Portefeuille, relevé, rapprochement, intégrité, rejeu autorisé, justificatifs, droits, cookies et isolation des locataires. Les autres tests financiers ou transversaux en erreur restent bloquants. |
| Ensemble du dépôt | 2616 tests réussis, 73 échecs et 12 ignorés sur 2701. Sur 317 fichiers, 281 réussissent, 35 sont en échec et 1 est ignoré. |

Le dernier passage a terminé les contrôles de dépôt de pièces et de responsabilité de l’envoi sans échec. Les noms des tests en échec figurent aussi dans les passages de référence. L’identité des intitulés ne prouve pas une cause identique. Les échecs concernent notamment des attentes de rendu, les politiques de session et MFA, les doubles inscriptions, les contrats de migrations et les procédures de reprise. La base jetable ne reproduit pas tous les rôles de l’hébergeur. Les outils de chiffrement de secours sont absents de cette exécution. Aucune protection ne doit être relâchée pour faire passer ces contrôles.

La première exécution V2 a révélé des échecs historiques. Sur la référence active, une sélection de 53 fichiers en erreur, plus la clôture de la base, a reproduit des problèmes dans les 53 fichiers. Le test de politique d’origine des routes partenaires a aussi échoué sur la référence. Son contrôle couvre désormais la fonction commune et vérifie les refus avant lecture du corps.

Certaines suites ne démarraient pas avant la résolution de `server-only` et l’isolation de la configuration PostCSS dans Vitest. Avec le même réglage de test sur quatre fichiers métier et la clôture, la référence et le candidat intermédiaire ont donné chacun 92 réussites et 15 échecs. Les deux échecs de présentation des documents ont conduit à relier le champ au nom visible et à préciser qui doit téléverser le remplacement.

## Essais navigateur

| Parcours | Constat | Portée |
| --- | --- | --- |
| Public | 30 chargements sans erreur relevée dans le scénario. Accueil, guides, FAQ, contact, connexion, inscription. Recherche accentuée, arabe, aucun résultat puis réinitialisation. | FR 320 et 1440 px, EN 768 px, AR 390 et 1440 px. Aucun compte réel créé. |
| Agence | 20 chargements sur accueil, dossiers, documents, portefeuille. | FR 320 et 1440 px, EN 768 px, AR 390 et 1600 px. |
| Opérations | Dix vues Staff ou Super Admin, plus une vue d’une autre agence. Synthèse réservée, filtres combinés, justificatif obligatoire, charge. Priorité réellement modifiée puis relue après rechargement sur le dossier fictif. | FR, EN, AR. Les autres mutations et les exports à grande échelle demandent une qualification dédiée. |
| Isolation | Le dossier de l’agence A est visible pour A. La même URL dans la session B rend une page introuvable, sans nom ni référence de A. | Vérification du contenu en plus du statut HTTP. Avec le rendu en flux, la réponse HTTP peut être 200. Un exemple ne certifie pas toutes les API. |
| Academy | Trois cas terminés en FR, EN et AR, d’abord sans suivi puis avec le LMS local. Erreur volontaire, reprise ciblée et passage de 2/3 à 3/3. | Données d’exercice locales. La correction d’activation des contrôles évite un premier clic perdu. Aucun enregistrement des scores d’atelier. |

Aucun débordement horizontal de page détecté sur ces contrôles finaux. Les tailles sont des fenêtres de navigateur. Les captures concernent différentes étapes de travail. La présence en ligne a reçu des refus 403 lors d’essais sur adresse locale. Conserver les protections et qualifier le comportement sur la bonne origine. Les essais n’incluent pas de paiement, d’envoi de communication ni de document réel.

## Performance

Comparaison locale de deux builds sur la même machine, en français, fenêtre de 1440 px, même base synthétique. Une chauffe et trois chargements par vue et version. LCP médian en millisecondes et volume encodé des ressources JavaScript en octets. Les mesures précèdent les dernières retouches du document imprimable et des libellés.

| Vue | LCP V1 | LCP V2 | JS V1 | JS V2 |
| --- | ---: | ---: | ---: | ---: |
| Accueil public | 228 | 320 | 225 127 | 225 207 |
| Accueil agence | 200 | 444 | 245 059 | 246 816 |
| File de dossiers | 220 | 204 | 235 738 | 239 096 |

Le CLS maximal observé est inférieur à 0,005. La médiane augmente sur deux des trois vues. Les opérations concurrentes sur la machine, le faible nombre d’essais et la variabilité du rendu limitent la comparaison. Le build de référence avait produit les fichiers exécutables avant son arrêt de sécurité en fin de compilation. Ils ont uniquement servi sur la machine locale. Ne pas en déduire un gain global, une baisse du temps serveur ou un résultat terrain.

Objectifs terrain au 75e percentile lorsque le volume le permet, par famille d’appareil et de réseau. LCP ≤ 2,5 s, INP ≤ 200 ms et CLS ≤ 0,1. Il manque une mesure terrain de l’INP et des percentiles. Mesurer les navigations avec une base comparable, les ressources les plus lourdes, la part du chargement d’authentification et la durée des lectures du tableau de bord.

| Budgets proposés pour l’essai suivant | Objectif p75, à vérifier |
| --- | --- |
| Connexion après validation du dernier facteur, ouverture de dossier, formation | 2,5 s jusqu’à la vue utilisable |
| Navigation interne | 1,5 s jusqu’au contenu utile |
| Recherche ou filtrage d’un tableau | 750 ms après validation jusqu’aux résultats |
| Soumission hors transfert des pièces | 3 s jusqu’au reçu ou à l’erreur explicite |
| Téléversement d’une pièce synthétique de 1 Mo sur lien de 5 Mbit/s en envoi | 4 s jusqu’au reçu serveur |
| PDF synthétique de 1 Mo | 2,5 s jusqu’à la première page lisible après sélection |
| Changement de statut et crédit synthétique | 2 s jusqu’à la confirmation et la lecture de la valeur validée |

Ces budgets constituent des objectifs de test. Les mesures manquantes ne sont pas imputées.

## Sécurité, confidentialité et exploitation

- **Dépôt public.** Recherche de signatures de clés à haute confiance sur les 950 révisions disponibles avant intégration. Contrôles supplémentaires de l’index et des artefacts de reprise. Aucune détection sur le périmètre examiné. Les signatures ne permettent pas de garantir l’absence de tout secret ou export.
- **Accès.** Vérification des métadonnées de schéma et de RLS en lecture seule. Essai de refus interagences, droits différenciés sur le tableau de bord, formulaires avec origine absente ou étrangère et contrôles ciblés de rôle. Le statut RLS ne qualifie pas à lui seul les politiques. Rejouer MFA, révocations et expiration sur la cible prévue.
- **Saisie et affichage.** Recherche locale, texte client construit à partir d’une liste de champs, libellés échappés, compilation réelle des styles et contrôle des constructions à risque par AST. Aucun envoi de cas pédagogique. Vérifier indépendamment les chemins d’import, de stockage, de lecture, de conservation et d’export existants.
- **Intégrité.** Aucun changement des règles de portefeuille, de catalogue, de clôture, de remboursement ou de décision. Les contrôles de rejeu et de cloisonnement ciblés ont été exécutés localement. La couverture globale reste conditionnée par les régressions historiques et les contrôles de reprise.
- **Limites.** La qualification de l’authentification hébergée, de la restauration, du rate limiting, des politiques d’accès de toutes les routes et de la protection contre les injections et les appels sortants n’est pas exhaustive. Aucune conclusion de conformité ou de sécurité générale.

Voir la [grille qualité](SCORECARD.md) et les [conditions de diffusion](RELEASE_CHECKLIST.md).
