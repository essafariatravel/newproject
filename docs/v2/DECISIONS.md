# Décisions d’architecture et de produit

| Choix | Motivation | Conséquence et vérification |
| --- | --- | --- |
| Partir du domaine officiel et intégrer le correctif partenaires | La référence fournie a évolué en cours de chantier | Comparer le parent du commit à la référence active avant promotion. Les formulaires versionnés restent en place. |
| Étendre les vues existantes | Les agences connaissent déjà la navigation, le dépôt et le suivi | Une seule page supplémentaire. Aucun catalogue concurrent ni duplication des services de dossier. |
| Protéger explicitement le build V2 | Le build Preview historique comporte des chemins de migration et d’initialisation | Contrôle exact de la branche et tests sur la cible, le schéma et les variantes de branche. Contrôler le journal Vercel à chaque construction. |
| Conserver le fonctionnement de l’Academy sans écriture additionnelle | La disponibilité du LMS varie selon l’environnement | Trois cas autonomes et révision des erreurs en mémoire. Aucun faux historique, diplôme ou synchronisation. |
| Faire les calculs du devis dans le navigateur | Éviter d’enregistrer les coûts internes et d’affecter les comptes | Valeurs entières en centimes. Le modèle client exclut le coût par ligne. Le texte et l’article imprimable ne lisent jamais la marge. Les coûts disparaissent au rechargement. |
| Garder l’intelligence explicable | Les mots-clés, les règles du dossier, les échéances et les erreurs de l’exercice suffisent aux usages retenus | Montrer la prochaine action, le calcul ou la correction. L’agent reste décisionnaire. Aucune transmission de dossier à un modèle externe. |
| Mettre à jour les dépendances ciblées | Le contrôle du verrou initial a remonté des avis et le build de référence s’est arrêté en fin de compilation | Vérifier la disponibilité des versions, réinstaller depuis le verrou, contrôler le build et refaire l’audit. Aucune dépendance de service. |
| Exécuter les imports serveur dans les seuls tests Node | Des suites échouaient à la collecte sur le marqueur de compilation serveur | Utiliser, dans Vitest seulement, la résolution de Next côté serveur. Les échecs de comportement qui apparaissent ensuite restent ouverts. |
| Vérifier les contrôles réellement partagés | Des assertions statiques étaient devenues incohérentes avec les routes et sélecteurs existants | Tester les sélecteurs via le composant, les menus par leur contrat et les formulaires partenaires avec une origine absente ou étrangère. Les contrôles applicatifs demeurent inchangés. |

## Suites envisageables

Un devis persistant impliquerait un propriétaire, une politique de visibilité des marges, une durée de conservation et une gestion des versions. Un suivi certifiant des ateliers demanderait la publication des cas dans le Studio et une évaluation vérifiée côté serveur. Ces deux extensions sont à instruire à partir de retours d’agences. Les notifications réelles, le paiement, les décisions automatiques et l’OCR distant restent hors du lot isolé.
