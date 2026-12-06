# Résilience des déploiements et de la connexion

Les formulaires de connexion et de traitement des inscriptions utilisent des routes POST versionnées. Conserver le contrat `v1` pour les anciens onglets. Si le contrat doit changer, publier d’abord la nouvelle version du serveur avec les deux contrats, puis basculer les formulaires. Les sessions et le MFA suivent les règles habituelles de l’application.

Quand une Server Action portant un identifiant de déploiement différent arrive sur la version courante, le proxy redirige l’onglet par une navigation GET sur la même page. Le corps de la requête est ignoré. Pour les inscriptions, le message demande de vérifier le dossier avant une nouvelle soumission. Si le résultat d’une connexion est incertain, le formulaire propose de recharger la page pour vérifier la session. Il renouvelle le défi Turnstile et efface le mot de passe dans ce cas.

## Contrôles après promotion

- Comparer le commit de l’alias Vercel au champ `commit` de `GET /api/runtime/version`. Vérifier que l’identifiant `deployment` correspond au HTML de `/login` et que la réponse est `no-store`.
- Dans les logs Vercel de l’alias Production, suivre `deployment.action_recovery` pour les anciens onglets, `auth.password_login` pour les résultats applicatifs et `auth.password_transport` pour les erreurs de transport. Rechercher aussi `Failed to find Server Action` et comparer les comptes par route et déploiement. Analyser les erreurs dans la fenêtre de rétention du forfait existant.
- Revalider les sessions Super Admin et Staff après MFA et le parcours Agence User. Vérifier que le compte Agence reste refusé sur une mutation d’inscription. Faire les mutations de recette sur une base jetable.
- Les traces de reprise portent la route normalisée, le motif et la version. Elles ne permettent pas d’attribuer un POST rejeté avant authentification. Pour un mot de passe accepté, la trace peut inclure une référence HMAC si la clé de télémétrie existante est configurée. Les audits authentifiés existants restent la source d’attribution.

## Skew Protection

Conserver la configuration Vercel déjà disponible dans le forfait courant. Aucun réglage de rétention supplémentaire n’est requis par ce correctif. Pour la recette locale, compiler le commit de référence avec `NEXT_DEPLOYMENT_ID=baseline-local npm run build` et le candidat avec `NEXT_DEPLOYMENT_ID=resilience-local npm run build`. Le test fournit les mêmes identifiants au démarrage. Rejouer la bascule avec `tests/browser/auth-deployment-resilience.cjs` et la suite Turnstile avec `tests/browser/bot-protection.cjs`. Pour un retour vers un déploiement antérieur à `v1`, le formulaire de connexion déjà ouvert demande de recharger la page lorsqu’il reçoit une 404 ou 405.
