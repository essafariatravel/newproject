# Grille de qualité V1 et V2

**Cible de chaque domaine · 9,5/10.** Pour attribuer une note, définir d’abord une liste stable de scénarios par domaine, incluant les rôles autorisés et refusés, les langues et les formats concernés. Exécuter les mêmes scénarios sur les deux versions. Calculer dix fois le nombre de scénarios satisfaits divisé par le nombre de scénarios prévus. Indiquer le nombre non évalué séparément et laisser la note ouverte si les échantillons ne sont pas comparables. Une anomalie de sécurité, de confidentialité ou d’intégrité financière bloque la livraison indépendamment de la note.

Le périmètre comparé ci-dessous est celui du lot isolé. Les preuves se trouvent dans le [rapport](QA_EVIDENCE.md). **Local** signifie qu’un parcours a été observé sur données synthétiques. **Partiel** indique une couverture limitée. **Bloqué** signale une condition de diffusion non satisfaite. **À mesurer** réserve une conclusion aux données terrain. Aucun score global n’est attribué.

| Domaine | Référence V1 | Candidat V2 et preuve | Vérification restante |
| --- | --- | --- | --- |
| Public Web | Guides en accès secondaire | Local · menu, exercice et FAQ avec actions, 30 chargements | Mesurer la conversion réelle |
| UX Design | Saisie et recherche séparées | Local · passage de la palette au devis, focus à l’ajout | Observer des agents au travail |
| UI Design | Identité ESSAFARIA existante | Partiel · revue des nouvelles vues et du PDF | Données extrêmes et zoom |
| Fluidité | Parcours public et portail déjà interactifs | Partiel · accès documentaire direct, reprise après réponse erronée | Mesurer l’INP en situation |
| Design System | Contrôles et variables partagés | Partiel · mêmes menus, calendrier et styles locaux | Inventaire de contrastes |
| Cohérence globale | Divergences entre les espaces | Partiel · libellés et liens contextualisés | Contrôler les écrans secondaires |
| Agence | Aucun devis dans les pages inventoriées | Local · devis par prestation, coût privé et total vérifié | Validation par des agences |
| Staff | Filtres perdus, lien de dossier générique | Local · filtres combinés et priorité relue après écriture | Exports et gros volumes |
| Super Admin | Chiffres répartis sur plusieurs pages | Local · aperçu conditionnel et charge, accès différencié | Rapprocher les agrégats en Preview |
| Academy | Modules, ressources, évaluations existantes | Local · 3 ateliers, 9 décisions et reprise des erreurs | Suivi hébergé et relecture métier |
| Intelligence native | Règles et recommandations existantes | Local · actions selon statut, recherche trilingue, corrections ciblées | Mesurer les suggestions utiles |
| Innovation | Outils de demande et de formation | Local · estimation, calcul du séjour et impression multipage | Mesurer la réutilisation |
| Performance | 3 vues chronométrées | Partiel · même protocole local, deux médianes LCP augmentent | Mesurer p75 mobile et réseau contraint |
| Sécurité | Avis npm et tests de politiques en échec | Bloqué · audit npm à zéro, contrôle interagences local, tests de sessions ouverts | Qualifier les politiques et MFA |
| Fiabilité | Défauts reproduits sur la référence | Bloqué · construction réussie et échecs de tests persistants | Reprise, schémas et cycle des inscriptions |
| Accessibilité | Noms de pièces et bornes du calendrier fragiles | Partiel · contrôles nommés, navigation et focus testés | Revue WCAG 2.2 AA indépendante |
| Responsive | Habillage adaptatif existant | Local · 5 largeurs inspectées, selon le parcours | Safari, Android physique et paysage |
| Internationalisation | FR, EN et AR existants | Local · nouveaux parcours traduits, RTL et chiffres arabes | Relecture complète par langue |
| Maintenabilité | Imports serveur et styles bloquaient des tests | Partiel · exécution Node, configuration de test des styles, contrôles de compilation | Résoudre les contrats historiques |
| Potentiel commercial | Inscription et programme partenaires | À mesurer · exercice public et devis utilisable sans service externe | Suivre activation, usage et rétention |

Pour le suivi commercial, distinguer l’inscription, l’activation et la première demande traitée. Mesurer ensuite l’activité à 30 jours par cohorte. Toute collecte supplémentaire doit exclure les libellés, prix, marges, identités et documents des voyageurs.
