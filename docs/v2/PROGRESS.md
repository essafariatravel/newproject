# Journal de livraison

## 13 et 14 décembre 2026

| Étape | Changement et raison | Preuve et suite |
| --- | --- | --- |
| 00–02 · Source et priorités | L’application déployée inclut déjà la plupart des domaines demandés. Partir de la branche active et intégrer le nouveau correctif partenaires évite de perdre ces fonctions. | [Contexte](PROJECT_CONTEXT.md), [inventaire](ARCHITECTURE_MAP.md), [feuille de route](PRODUCT_ROADMAP.md). Revalider la référence avant toute promotion. |
| 03–04 · Socle | Contrôles de dates, sécurité du build, dépendances, résolution des imports serveur pour les tests et conventions de présentation. | `scripts/lib/build-policy.ts`, `vitest.config.mts`, `src/components/date-picker.tsx`. Le build, le typage, le lint et les essais ciblés passent. La suite globale reste ouverte. |
| 05 · Public | Mieux relier les pages existantes avec les guides et l’exercice, améliorer la recherche, le menu étroit et les sorties d’erreur. | [Public](PUBLIC.md). Contrats SEO et essais navigateur multilingues. Mesurer la conversion seulement après autorisation de diffusion. |
| 06 · Agence | Devis et durée du séjour, palette de recherche, saisie des montants, formulaire de remplacement explicitement relié au nom de la pièce. | [Agence](AGENCY.md). Copie, PDF et rejet de la lecture interagences sur dossier fictif. Revoir les cas de dépôt avec fichiers de test sur cible protégée. |
| 07 · Équipe | Rendre la file, les filtres, les actions et la charge plus directement lisibles. | [Opérations](OPERATIONS.md). Priorité enregistrée localement puis relue. Rejouer affectations et exports volumineux. |
| 08–10 · Formation et aide à la décision | Cas de réservation, de circuit et de communication, révision des erreurs, calcul du séjour, suggestions de navigation et actions documentaires explicables. | [Academy](ACADEMY.md). Trois scénarios terminés avec et sans suivi LMS local. La persistance des ateliers n’est pas prévue. |
| 11–12 · Qualification et retouches | Comparer deux versions, tester la saisie RTL, retarder l’entrée d’atelier jusqu’à l’activation du composant, séparer les montants sur le PDF, contrôler le champ de dépôt. | [Bilan](QA_EVIDENCE.md) et [grille](SCORECARD.md). Des échecs restent à instruire sur les sessions, les inscriptions et la reprise. |
| 13 · Candidat | Préparer un arbre de fichiers vérifiable et une Preview protégée sans modification du schéma. | Relever les identifiants finaux dans le dossier de livraison hors dépôt. Contrôler la construction et l’accès effectif. |
| 14 · Exploitation | Mise en production exclue à ce stade. | [Conditions de diffusion et procédure de retour arrière](RELEASE_CHECKLIST.md). |

## Priorité de reprise

1. Reproduire séparément les cas de session et de MFA avec les politiques en vigueur. Certaines assertions proviennent d’anciennes phases du projet. Ne modifier une attente qu’après rapprochement avec la règle autorisée.
2. Qualifier l’isolement des schémas, les contraintes et le rôle de base requis dans un environnement de test fidèle. Refaire les exercices de restauration et de classification avec les outils locaux approuvés.
3. Rapprocher les échecs de réinscription des règles de doublon. Vérifier les clôtures, annulations et remboursements sans toucher aux soldes réels.
4. Clore les tests de présentation qui reposent encore sur des chaînes historiques. Préférer des vérifications de résultat rendu, du contrôle serveur et des droits par rôle.
5. Rejouer la matrice [QA](QA_EVIDENCE.md) sur la référence finale. Actualiser le plan si la Production évolue.
