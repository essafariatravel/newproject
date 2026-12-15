# ESSAFARIA Academy V2 · Formation et attestation

## Obtenir le PDF

Le parcours d’évaluation porte sur huit modules. **Academy → Évaluation** affiche les prérequis et donne accès au modèle fictif. Lorsque le suivi des apprentissages est disponible, la page propose la reprise d’une tentative éligible, la navigation entre les situations, la vérification des réponses puis la soumission. Le serveur reste responsable du temps, des tentatives et de la réussite.

À partir de sept bonnes réponses sur huit, ouvrir **Voir mon attestation**, puis **Télécharger le PDF**. L’historique et le profil donnent accès aux réussites enregistrées. Le document A4 paysage comporte le titulaire, son agence, le résultat, la date à Alger, la version et la référence de l’évaluation. Il atteste d’une évaluation interne à livre ouvert. Il ne confère aucun diplôme ou agrément.

Le modèle disponible sur `/portal/academy/achievement/sample` porte une mention explicite de spécimen. L’accès demande une session agence. Le nom et les résultats fictifs sont indépendants du compte. Pour un PDF réel, la route vérifie de nouveau la session, le titulaire, l’agence et la réussite en base. Les données affichées ne sont jamais lues dans la chaîne de requête. Réponse privée, sans mise en cache.

Dans une Preview sans tables Academy, les ateliers, l’entraînement et le spécimen restent disponibles. L’émission nominative exige le suivi persistant. Aucun schéma distant ne doit être créé ou modifié par le build V2.

## Ateliers métier

## Périmètre et audit

L’Academy V1 réunit huit modules du portail, neuf formations métier en trois parcours, une bibliothèque, une aide par recherche, des révisions et un bilan. Les modules complémentaires comportent déjà une méthode, un cas et une question corrigée. L’onglet Pratique propose un contrôle de pièces et un simulateur adossé au catalogue. Les recommandations existantes prennent en compte les formations attribuées, les révisions, le parcours et certains signaux agrégés de l’agence.

La lacune retenue est le passage d’un dossier à plusieurs décisions liées. Repérer deux anomalies en même temps, réagir à une nouvelle contrainte et laisser une consigne à un collègue demandent plus qu’une réponse isolée. Les ateliers prolongent les cours et complètent les sujets moins détaillés dans les exemples V1, en particulier la lecture d’un dossier GDS, la planification d’un circuit et la relecture d’un texte commercial généré par IA.

## Utilisation

Dans le portail agence, ouvrir **Academy → Pratique → Ateliers métier**, le lien de la rubrique **Formations métier** à l’accueil, ou `/portal/academy?view=workshops`. Le lien utilise l’espace Academy existant, avec les cinq rubriques principales et la même barre latérale.

| Dossier fictif | Premier contrôle à choix multiple | Décisions suivantes |
| --- | --- | --- |
| Alger–Lisbonne via Madrid | Repérer le second vol en attente et le billet non émis | Traiter la limite de 15 h puis transmettre les actions et les échéances à un collègue |
| Oran–Tlemcen | Relever la nuit manquante et le petit-déjeuner exclu | Calculer le premier créneau avec marge puis traiter un conflit avec le déjeuner |
| Campagne pour Djanet | Constituer un brief à partir du seul contenu produit public | Corriger une promesse inventée dans un brouillon puis comparer demandes et visites |

Après validation explicite, la correction distingue les choix justes, les omissions et les sélections à écarter. Elle précise les conséquences pour le voyageur ou l’agence. Quand une méthode V1 directement pertinente est disponible, elle se déplie à cet endroit après une erreur. Le calcul de conversion apporte sa propre correction chiffrée. Il ne renvoie pas vers un cours de vente sans rapport direct avec le calcul.

Le bilan reprend la dernière réponse validée pour chaque compétence du dossier. **Reprendre mes erreurs** présente seulement les décisions manquées en conservant les résultats justes. Une fois les trois décisions réussies, on peut refaire le dossier complet. Revenir à la liste rappelle les compétences à retravailler pour chaque cas. Changer de rubrique dans cet espace conserve les réponses validées en mémoire. Les choix en cours restent provisoires. Quitter ou recharger la page réinitialise les ateliers.

## Intégration et limites

- Les cas sont chargés à la demande dans la rubrique Pratique. La présentation reprend les lignes, les boutons, les couleurs et la typographie de l’Academy. Les décisions suivent l’ordre du dossier, une à la fois, sans nouvelle grille de cartes ni fenêtre modale.
- Les textes sont en français, anglais et arabe. La direction suit celle de l’espace. Les compteurs sont isolés de droite à gauche par un élément `bdi` avec direction numérique gauche à droite. Les choix sont des cases ou boutons radio natifs avec libellés. Le focus est déplacé vers la nouvelle décision, sa correction ou le bilan.
- Les recommandations dépendent uniquement des erreurs de cet atelier. Les méthodes proviennent des cours disponibles pour cette session. Le contenu V1 intégré sert à l’aperçu quand le LMS est désactivé. Si les cours ne sont pas disponibles, l’atelier reste autonome et ne substitue pas de cours à une publication manquante.
- Aucune saisie libre, pièce réelle, connexion à un GDS, commande de réservation, requête à une IA, campagne envoyée ni règle d’immigration. Durées et offres sont des hypothèses d’exercice. Les textes de campagne sont rédigés pour ce cas fictif.
- Aucun enregistrement d’atelier dans le LMS, le stockage du navigateur ou les évaluations. La préférence de navigation existante peut mémoriser uniquement la rubrique comme auparavant. Le score d’exercice ne confère ni attestation ni qualification. Il ne modifie pas les modules terminés, le suivi d’équipe ou les droits.
- Les trois ateliers sont des scénarios écrits, à décisions guidées et à remédiation ciblée. Les étapes suivantes utilisent la situation corrigée commune. Il n’y a ni dialogue génératif ni examen sécurisé. Les cas ne sont pas éditables dans le Studio. Une relecture métier et linguistique reste recommandée avant diffusion.

## Vérification locale

Le 13 décembre 2026, sous Vitest 5.0.3 avec la configuration du dépôt, les **12 suites Academy hors base de données** ont réussi ensemble dans les deux ordres, normal et inversé, soit **54 tests sur 54** dans chaque ordre. Les huit tests de `tests/academy-workshops.test.ts` couvrent la rubrique, les données trilingues, les références pédagogiques, le calcul des erreurs, la révision ciblée, la réussite des trois cas et le rendu statique de la liste dans les trois langues. Le test de balisage isole le module CSS de PostCSS. ESLint ciblé sur tous les fichiers TypeScript modifiés de l’Academy et vérification TypeScript stricte du composant et de ses tests réussis.

Commande reproductible depuis la racine du projet avec les dépendances verrouillées installées, dans PowerShell.

```powershell
$academyTests = Get-ChildItem tests/academy-*.test.ts | Where-Object { $_.Name -ne 'academy-database-local.test.ts' } | ForEach-Object { "tests/" + $_.Name }
node node_modules/vitest/vitest.mjs run $academyTests
```

La vérification statique ne qualifie ni le rendu navigateur ni l’intégration authentifiée. Ces contrôles relèvent du bilan transversal de la branche. Pour les reproduire sur un compte synthétique local, utiliser les étapes suivantes.

1. Vérifier l’entrée depuis l’accueil et la rubrique Pratique en français, anglais et arabe, notamment à 320 et 390 px et sur ordinateur.
2. Dans `[data-case=gds]`, cocher uniquement le premier choix puis valider. Vérifier le focus sur la correction, l’omission relative à l’émission et la méthode associée si les cours sont disponibles.
3. Choisir la deuxième réponse à la deuxième étape et la troisième à la dernière. Vérifier le bilan à 2/3. Reprendre uniquement la première décision avec les choix 1 et 3, puis vérifier le bilan à 3/3.
4. Vérifier les deux autres dossiers. Pour le circuit, les réponses attendues sont les choix 2 et 4, puis 3, puis 2. Pour la campagne, les choix 1 et 4, puis 1, puis 3.
5. Contrôler la navigation au clavier, le retour à la liste, les textes RTL et les compteurs, la remise à zéro au rechargement et l’absence d’impact sur la progression des huit modules.
