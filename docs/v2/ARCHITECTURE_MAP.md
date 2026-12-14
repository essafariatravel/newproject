# Cartographie fonctionnelle et technique

Inventaire des fichiers de routes du 14 décembre 2026 dans `src/app`. La V1 compte 85 fichiers `page.tsx`, la V2 en compte 86. Les 42 gestionnaires `route.ts` restent en place. Une page paramétrée peut produire de nombreuses URL. Cette cartographie décrit la couverture du code. [Les essais](QA_EVIDENCE.md) précisent le sous-ensemble effectivement parcouru.

## De l’écran au domaine

| Surface | Rubriques existantes et principales frontières | Constat et choix V2 |
| --- | --- | --- |
| Public · 22 pages | Accueil, routes locales, à propos, B2B, pays, visas, guides, FAQ, contact | Guides difficiles à retrouver. Ajout de liens directs, d’un cas et d’actions de sortie. Préserver les prix privés et l’attribution éditoriale. |
| Accès et conformité · dans les 22 | Inscription et reçu, vérification, activation, connexion, MFA, changement et récupération de mot de passe, acceptations, confidentialité, conditions et documents légaux | Aider en cas d’accès bloqué. Garder les règles de session, les preuves d’acceptation et les jetons existants. Rejouer les parcours complets sur comptes de test. |
| Agence · 18 puis 19 pages | Accueil, catalogue, création, liste et détail des demandes, groupes, voyageurs et profils, documents | La recherche retrouve les dossiers. Elle sert aussi à rejoindre les outils autorisés. Les sélecteurs de dates acceptent un mois partiellement disponible. |
| Agence · services | Portefeuille, communications, notifications, profil, préférences commerciales, partenaires, devis | Séparer le calcul commercial du grand livre. Conserver les pièces justificatives privées et les formulaires partenaires versionnés. Revoir les tests de notification et de rapprochement. |
| Formation | Academy, profil et justificatifs côté agence. Administration, analytique, contenu, dépendances et ressources côté équipe | Exercices auparavant centrés sur une décision. Nouvelles séquences et reprise des erreurs en mémoire. Préserver publication, progression et attestations existantes. |
| Équipe et administration · 44 pages au total | Tableau de bord, recherche, candidats, demandes, détails, groupes, pièces, communications, notifications et rapports | Les critères se perdaient entre deux recherches. Les conserver dans l’URL et pointer vers la prochaine action. Les agrégats réutilisent le périmètre de lecture du rôle. |
| Gestion des partenaires | Inscriptions et détail, agences et détail, utilisateurs, facturation et rapprochement | Rendre la charge et les inscriptions visibles au rôle habilité. Maintenir les validations humaines, la séparation des rôles et le journal. |
| Croissance | Accueil, historique, intelligence, marketing, studio, pilotage 2027, canaux, gouvernance et partenaires | Conserver le parcours déjà déployé. Ne confondre ni les demandes d’inscription avec les agences actives, ni une intention avec un consentement. Aucune relance réelle. |
| Configuration et sûreté | Pays, devises, pièces, priorités, statuts, catégories et types de visa avec détail, préférences, audit, sécurité, reprise et revue juridique | Zones à fort impact préservées. Revoir les diagnostics de reprise, d’isolation de schémas et de révocation des accès avant promotion. |
| Marketing · 1 page distincte | Désinscription | Préserver le lien et le traitement existants. Aucun envoi pour les essais. |

## Points d’entrée techniques

- Next.js App Router et React. Le proxy et les layouts établissent le contexte. Les pages serveur et les actions recontrôlent les droits. Les composants client gèrent la saisie, les filtres et les exercices. L’interface seule ne constitue jamais une autorisation.
- `src/lib/page-auth.ts`, `rbac.ts`, `database-schema.ts`, `db.ts` et les services métier restent propriétaires des accès. Les tables de l’application résident dans PostgreSQL. Le périmètre de schéma est distinct entre hébergement Preview et Production. RLS activée ne prouve ni la qualité des politiques ni l’isolation par l’application.
- Les 42 routes couvrent notamment la recherche, les groupes et les voyageurs, le coffre, les documents et logos, les dossiers et leurs messages, les exports, pièces et décisions de recharge, les inscriptions, formulaires partenaires, accès, session, présence, notifications, push, santé, version et diagnostics internes. Le bootstrap Preview retiré doit rester indisponible.
- `src/lib/travel-desk.ts` calcule en centimes et prépare la copie. `src/app/portal/tools` présente le formulaire et le document à imprimer. `src/app/portal/applications/agency-command.tsx` enrichit la palette actuelle. Aucune nouvelle API.
- `src/app/admin/operations.ts` transforme les données autorisées en liens et signaux. `applications/selection.tsx` pilote les champs de l’action choisie. Les mutations gardent leurs contrôles serveur.
- `src/app/portal/academy/workshop-*` sépare les cas localisés du calcul des résultats. Le chargement à la demande limite le code ajouté à l’ouverture de l’Academy. L’absence de tables de suivi sur une cible interdit d’y conclure à une progression persistante.
- `scripts/build.ts` et `scripts/lib/build-policy.ts` gouvernent la compilation. Les préparateurs locaux de fichiers PDF, de vérification d’images et d’analyse restent soumis aux cibles prévues. Le pipeline OCR et les automatisations VFS demeurent indépendants.

## Risques de régression transversaux

Rejouer les liens après un changement de déploiement, les retours de fiche, les limites de date, les formulaires ouverts dans un ancien onglet, les sessions inactives et le suivi des pièces privées. Vérifier distinctement les permissions de l’agence, du Staff et du propriétaire. Les contrôles de crédit, d’audit et de rejeu financier restent bloquants même avec une interface stable.
