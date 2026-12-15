# Livraison et retour arrière

**Décision actuelle · maintien en Preview protégée.** L’accord de publication en Production et la qualification complète restent nécessaires. Aucune migration, donnée initiale ou modification de plan n’est requise par les ajouts V2.

## Construire la Preview

Partager uniquement l’adresse stable de la branche V2. Vérifier son SHA après chaque livraison et maintenir l’authentification Vercel. Une adresse de déploiement unique reste liée à son ancien contenu.

- [x] Identifier le déploiement portant le domaine, intégrer son correctif partenaires et vérifier le parent Git.
- [x] Vérifier la protection explicite de la branche, le rejet du schéma Production dans une cible Preview et les contrôles du build. Vérifier la protection d’accès de la Preview.
- [x] Compiler depuis le verrou avec le build du dépôt, sur une machine sans variable d’accès à une base distante.
- [ ] Contrôler l’arbre Git publié, la branche, la cible Preview et le SHA du déploiement. Examiner la trace du build qui indique que les migrations, le peuplement et la vérification initiale de la base sont désactivés. Une construction au mauvais périmètre doit être interrompue.
- [ ] Vérifier le domaine officiel après déploiement. Vérifier l’accueil, les guides et la FAQ dans la Preview protégée, puis la redirection sans session des espaces privés. Distinguer la protection de Vercel et la session ESSAFARIA.
- [ ] Tester avec des comptes synthétiques dédiés et des droits limités. Refaire connexion, MFA, expiration, révocation, changement de langue, inscription et récupération sans envoi réel. Les contrôles locaux ne remplacent pas ces essais hébergés.

## Conditions de promotion

1. Obtenir un diagnostic et la résolution des échecs ouverts dans [QA_EVIDENCE.md](QA_EVIDENCE.md). Bloquer sur toute anomalie d’isolation, d’accès, de traitement des pièces, d’intégrité financière, de reprise ou de révocation. Une différence ancienne doit être traitée avec le même soin qu’une régression récente.
2. Comparer de nouveau le SHA actif, la configuration de l’Academy et les schémas. Confirmer l’absence de migration dans la différence. Si le suivi LMS est indisponible, conserver la fonction de repli et réserver la qualification du suivi à un environnement équipé. Ne jamais rediriger la Preview vers le schéma de Production.
3. Sur une copie synthétique, contrôler les pièces et leurs versions, les droits de lecture, les exports, l’application du catalogue, les éventuels doubles clics, les soldes et le journal. Vérifier une restauration hors ligne avec les outils approuvés. Documenter les temps de reprise mesurés.
4. Refaire les parcours concernés à partir de deux agences distinctes, du Staff et du Super Admin. Vérifier mobile, arabe, clavier, lecteur d’écran et performance sur réseau contraint. Faire relire les exercices métier. Consigner les résultats et la portée de l’accord du propriétaire.
5. Après cet accord seulement, préparer une cible Production compatible avec ses variables et fonctions. Un artefact Preview peut embarquer une configuration spécifique. Ne pas le promouvoir mécaniquement. Noter au préalable l’identifiant du déploiement actif, sa compatibilité de schéma et les responsables du retour arrière.
6. Vérifier les alias, la version, la disponibilité, la latence, les refus d’accès attendus et les erreurs agrégées. Utiliser des contrôles de lecture et la supervision existante. Aucun débit, crédit, dossier ou message de test dans le service réel.

## Retour arrière

| Situation | Réponse | Contrôle après action |
| --- | --- | --- |
| Défaut en Preview | Suspendre la qualification et corriger sur la branche isolée. Ne changer aucun alias commercial. | Identifier le dernier candidat sûr et vérifier les branches et cibles. |
| Erreur après une éventuelle mise en service | Arrêter la diffusion. Prévenir le responsable habilité et appliquer la procédure Vercel de retour au dernier déploiement compatible déjà validé. | Vérifier le routage, la lecture du catalogue et des dossiers, les sessions, les onglets partenaires déjà ouverts et les erreurs serveur. |
| Ancienne version incompatible ou affectée par un avis de sécurité | Préparer un correctif qui retire les changements fonctionnels concernés en gardant le correctif partenaires et les versions de dépendances validées. Requalifier cet artefact avant diffusion. | Comparer le schéma et les variables. Un SHA historique seul ne démontre aucune compatibilité. |
| Doute sur une opération financière, une pièce ou une autorisation | Suspendre l’opération concernée avec les procédures existantes. Préserver les traces et faire examiner le journal par les responsables habilités. | Rapprocher les écritures et les références d’idempotence avant toute reprise. Aucun rejeu, ajustement ou effacement automatique. |

Les PDF sont produits à la demande et les ateliers restent en mémoire. Le retour de code ne demande donc ni suppression de données, ni restauration de base. Une priorité modifiée dans la file est une opération métier réelle. Son historique doit rester intact.
