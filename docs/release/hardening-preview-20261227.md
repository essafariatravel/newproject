# VISA OS · Qualification de la branche de fiabilisation

La branche `codex/isolated-clean-preview-hardening-20261227` sert à la recette. Une livraison depuis cette branche est refusée si la cible Vercel est la Production ou si la Preview n’est pas reliée au schéma `visa_os_preview`. Le préfixe protégé désactive les migrations, l’initialisation et le peuplement automatiques.

## Avant une publication en Preview

1. Partir d’une copie propre du dépôt et de ses dépendances verrouillées. Vérifier la branche, le commit et le projet Vercel. Comparer le site public, les pages de connexion et d’inscription, les fichiers de style, les polices et le document Panorama signé à la version approuvée.
2. Installer localement PostgreSQL avec le serveur et les outils clients de la même version, Playwright et Chromium. Donner à `DR_LOCAL_PG_BIN` le chemin absolu du répertoire des exécutables. Si nécessaire, indiquer `PLAYWRIGHT_MODULE` et `PLAYWRIGHT_CHROMIUM_EXECUTABLE`. Les tests complémentaires de sauvegarde utilisent aussi `DR_LOCAL_AGE_BIN` et `DR_LOCAL_AGE_KEYGEN_BIN`. Sous Windows, le contrôle des scripts shell utilise `HOSTED_VERIFY_BASH`.
3. Utiliser un poste de test sans variables de base applicative, de déploiement ou de production, sans fichiers d’environnement locaux et sans serveur de développement déjà lancé dans ce répertoire. Garder les ports de recette libres. La suite générale emploie une base jetable sur le port 5434 et en efface les données. Réserver cette base aux tests. Avec `DR_LOCAL_PG_BIN`, les exercices Panorama et accès utilisent successivement le port 5442, chacun avec une base neuve. La restauration utilise le port 5441. Les trois serveurs locaux écoutent respectivement sur 3528, 3197 et 3317.
4. Exécuter `npm run qualify:hardening`. La commande s’arrête au premier échec. On peut aussi rejouer chaque étape du tableau isolément, dans l’ordre. Conserver les résultats associés au commit. N’inclure aucun secret, cookie ou document dans le compte rendu.
5. Comparer avec le même jeu fictif les écrans Accueil, Dossiers, Voyageurs, Portefeuille, Messages, Documents, Nouvelle demande et Profil, sur ordinateur et mobile. Vérifier le français par défaut, les variantes anglaise et arabe, le sens de lecture et l’absence du guide retiré.
6. Publier uniquement la branche Preview après succès. Contrôler la cible, le commit et la ligne du journal confirmant la désactivation des migrations. Vérifier la protection de la Preview et le domaine autorisé pour Turnstile. Le schéma Preview est partagé. Les scénarios qui écrivent dans la base sont réservés à la recette locale.

| Commande | Critère de succès |
| --- | --- |
| `npm run dr:repo-safety` | Le contrôle de l’index Git ne relève aucun fichier d’environnement privé, export de base ou justificatif confidentiel de restauration. Rejouer ce contrôle une fois tous les changements ajoutés à Git. |
| `npm run test:panorama:browser` | Les requêtes simultanées, les réponses perdues et le double clic conservent une seule écriture par opération. Le groupe a deux références distinctes. Les agences restent séparées. La double validation administrative avec MFA génère un seul crédit. |
| `npm run lint` et `npm run typecheck` | Le contrôle génère les types Next.js sur une copie neuve. Les règles du dépôt, le code TypeScript et tous les scripts Panorama passent. Le contrôle progressif du JavaScript s’appuie sur `tsconfig.panorama.json`. |
| `npm test` | Vérifier les totaux, les tests ignorés, les refus d’accès, la cohérence du portefeuille et la conservation des fichiers après perte de confirmation. |
| `npm run build` | La commande `npm run verify:hardening` est intégrée au build. Elle vérifie le typage de Panorama et les tests déterministes sans accès aux données hébergées. Le build Next.js doit aboutir. |
| `npm run test:access:browser` | Après compilation, vérifier le blocage puis la reprise d’une vérification échouée ou expirée dans les trois langues, la coupure lors de la connexion et les parcours d’inscription, d’activation et de récupération. Une requête sans session sur la bonne origine reçoit 401, une origine différente reçoit 403. Le widget et le service de validation sont simulés localement. Refaire le contrôle réel de Turnstile sur l’adresse de Preview. |
| `npm run dr:local-drill` | Après le build, vérifier le résultat `LOCAL_SYNTHETIC_DRILL`, la comparaison de l’inventaire, les soldes, les fichiers, les accès interagences, la lecture par le serveur restauré et le refus des archives altérées. |

## Critères de décision

- Simuler en local un verrou sur les notifications et les paramètres. L’agence et le journal financier doivent rester accessibles, les trois rubriques secondaires signalées comme indisponibles et les valeurs rétablies dès la lecture suivante. Un verrou sur le journal lui-même doit interrompre sa lecture sans inventer de solde.
- Si le bouton de connexion reste désactivé, relever uniquement le code de configuration Turnstile dans la console du navigateur. Pour `110200`, vérifier le nom d’hôte de la branche dans le widget de Preview. Conserver les domaines existants. Toute extension des autorisations de ce widget est distincte de la publication de la branche. Ne jamais joindre de jeton aux rapports.
- Une référence manquante, un débit dupliqué, une pièce perdue, un solde incohérent, une atteinte à la séparation des agences ou une différence visuelle non approuvée bloque la livraison.
- Sur la Preview, contrôler les pages publiques et d’accès, les redirections privées, la santé, la langue, les balises de non-indexation et la version distribuée. Vérifier séparément la connexion avec des comptes de recette autorisés si disponibles. Un refus anonyme ne vérifie pas un parcours authentifié.
- Les mesures de durée couvrent le traitement des opérations instrumentées. Vérifier les événements `agency.slow`, `agency.failed`, `agency.rejected`, `notification.failed`, `wallet.integrity` et `vault.capacity`. Examiner les pointes par rapport à la référence. Vérifier les plafonds configurés dans chaque environnement. Les alertes du coffre passent à 70 % et 85 %.
- Les notifications internes et les envois externes ont des garanties distinctes. L’envoi après la réponse ne garantit pas la réception par e-mail ou notification push. Vérifier les fournisseurs et l’acheminement des alertes indépendamment. Avant l’activation de comptes techniques, vérifier les exclusions par identifiant dans `NON_INTERACTIVE_STAFF_IDS` et tester la liste de destinataires.
- L’exercice local emploie le schéma applicatif dans une base synthétique distincte. Il ne valide ni l’état d’une sauvegarde hébergée à jour, ni les objets privés d’un stockage externe. Avant toute bascule, contrôler une sauvegarde actuelle avec les outils de reprise du dépôt, les pièces privées, la preuve de restauration isolée et le commit retenu.

## Inventaire de restauration et droits PostgreSQL

- Les sauvegardes produites par cette version contiennent un inventaire chiffré au format 2. Les identifiants complets distinguent les contraintes aux noms longs. La comparaison prend en compte les droits effectifs du propriétaire, les règles RLS et les contraintes. Elle accepte les formes SQL équivalentes générées par la réimportation.
- Sur la cible de restauration vierge uniquement, les fonctions de `pgcrypto` dont la source attestait le chemin fixe `pg_catalog, visa_os` récupèrent ce réglage si le serveur l’a omis. Les entrées sont identifiées dans le catalogue local de l’extension. Une configuration divergente ou un écart d’inventaire annule cette étape et invalide la cible entière. Aucun ordre SQL ne provient de l’inventaire.
- Pour un inventaire historique au format 1, la vérification conserve son format d’origine. Une collision entre identifiants tronqués empêche d’attester cette sauvegarde. Conserver l’archive d’origine et obtenir un nouvel export vérifiable. Aucune ancienne archive ne doit être remplacée ni réécrite pour faire passer la vérification.
- Utiliser une cible vierge pour chaque essai. Conserver les justificatifs de vérification hors du dépôt. L’approbation de Production reste distincte du résultat de l’exercice synthétique.

## Retour à la version approuvée

La référence initiale de comparaison est `0c7abcd36b8d503b1eccbe4d99b36f080aab504f`. La vérifier à nouveau juste avant toute opération. L’identifiant d’un déploiement de retour doit être celui qui sert réellement le domaine au moment de la bascule.

1. Tant que le travail reste en Preview, arrêter la livraison en cas d’échec. Préserver la version en service et corriger sur la branche isolée.
2. Obtenir une décision explicite pour une livraison de Production distincte. Enregistrer le déploiement précédent, ses domaines, le commit, les variables nécessaires et l’état des contrôles. Refaire les vérifications sur le candidat final.
3. En cas d’incident après une future bascule autorisée, utiliser le retour au déploiement précédent validé dans le projet Vercel. Contrôler le domaine, le commit, la santé, les connexions et les parcours dossiers, messages, portefeuille et administration.
4. Préserver les écritures déjà validées. Examiner les reçus, les liens de fichiers, les références et le journal financier avant de proposer une nouvelle tentative. Le retour applicatif ne rétablit pas les données. Toute réparation de la base demande une décision et un protocole distincts.
