# ESSAFARIA VISA OS — VFS Chine | Mise en service contrôlée

> **État : branch Preview uniquement. Production inchangée.**
> Le seul avis de revue en ligne ne suffit pas. La convention commerciale
> ESSAFARIA exige un certificat officiel et un rapprochement unique.
> Ce certificat ne prouve pas la délivrance d’un visa consulaire.

Le corps doit confirmer la fin de la revue pour la même référence ALG.
Les avis explicitement préliminaires ou négatifs passent en revue manuelle.
Le texte extrait du PDF doit comporter le titre autonome « Visa Application
Certificate » ou « 签证申请凭证 », les trois champs structurés et les concordances
décrites ci-dessous. Le titre reste un filtre de format. La confiance repose
aussi sur la provenance Gmail vérifiée et la signature du script propriétaire.
Une variante de document inconnue exige une revue humaine.

Seul le test signé `PREVIEWDRYRUN_` sur la branche VFS Preview peut omettre
le titre, avec autodécision explicitement à `false`. Son résultat
`MATCHED_DRY_RUN` ne constitue jamais une décision.

## Architecture et opérations

1. Une agence dépose le document Passeport (type `COD-PASS`) dans VISA OS.
2. Le **travailleur OCR local** (Tesseract + pdftoppm) lit le PDF/JPEG/PNG
   depuis l'API privée via HMAC. Le numéro est extrait uniquement si les
   quatre chiffres de vérification ICAO MRZ sont corrects. Le serveur stocke
   le numéro normalisé dans `applicants.passport_number` et conserve la preuve
   documentaire dans `passport_mrz_evidence`; aucun OCR brut n'est conservé.
   Les dossiers ambigus ne sont pas modifiés.
3. Un Staff ESSAFARIA renseigne **manuellement soit la référence ALG, soit le numéro de formulaire VFS numérique** sur son dossier Chine. Le numéro de formulaire peut être disponible avant l'e-mail final. Une contrainte UNIQUE interdit qu'une référence appartienne à deux demandes, et chaque saisie est journalisée.
4. Un **Google Apps Script** installé par le propriétaire du compte Gmail
   recherche les messages envoyés à l'alias `visa@essafariavoyages.com`.
   Il vérifie les en-têtes Gmail, convertit temporairement le PDF en Google
   Doc pour en extraire le texte, puis supprime **définitivement** ce document
   temporaire de Drive. Le PDF d'origine et le texte sont transmis via HTTPS
   avec signature HMAC à l'API VISA OS.
5. L'API vérifie la provenance du message, l'intégrité PDF, la référence,
   le numéro de passeport extrait du certificat et le passeport OCR vérifié.
   Une correspondance unique avec un dossier Chine encore éligible est
   obligatoire. Les e-mails offline ne créent **aucun dossier**.
6. Si la décision automatique est activée et toutes les vérifications
   passent, le système utilise **`recordApplicationDecision()`** : document
   officiel en sécurité, état APPROVED, date de décision, dossier clôturé,
   historique/audit, notification **uniquement à l'agence propriétaire**.
7. Une table privée `vfs_china_mail_events` journalise message + hash PDF
   et gère les doublons, les tentatives et la récupération après perte de
   réponse. En cas d'incertitude, le résultat est `REVIEW_REQUIRED` sans
   approbation. Un dossier déjà approuvé ne peut être approuvé une seconde fois.

## Ce qui a été implémenté

- Endpoint `GET /api/integrations/vfs-china/ocr?action=queue` (liste minimale)
- Endpoint `GET /api/integrations/vfs-china/ocr?action=file&documentId=UUID`
- Endpoint `POST /api/integrations/vfs-china/ocr` (résultat Tesseract/MRZ)
- Endpoint `GET /api/integrations/vfs-china/mail/ready` (configuration du pilote Preview)
- Endpoint `POST /api/integrations/vfs-china/mail` (message Gmail signé, `previewDryRun: true` pour ce pilote)
- `scripts/workers/vfs_china_passport_ocr.py` (Python stdlib, `tesseract` et
  `pdftoppm` communiquent par flux mémoire, sans fichier de travail OCR)
- `scripts/integrations/vfs-china-gmail-apps-script.js` (mail/Drive)
- `migrations/0036*`, `0037*`, `0038*`, `0039*` (tables privées et formats VFS)
- Staff : champ de saisie de référence VFS, visible uniquement quand le
  drapeau d'activation correspondant est activé
- Tests unitaires/contrats (HMAC, MRZ, états, isolation).

## Prérequis de lancement

### Vercel Preview uniquement

Configurer en variables **serveur privées** (sans `NEXT_PUBLIC_`) :

| Clé | Valeur |
|---|---|
| `VFS_CHINA_STAFF_BINDING_ENABLED` | `true` (après migrations) |
| `VFS_CHINA_INTEGRATION_ENABLED` | `true` (uniquement en Preview test) |
| `VFS_CHINA_OCR_ENABLED` | `true` après qualification Tesseract |
| `VFS_CHINA_AUTO_DECISION_ENABLED` | **`false` initialement** |
| `VFS_CHINA_OCR_HMAC_SECRET` | Secret aléatoire distinct, 40+ caractères |
| `VFS_CHINA_MAIL_HMAC_SECRET` | Autre secret aléatoire, 40+ caractères |
| `VFS_CHINA_SERVICE_ACTOR_ID` | UUID d'un compte technique VISA_AGENT dédié et actif, créé par l'administrateur |

La connexion ChatGPT Gmail **n'autorise pas à elle seule** l'application
Next.js à lire la boîte. Il faut installer et autoriser le script sur le
compte Gmail propriétaire de l'alias. **Ne jamais coller les secrets dans
un chat, un commit, des logs ou une capture.**

### Installation OCR locale (ordinateur/système maîtrisé)

Installer Python 3.10+, Tesseract avec les données `eng` et Poppler
`pdftoppm`. Vérifier le `PATH` et les permissions des exécutables sous
l’identité du compte qui exécutera le travailleur. Garder chiffrés le volume
système, celui des fichiers temporaires et celui du fichier de pagination.

Définir `VISA_OS_URL` sur l’alias
[VFS Preview](https://newproject-git-feature-vfs-c-72c740-essafaria-travel-s-projects.vercel.app).
Fournir la clé `VFS_CHINA_OCR_HMAC_SECRET` au seul processus Python depuis
le stockage de secrets approuvé du compte. Fournir aussi `VERCEL_OIDC_TOKEN`,
le jeton Preview de courte durée de cette identité.
Les outils natifs reçoivent un environnement filtré sans ces valeurs.
Le travailleur vérifie l’origine avant l’envoi et refuse de suivre les
redirections. Configurer `VFS_CHINA_OCR_TEST_DOCUMENT_ID` avec le même UUID
de passeport fictif côté Vercel et dans le processus local. Les deux branches
Preview exigent l’UUID synthétique épinglé par la route OCR et la valeur
exacte `false` pour `VFS_CHINA_AUTO_DECISION_ENABLED`. Une valeur absente
ou différente bloque la file, le téléchargement et la soumission avant
toute requête en base. Le travailleur s’arrête avant tout
téléchargement si la file contient un document différent ou plusieurs entrées.
Le compteur `recorded` dénombre les nouvelles preuves et `unchanged` les
rejeux sans modification. Une réponse inconnue fait échouer le contrôle.

```sh
python scripts/workers/vfs_china_passport_ocr.py
```

Pour une exécution récurrente approuvée sur Windows, vérifier la disponibilité
du poste, une seule exécution à la fois et la reprise sous le même compte
après redémarrage. Contrôler le nettoyage sur une fixture après réussite,
erreur et arrêt forcé, puis conserver uniquement les compteurs et mesures.

### Synchronisation du projet Gmail existant

1. Depuis le compte Gmail propriétaire de l'alias, ouvrir le [projet existant dans Apps Script](https://script.google.com/home) et sauvegarder une copie locale de son code.
2. Vérifier la présence de `VISA_OS_URL`, du secret HMAC dédié et de Drive API v3. La destination doit être l'alias Preview approuvé dans le script. Vérifier les portées existantes dans **Overview → Project OAuth Scopes**. Après autorisation du propriétaire, conserver ces portées dans `appsscript.json` et y ajouter uniquement `openid`. Le consentement Google doit être effectué sous le compte qui a créé le déclencheur. [Portées Apps Script](https://developers.google.com/apps-script/concepts/scopes) · [Identité du déclencheur](https://developers.google.com/apps-script/guides/triggers/installable#restrictions)
3. Dans Vercel **Settings → Deployment Protection → Trusted Sources → External Services**, une entrée Google dédiée doit épingler l’émetteur, l’audience du client OAuth de ce script (`aud`) et l’identité du créateur du déclencheur (`sub`). Relever les claims auprès du propriétaire dans une session privée. Conserver uniquement la destination **Preview**. Vercel applique cette règle à l'environnement Preview du projet entier, donc l'octroi doit être approuvé pour ce périmètre. [Règles Vercel Trusted Sources](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/trusted-sources#add-another-external-service)
4. Dans **Editor**, remplacer le code par le fichier complet `scripts/integrations/vfs-china-gmail-apps-script.js` et cliquer sur **Save**. Conserver les propriétés, Drive v3 et l'unique déclencheur horaire `runVfsChinaSweep`. Exécuter `runVfsChinaTransportCheck` sous le compte propriétaire. Le journal doit afficher `transport=READY` et HTTP 200. `runVfsChinaPreflight` permet aussi de contrôler les métadonnées et la présence des propriétés. Les deux diagnostics évitent les PDF et la modification des messages.
5. Laisser le déclencheur horaire lancer le balayage. Vérifier dans **Executions** `transport`, `transportHttpStatus`, `processed`, `completed`, `offline`, `review`, `matchedDryRun`, `error` et `cleanupError`. Un refus d'accès ou une configuration indisponible arrête le balayage avant l'ouverture de Gmail. Le registre du dossier reste en lecture seule pour cet expéditeur grâce au marqueur `previewDryRun` inclus dans le corps signé.

Le balayage couvre les messages admissibles de moins de 30 jours et enregistre sa position entre les pages de conversations. `MATCHED_DRY_RUN` compte séparément et redevient éligible après 24 h, `IGNORED_OFFLINE` après 6 h et les états `review`/`error` après 30 min. Un `cleanupError` indique que le propriétaire doit vérifier la suppression du document Google temporaire. La capacité maximale de 24 tentatives par jour inclut les reprises. Le délai de parcours dépend du volume et de l'ordre des résultats Gmail.

### Qualification Preview en lecture seule

- Exécuter `npm test -- tests/vfs-china- tests/vfs-signature.test.ts tests/build-preview-guard.test.ts` sur la branche VFS ou sa branche corrective. Les cas signés utilisent des données fictives et des doublures de base. Vérifier `MATCHED_DRY_RUN` pour les références ALG et numériques, `IGNORED_OFFLINE` et l'absence d'écriture métier ou dans le registre VFS.
- Vérifier `VFS_CHINA_AUTO_DECISION_ENABLED=false` dans la configuration Preview qui s'applique au déploiement testé. Contrôler le SHA, l'ID de déploiement et les statuts GitHub/Vercel avant de qualifier l'alias.
- Depuis une CLI Vercel déjà authentifiée au projet, utiliser `vercel env run -e development -- python scripts/integrations/vfs-china-preview-dry-run.py --readiness-only`. Ce mode vérifie le GET de configuration VFS avec l'identité de projet Vercel. L'identité Google du déclencheur est vérifiée séparément avec `runVfsChinaTransportCheck`.
- Après un diagnostic de transport réussi, exécuter `runVfsChinaMailHmacProbe` dans Apps Script. Le PDF volontairement invalide doit donner `REVIEW_REQUIRED`. Ce résultat confirme que le serveur a reçu et vérifié le POST signé.
- Vérifier en `SELECT` que la fixture synthétique liée correspond à la sonde et que la référence synthétique hors plateforme ne correspond à aucune liaison. Exécuter `runVfsChinaSyntheticAcceptance` depuis Apps Script. Attendre `matched=MATCHED_DRY_RUN`, `offline=IGNORED_OFFLINE` et `status=PASSED`. Les deux POST utilisent la clé de script en mémoire, des PDF de test et aucun accès à Gmail ou à Drive.
- Contrôler les compteurs anonymes du schéma `visa_os_preview` par `SELECT`. Comparer le statut de la fixture Preview et la visibilité de la référence si des sessions Staff et Agence de test sont disponibles. Les builds des deux branches VFS ignorent migrations et seed.

### Limites non levées par le code

- **Le travailleur OCR doit être installé et exécuté** sur une machine
  contrôlée. Vercel ne fournit pas Tesseract/Poppler en permanence.
- **L'Apps Script doit être installé et autorisé** par le propriétaire Gmail.
- **L'identité de service doit être créée** sans réutiliser les identifiants
  d'un membre du Staff.
- Le code compilé Preview ne vaut pas un test complet de documents réels.
- Un dossier déjà traité ne doit jamais recevoir une nouvelle décision
  sans procédure de réconciliation Staff.
- Production reste sur la version en service tant que ces prérequis ne sont
  pas validés; flags false ou absents par défaut.

## Observations historiques (novembre 2026)

- Les compilations Next.js/TypeScript Vercel du code sont READY.
- Les migrations 0036 à 0039 existent dans le schéma **visa_os_preview**,
  pas dans le schéma Production **visa_os**.
- Le PDF VFS réel fourni a été contrôlé en lecture seule : ses champs
  Certificate No., Application Form No. et Passport No. ont chacun un
  résultat unique avec les expressions prévues, sans OCR du certificat.
- Les essais d'acceptation avec une session Staff, le moteur Tesseract sur
  les passeports des agences, et la réception Gmail en condition réelle
  restent à effectuer. Ne pas annoncer le service comme actif.
