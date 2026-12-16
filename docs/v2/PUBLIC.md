# Site public V2 · Découverte et aide aux agences

## Site public du 16 décembre

Le lettrage ESSAFARIA s’affiche au centre des trois films. Le titre de la page contient la marque et la description du service dans la langue choisie. Les titres latins utilisent Barlow et les légendes de chapitre Barlow Condensed. Le texte arabe conserve IBM Plex Sans Arabic. Le lecteur charge la première photo dès la réponse HTML. Il prépare la suivante à la fin du film en cours ou lors d’une sélection manuelle.

Le lien de découverte mène au hublot `#voyage`, suivi des carnets d’agence et de l’invitation au partenariat. L’ancre `#visa-services` ouvre la démonstration dans une fenêtre dédiée. Le visiteur peut choisir la Turquie ou les Émirats arabes unis en image ou ouvrir la recherche. L’exemple de formulaire est accessible depuis la démo et depuis la page des agences. La fermeture de l’image revient à la démo. La fermeture de la démo rend la main au site.

Les trois guides mènent respectivement à la démonstration, à la réponse sur les pièces complémentaires et au déroulement du partenariat. Les titres de page laissent le modèle racine ajouter la marque une seule fois. Les images de partage indiquent leur taille réelle et un texte alternatif dans la langue de la page. Le script `scripts/verify-seo-runtime.ts` contrôle ces pages en complément des tests de métadonnées. La Preview conserve la directive `noindex`, sans URL canonique ni plan du site indexable.

L’accueil ouvre sur trois plans tournés en Cappadoce, à Paris et à Dubaï. Les sources, les auteurs et la licence Pexels figurent dans les crédits du site. Les pays illustrent le voyage et ne constituent pas une offre de visa. Les cinq pages d’information reprennent les mêmes choix typographiques. Leurs textes réglementaires et coordonnées proviennent toujours des sources existantes.

Les images fixes sont disponibles dès la réponse HTML. Une fois la page interactive, le lecteur choisit le cadrage adapté à l’écran et charge le plan actif. Les vidéos locales sont muettes. La lecture s’interrompt hors écran ou quand l’onglet est masqué. L’économie de données, le réseau 2G et la préférence de mouvement réduit désactivent la lecture automatique. Dans ces cas, le visiteur peut lancer le film lui-même. Une erreur de lecture conserve la photo et les liens.

Pour tester l’accueil, choisir un plan, le mettre en pause et essayer la démo. Vérifier que la pause persiste au retour et que le choix du pays dans le cas fictif actualise le récapitulatif. Activer ensuite la réduction des animations, recharger la page et vérifier que le navigateur ne demande aucun MP4 avant une action explicite.

## Version précédente du 15 décembre

La première vue est une illustration de survol au coucher du soleil. Les flèches donnent accès à deux photographies du catalogue, Washington-Dulles et Alger. La vue reste affichée pendant le chargement de la suivante. Le visiteur conserve la main, sans défilement automatique. Les nouveaux fichiers WebP de bureau et de mobile pèsent respectivement 96 et 79 ko. Le lien de démonstration mène directement aux trois étapes du parcours. Le texte et les liens principaux restent accessibles sans JavaScript.

## Audit et décisions

La vitrine présente déjà un exemple de demande en trois étapes, les responsabilités des agences, les conditions d’accès et trois guides éditoriaux. L’audit du code a mis en évidence trois obstacles. Le menu principal ignorait les guides, la FAQ donnait des réponses sans action associée et une agence ne pouvait pas essayer l’Academy depuis le site.

| Parcours | Avant | Version locale V2 |
| --- | --- | --- |
| Accueil et partenariat | Le texte répétait le titre. La démo était accessible depuis l’accueil. | Introduction raccourcie. La page B2B ouvre directement la démo. L’accueil donne accès à chaque guide et à l’exercice. |
| Guides | Liens secondaires, dont le pied de page. Trois articles en lecture continue. | Entrée « Guides » dans le menu. Sommaire commun avec l’accueil, ancres localisées, exercice fictif et accès partenaire. |
| Aide | Neuf réponses et une recherche locale. | Onze réponses. Les actions proposent notamment le guide adapté, l’inscription, la démo ou la récupération d’accès. Une recherche avec un résultat unique ouvre la réponse. |
| Contact et textes légaux | Une agence bloquée était redirigée vers la connexion. En attente de publication, le texte légal invitait à contacter l’équipe sans lien direct. | Accès à la récupération, rappel de confidentialité près des coordonnées, contact localisé quand le document manque. Les textes publiés restent inchangés. |
| Navigation mobile | La hauteur du panneau et la position du choix des langues pouvaient rendre les contrôles difficiles à atteindre. | Défilement interne, ouverture de la langue vers l’intérieur du menu, retour à la ligne du bouton sur écran étroit, fermeture via Échap ou sortie de la zone. |

La direction visuelle reprend les titres et la grille éditoriale existants, les couleurs de la vitrine et la photographie aéronautique. Le sommaire emploie des liens séparés par des filets, avec une flèche inversée en arabe. L’exercice réutilise le composant HTML natif de divulgation. L’attribution des guides se trouve près de l’avertissement final. Aucun média, fournisseur ou paquet supplémentaire.

## Mode d’emploi et parcours à qualifier

1. Ouvrir `/`, `/fr` ou `/ar`. Dans le menu, choisir « Guides ». Sur mobile, ouvrir le menu puis les langues, appuyer sur Échap deux fois et vérifier le retour au bouton de menu. Répéter en paysage et avec un écran de 320 px.
2. Depuis les carnets d’agence, suivre le lien de l’Academy vers `/resources#academy` dans la langue courante. Ouvrir `#academy summary` avec Entrée ou Espace, lire l’explication, puis accéder au contrôle des pièces. L’exercice est autonome et fictif. Il ne crée ni compte, ni dossier, ni résultat de formation.
3. Depuis `/b2b`, essayer le parcours visa. La cible `#visa-services` reprend la démo existante avec ses données d’exemple.
4. Dans `/faq`, saisir « mot de passe », « tarif », « academy » ou « أكاديمية » dans la langue correspondante. Vérifier les liens de la réponse. Saisir ensuite une chaîne absente puis effacer la recherche et vérifier le retour du focus. La recherche reste dans le composant, sans requête réseau, stockage ni copie dans l’URL.
5. Dans `/contact`, vérifier les liens de connexion et de récupération. Dans le lecteur légal, vérifier le contact uniquement sur un document non publié. Ne transmettre aucun document de voyage dans ces parcours.

Les URL anglaises restent sans préfixe. Ajouter `/fr` ou `/ar` pour les autres langues sur les routes éditoriales. Les formulaires d’accès conservent leur paramètre de langue existant.

## Confidentialité et référencement

Les routes `/visas` et `/countries` restent réservées aux utilisateurs connectés. Aucune nouvelle page de destination ne revendique une disponibilité, un délai ou un tarif. La FAQ indique où vérifier ces informations dans le compte validé. Le cas pédagogique ne dépend ni du catalogue ni du dossier d’un voyageur.

Les nouveaux liens sont rendus en HTML sur les routes canoniques existantes. Les URL indexables, leurs variantes linguistiques, les restrictions d’indexation et les dates de publication restent inchangées. Le composant de données structurées transmet le JSON sérialisé comme texte React. Le test vérifie que le JSON obtenu restitue l’identité publique autorisée. L’affichage reste conditionné à l’accueil en Production.

## Preuves locales et limites

Le 13 décembre 2026, Vitest 5.0.3 a validé 71 tests dans 13 fichiers. ESLint a réussi sur les 15 fichiers TypeScript ou TSX concernés, test compris. La commande de régression ciblée est la suivante.

```powershell
node_modules\.bin\vitest.cmd run tests/public-guide-index.test.ts tests/seo-indexation.test.ts tests/seo-metadata-safety.test.ts tests/public-mobile-50.test.ts tests/public-catalogue-policy.test.ts tests/seo-commercial-intent.test.ts tests/seo-public-links.test.ts tests/seo-public-performance.test.ts tests/seo-resource-hub.test.ts tests/seo-editorial-evidence.test.ts tests/seo-v2-discovery.test.ts tests/seo-partner-content.test.ts tests/public-contact-hardening.test.ts
```

Les huit nouveaux cas vérifient le HTML du sommaire, de l’exercice, de la FAQ et du lecteur légal dans les trois langues, la recherche avec accents et graphies arabes ainsi que le JSON de l’organisation. Ils utilisent un environnement de test et des entrées fictives. Le test du lecteur neutralise uniquement son import CSS. Ces résultats ne mesurent ni le rendu visuel, ni le comportement réel du clavier, ni un gain de conversion.

La vérification navigateur, les captures desktop, tablette et mobile RTL, la compilation et le contrôle de sécurité global relèvent de la qualification intégrée. Aucune opération de publication, de base de données ou d’authentification n’a été effectuée dans ce lot.
