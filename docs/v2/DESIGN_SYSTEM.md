# Design System · Extensions V2

## Règles communes

Le site public garde la photographie d’aviation et l’identité ESSAFARIA. Le portail conserve son cadre, ses contrôles et son sélecteur de dates. Les espaces de travail privilégient les noms, les échéances, les prix et les actions. Le bandeau bleu marine rassemble l’agence et le prochain départ. L’or signale les actions principales. Les données opérationnelles restent sur fond blanc.

| Élément | Convention | Emplacement |
| --- | --- | --- |
| Couleur | Réutiliser les variables de surface, encre marine, texte secondaire, séparateur et survol. Or pour l’état actif. L’erreur associe texte explicite et couleur. | `portal/agency-v2.css`, `admin/operations.module.css` |
| Typographie | Conserver les familles latines et arabes du site. Aligner les nombres avec des chiffres tabulaires. Isoler les références et les montants. | Styles globaux et modules des écrans |
| Navigation | Libellé court pour le menu. Titre complet dans la page et la recherche. Supprimer les sections vides. Indiquer le chemin de sortie. | `components/nav-list.tsx`, `components/public-header.tsx` |
| Contenu | Présenter d’abord l’action possible et les informations requises. Réserver l’explication détaillée à la demande. | Guides, FAQ, corrections des ateliers |
| Formulaires | Libellé visible. Aide et erreur à proximité. Focus visible. Boutons tactiles de 44 px visés sur les nouveaux contrôles. | Filtres de dossiers, sélection dans la file, sélecteur de dates |
| Données | Afficher la période, le périmètre et les états vides. Présenter un calcul impossible comme indisponible. Différencier zéro et absence de donnée. | Synthèse Super Admin, charge, progression |
| Impression | Liste ordonnée des prestations, prix par ligne, total et réserve de disponibilité. Écarter le formulaire et le cadre de l’application à l’impression. | `portal/tools/customer-estimate.tsx`, `tools.module.css` |

## États à préserver

- **Mouvement.** Trois scènes à la demande sur le site public. Cadrage d’entrée, progression, onglets et filtres réagissent dans le portail. La préférence de réduction des animations conserve la présentation finale.
- **Public.** Les liens restent accessibles en petit format. Une recherche sans réponse propose de réinitialiser la saisie. Le changement de langue et le menu doivent rendre le focus après fermeture.
- **Agence.** Le cadrage du panorama suit la largeur et la direction du texte. Les filtres et les dossiers se réorganisent sur petit écran. La navigation entre vues conserve le focus au clavier.
- **Staff.** La ligne devient lisible dossier par dossier sur mobile. La vue courante et les filtres persistent. Une action groupée indique sa sélection et montre les champs réellement requis. Ne jamais reposer uniquement sur une couleur pour indiquer une priorité.
- **Academy.** Attendre l’activation des événements avant de proposer l’ouverture d’un atelier. Déplacer le focus de la question à l’explication puis à la question suivante. Afficher les choix oubliés et les erreurs séparément.
- **RTL.** Suivre la direction du document et utiliser des propriétés CSS logiques. Les montants, références et chiffres s’isolent dans le flux arabe. Les chevrons directionnels suivent la lecture. La langue de l’interface ne modifie ni la devise ni la règle de calcul.

## Revue avant diffusion

Tester les largeurs 320, 390, 768, 1440 et 1600 px. Contrôler le zoom à 200 %, les données longues, le clavier seul, les régions dynamiques, la réduction de mouvement, le contraste des états actifs et le lecteur d’écran. Le contrôle visuel réalisé sur Chrome ne constitue pas un audit WCAG 2.2 AA. Conserver les captures synthétiques horodatées en dehors de Git.
