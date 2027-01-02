/* All business state, user input, files and data-* attributes stay untouched. */
(function(){
 const words=new Map(),saved=new WeakMap();
 let lang='fr';
 function extend(src){
  for(const row of (src||'').trim().split('\n')){
   const [fr,en,ar]=row.split('|').map(s=>s.trim());
   if(fr&&en&&ar)words.set(fr,[en,ar])
  }
 }
 extend(`
Accueil|Home|الرئيسية
Dossiers|Cases|الملفات
Liste des dossiers|Case list|قائمة الملفات
Trier les dossiers|Sort cases|ترتيب الملفات
Voyageurs|Travellers|المسافرون
Messages|Messages|الرسائل
Plus|More|المزيد
Notifications|Notifications|الإشعارات
Accueil ESSAFARIA Visa OS|ESSAFARIA Visa OS home|الصفحة الرئيسية
Mon compte|My account|حسابي
Recherche globale|Global search|بحث شامل
Rechercher · Ctrl + K|Search · Ctrl + K|بحث · Ctrl + K
Nouvelle demande|New application|طلب جديد
Où part votre voyageur ?|Where is your traveller going?|ما وجهة المسافر؟
Mon suivi|My activity|متابعة طلباتي
Autre pays|Other countries|دول أخرى
Reprendre la demande|Resume application|متابعة الطلب
Actions de votre agence|Agency actions|مهام الوكالة
Pièces à compléter|Documents needed|وثائق مطلوبة
Compléter|Complete|استكمال
Visa disponible|Visa available|التأشيرة جاهزة
Télécharger|Download|تنزيل
Dossiers en cours|Active cases|الملفات الجارية
Rechercher un dossier|Search cases|البحث عن ملف
Tous les dossiers|All cases|كل الملفات
Voyageur|Traveller|المسافر
Destination|Destination|الوجهة
Étape actuelle|Current stage|المرحلة الحالية
Qui intervient ?|Handled by|الجهة المسؤولة
Mis à jour|Updated|آخر تحديث
Hier|Yesterday|أمس
Aujourd’hui|Today|اليوم
Avant-hier|Two days ago|أول أمس
Pièces en vérification|Document review|مراجعة الوثائق
En traitement|In progress|قيد المعالجة
Demande reçue|Application received|تم استلام الطلب
ESSAFARIA a reçu votre demande et va vérifier les pièces.|ESSAFARIA received your application and will check the documents.|استلمت ESSAFARIA طلبكم وستراجع الوثائق.
En préparation|In preparation|قيد التحضير
Nous vérifions vos documents et préparons votre demande.|We’re checking your documents and preparing your application.|نراجع وثائقكم ونحضّر طلبكم.
Nouvelles pièces reçues. Nous reprenons la vérification.|We received the new documents and will check them now.|استلمنا الوثائق الجديدة ونستأنف مراجعتها.
Demande déposée|Application filed|تم إيداع الطلب
Nous attendons la décision du service compétent.|We’re waiting for the visa authority’s decision.|ننتظر قرار الجهة المختصة.
Préparation|Preparation|التحضير
Dépôt|Filing|الإيداع
Téléchargez le visa pour le remettre au voyageur.|Download the visa and give it to the traveller.|حمّلوا التأشيرة لتسليمها للمسافر.
Demande refusée|Application refused|رُفض الطلب
Statut mis à jour|Status updated|آخر تحديث للحالة
Date d’envoi|Date sent|تاريخ الإرسال
Délai dépassé|Overdue|تجاوز المدة
Délai indicatif dépassé|Estimated processing time exceeded|انقضت المدة المتوقعة
Envoyé à l’ambassade|Sent to embassy|أرسل إلى السفارة
Service des visas|Visa service|مصلحة التأشيرات
Ambassade|Embassy|السفارة
Dernier dossier|Last case|آخر ملف
À compléter|Action required|مطلوب استكمال
Messages non lus|Unread messages|الرسائل غير المقروءة
Décisions récentes|Recent decisions|القرارات الأخيرة
Documents|Documents|الوثائق
Actualités visas|Visa updates|مستجدات التأشيرات
Portefeuille|Wallet|المحفظة
Assistance|Support|الدعم
Panorama 03|Panorama 03|بانوراما 03
Mon portefeuille|My wallet|محفظتي
Recharger|Top up|تعبئة
Coordonnées bancaires|Bank details|المعلومات البنكية
Profil de l’agence|Agency profile|ملف الوكالة
Préférences|Preferences|التفضيلات
Se déconnecter|Sign out|تسجيل الخروج
Langue|Language|اللغة
Langue du portail|Portal language|لغة البوابة
Choisir une langue|Choose a language|اختر اللغة
Langue de l’interface|Interface language|لغة الواجهة
Choisissez votre langue|Choose your language|اختر لغتك
Changer de langue|Change language|تغيير اللغة
Pays ou type de visa|Country or visa type|الدولة أو نوع التأشيرة
Aucune destination trouvée.|No destination found.|لم نعثر على وجهة.
Pièces et documents|Files and documents|الملفات والوثائق
Reprendre un dossier|Resume a case|متابعة ملف
Recherche rapide|Quick search|بحث سريع
Dossier, passeport, action ou pays|Case, passport, action or country|ملف أو جواز أو إجراء أو دولة
Aucun résultat.|No results.|لا توجد نتائج.
Nouveau solde|New balance|الرصيد الجديد
Ouvrir le dossier|Open case|فتح الملف
Autre voyageur, même visa|Another traveller, same visa|مسافر آخر بنفس التأشيرة
Sans valeur officielle|Not an official document|وثيقة غير رسمية
Choisir le pays|Choose country|اختر البلد
Pays ou visa|Country or visa|الدولة أو التأشيرة
Programmes|Programmes|البرامج
Délais|Timeframes|الآجال
Tarifs|Fees|الأسعار
Informations|Information|المعلومات
Toutes|All|الكل
Afficher l’annonce|Show announcement|إظهار الإعلان
Masquer l’annonce|Hide announcement|إخفاء الإعلان
Une demande pour toute la famille|One application for the family|طلب واحد لجميع أفراد العائلة
Réunissez de deux à cinq voyageurs pour la même formule.|Group two to five travellers on the same visa option.|اجمع من مسافرين إلى خمسة في طلب واحد.
Première demande pour un mineur|First application for a minor|أول طلب لقاصر
Renouvellement avec invitation|Renewal with invitation|تجديد بدعوة
Tarif de la formule express|Express processing fee|سعر المعالجة السريعة
Nouvelle destination au catalogue|New destination in the catalogue|وجهة جديدة في القائمة
Entrées multiples|Multiple entries|دخول متعدد
Voir la formule|View option|عرض التفاصيل
Sélectionner|Select|تحديد
Terminer|Done|إنهاء
Nom, passeport ou référence|Name, passport or reference|الاسم أو الجواز أو المرجع
Tous les statuts|All statuses|كل الحالات
Période|Date range|الفترة
Filtres|Filters|تصفية
Filtres avancés|More filters|تصفية متقدمة
Effacer les filtres|Clear filters|مسح الفلاتر
Effacer la recherche|Clear search|مسح البحث
Priorité|Priority|الأولوية
Plus récents|Most recent|الأحدث
Nom du voyageur|Traveller name|اسم المسافر
Dossier|Case|ملف
Dossiers clos|Closed cases|الملفات المغلقة
En cours|In progress|قيد المعالجة
Annulations en attente|Pending cancellations|طلبات الإلغاء المعلقة
Sans activité depuis 7 jours|Inactive for 7 days|دون نشاط منذ 7 أيام
Décisions|Decisions|القرارات
Annulation en attente|Cancellation pending|الإلغاء قيد الدراسة
Approuvé|Approved|تمت الموافقة
Refusé|Refused|مرفوض
Annulé|Cancelled|ملغى
Brouillon|Draft|مسودة
Date de dépôt|Filing date|تاريخ الإيداع
Dernière activité|Last activity|آخر نشاط
Votre agence|Your agency|وكالتك
Le dossier est arrivé chez ESSAFARIA|ESSAFARIA received the application|استلمت السفارية الطلب
La vérification des pièces est la prochaine étape.|Document review is next.|الخطوة التالية هي مراجعة الوثائق.
ESSAFARIA vérifie les pièces|ESSAFARIA is reviewing the documents|تراجع السفارية الوثائق
Vous serez averti si un document doit être remplacé.|We’ll let you know if a document needs replacing.|سنبلغك إذا وجب استبدال أي وثيقة.
La demande est en traitement|Application in progress|الطلب قيد المعالجة
Les pièces ont été vérifiées. Vous serez averti de la décision.|Documents reviewed. We’ll notify you of the decision.|تمت مراجعة الوثائق. سنبلغك بالقرار.
Le visa est prêt à être téléchargé|Your visa is ready to download|التأشيرة جاهزة للتنزيل
Récupérez le document pour le remettre au voyageur.|Download a copy for your traveller.|نزّل الوثيقة لتسليمها للمسافر.
Votre demande est en préparation|Application in preparation|الطلب قيد التحضير
Dossier déposé à l’ambassade|Filed with the embassy|أودع الملف لدى السفارة
Vous serez averti dès réception de la décision.|We’ll notify you once a decision is received.|سنبلغك بمجرد استلام القرار.
Visa approuvé|Visa approved|تمت الموافقة على التأشيرة
ESSAFARIA vous avertira dès que le fichier sera disponible.|ESSAFARIA will notify you when the file is available.|ستبلغك السفارية فور توفر الملف.
La demande a été refusée|Application refused|تم رفض الطلب
Consultez la décision jointe au dossier.|See the attached decision.|راجع القرار المرفق بالملف.
Dossier annulé|Case cancelled|تم إلغاء الملف
Consultez l’historique de la demande d’annulation.|See the cancellation history.|راجع سجل طلب الإلغاء.
2 pièces à compléter|2 documents needed|وثيقتان مطلوبتان
Passeport et invitation demandés par ESSAFARIA.|ESSAFARIA needs the passport and invitation.|تطلب السفارية جواز السفر والدعوة.
Passeport à remplacer|Replace passport|استبدال جواز السفر
Invitation à ajouter|Add invitation|إرفاق الدعوة
Billet d’avion à remplacer|Replace ticket|استبدال تذكرة السفر
Nouvelles pièces reçues|New files received|تم استلام الوثائق الجديدة
L’équipe ESSAFARIA reprend la vérification.|ESSAFARIA is resuming the review.|يستأنف فريق السفارية المراجعة.
Réception|Received|استلام
Vérification|Review|مراجعة
Traitement|Processing|معالجة
Décision|Decision|القرار
Voir le visa|View visa|عرض التأشيرة
Voir la décision|View decision|عرض القرار
Reprendre|Resume|متابعة
Suivi|Track|متابعة
Historique|History|السجل
Transaction|Transaction|المعاملة
Montant|Amount|المبلغ
Écrire à ESSAFARIA|Message ESSAFARIA|مراسلة الفريق
Pièces jointes|Attachments|المرفقات
Versions précédentes|Prior versions|الإصدارات السابقة
Copier la référence|Copy reference|نسخ المرجع
Fiche du voyageur|Traveller profile|ملف المسافر
Historique du dossier|Case history|سجل الملف
Voir les pièces|View files|عرض الوثائق
Voir la transaction|View transaction|عرض المعاملة
Télécharger la décision|Download decision|تنزيل القرار
Compléter le dossier|Complete case|استكمال الملف
Demander l’annulation|Request cancellation|طلب الإلغاء
Suivi de l’annulation|Cancellation status|متابعة الإلغاء
Durée finale|Total duration|المدة النهائية
Temps écoulé|Elapsed time|الوقت المنقضي
Délai indicatif|Estimated time|المدة المتوقعة
Moins d’un jour|Less than a day|أقل من يوم
Référence VFS Chine|China VFS reference|مرجع VFS الصين
Transaction du dossier|Case transaction|معاملة الملف
Tarif du dossier|Case fee|سعر الملف
Remise agence|Agency discount|خصم الوكالة
Solde avant débit|Balance before charge|الرصيد قبل الخصم
Débit|Charge|خصم
Solde après débit|Balance after charge|الرصيد بعد الخصم
Remboursement|Refund|استرداد المبلغ
Montant net payé|Net paid|صافي المبلغ المدفوع
Ouvrir le portefeuille|Open wallet|فتح المحفظة
Informations du voyageur|Traveller details|بيانات المسافر
Naissance|Birth date|تاريخ الميلاد
Expiration|Expiry|انتهاء الصلاحية
Départ envisagé|Planned departure|المغادرة المتوقعة
Non renseignée|Not provided|غير محدد
Non renseigné|Not provided|غير محدد
Notes|Notes|ملاحظات
Demande du|Requested on|تاريخ الطلب
Motif|Reason|السبب
Décision d’ESSAFARIA|Team decision|قرار الفريق
En attente|Pending|قيد الانتظار
Acceptée|Accepted|مقبولة
Refusée|Refused|مرفوضة
En attente de décision|Awaiting decision|بانتظار القرار
Confirmer la demande d’annulation|Confirm cancellation request|تأكيد طلب الإلغاء
Conserver le dossier|Keep case|الاحتفاظ بالملف
Ex. Le voyage est reporté|E.g. The trip is postponed|مثال، تأجل السفر
Indiquez le motif de la demande.|Provide a reason.|أدخل سبب الطلب.
Pièces demandées|Documents needed|الوثائق المطلوبة
Message de l’équipe ESSAFARIA|Message from ESSAFARIA|رسالة من فريق السفارية
Passer au dossier suivant à compléter|Go to next incomplete case|الانتقال إلى الملف التالي للاستكمال
Transmettre les pièces|Submit documents|إرسال الوثائق
Les quatre bords de la page doivent être visibles.|Show all four edges of the page.|يجب إظهار أطراف الصفحة الأربعة.
Ajoutez la lettre de votre hôte en Chine.|Add the letter from your host in China.|أرفق رسالة من مضيفك في الصين.
Le billet doit indiquer le numéro du vol confirmé.|The confirmed flight number must appear on the ticket.|يجب أن يظهر رقم الرحلة المؤكدة على التذكرة.
Réinitialiser|Reset|إعادة ضبط
Appliquer|Apply|تطبيق
Annuler|Cancel|إلغاء
Toute la page|Select page|تحديد الصفحة
Décocher la page|Deselect page|إلغاء تحديد الصفحة
Fichier, voyageur ou référence|File, traveller or reference|ملف أو مسافر أو مرجع
Tous les états|All states|كل الحالات
État|Status|الحالة
Date|Date|التاريخ
Format|Format|الصيغة
Reçue|Received|مستلمة
Archivée|Archived|مؤرشفة
À remplacer|Replace|للاستبدال
Vue du dossier|Case view|عرض الملف
Aucun dossier trouvé|No cases found|لم نعثر على ملفات
Essayez un autre nom ou élargissez la recherche.|Try a different name or broaden your search.|جرّب اسما آخر أو وسع البحث.
Aucun document trouvé|No documents found|لم نعثر على وثائق
`);
 extend(`
Chine|China|الصين
Égypte|Egypt|مصر
Indonésie|Indonesia|إندونيسيا
Qatar|Qatar|قطر
Turquie|Türkiye|تركيا
Algérie|Algeria|الجزائر
Afrique du Sud|South Africa|جنوب إفريقيا
Vietnam|Vietnam|فيتنام
Liban|Lebanon|لبنان
Bénin|Benin|بنين
Thaïlande|Thailand|تايلاند
Tanzanie|Tanzania|تنزانيا
Arménie|Armenia|أرمينيا
Azerbaïdjan|Azerbaijan|أذربيجان
Bhoutan|Bhutan|بوتان
Éthiopie|Ethiopia|إثيوبيا
Ghana|Ghana|غانا
Jordanie|Jordan|الأردن
Cambodge|Cambodia|كمبوديا
Sri Lanka|Sri Lanka|سريلانكا
Ouganda|Uganda|أوغندا
Ouzbékistan|Uzbekistan|أوزبكستان
Djibouti|Djibouti|جيبوتي
Madagascar|Madagascar|مدغشقر
Oman|Oman|عمان
France|France|فرنسا
Maroc|Morocco|المغرب
Tunisie|Tunisia|تونس
Émirats arabes unis|United Arab Emirates|الإمارات العربية المتحدة
Passeport|Passport|جواز السفر
Photo d’identité|ID photo|الصورة الشخصية
Casier judiciaire|Criminal record|صحيفة السوابق العدلية
Attestation de travail ou registre de commerce|Employment certificate or trade register|شهادة عمل أو سجل تجاري
Relevé bancaire|Bank statement|كشف حساب بنكي
Justificatif d’activité|Proof of employment|إثبات العمل
Billet d’avion|Flight ticket|تذكرة الطائرة
Réservation|Booking|حجز
Visa précédent|Previous visa|التأشيرة السابقة
Invitation|Invitation|دعوة
Document|Document|وثيقة
Décision de refus|Refusal letter|قرار الرفض
Casier judiciaire du garant|Sponsor’s criminal record|صحيفة السوابق العدلية للضامن
Attestation de travail ou registre du commerce du garant|Sponsor's employment certificate or trade register|شهادة عمل أو سجل تجاري للضامن
Relevé bancaire du garant|Sponsor’s bank statement|كشف حساب الضامن
Prise en charge du garant légalisée à l’APC|Sponsor letter certified by the town hall|تعهد بالتكفل مصادق عليه في البلدية
Fiche familiale|Family certificate|شهادة عائلية
Extrait de naissance|Birth certificate|شهادة الميلاد
Certificat de scolarité (si scolarisé)|School certificate (if enrolled)|شهادة مدرسية للطالب
Passeport ou CNI du père|Father’s passport or ID|جواز سفر الأب أو بطاقة هويته
Passeport ou CNI de la mère|Mother’s passport or ID|جواز سفر الأم أو بطاقة هويتها
Autorisation parentale de dépôt de visa légalisée à l’APC|Certified parental consent for visa filing|ترخيص أبوي لإيداع الطلب مصادق عليه في البلدية
Scan des anciens visas|Scanned previous visas|نسخ التأشيرات السابقة
Scan du billet d'avion confirmé|Confirmed flight ticket scan|نسخة تذكرة الطيران المؤكدة
Passeports groupés (tous les voyageurs)|Group passports (all travellers)|جوازات سفر جميع المسافرين
Preuve d'envoi du dossier physique|Proof of mailing the documents|إثبات إرسال الملف الورقي
Telex ou billet d'avion|Telex or flight ticket|تلكس أو تذكرة طيران
Fiche de résidence|Proof of residence|شهادة إقامة
3 dernières fiches de paie|Last 3 payslips|آخر 3 كشوف للراتب
Photo d’identité OACI|ICAO ID photo|صورة وفق معايير الطيران المدني الدولي
Visa ou titre de séjour justificatif|Supporting visa or residence permit|تأشيرة أو تصريح إقامة داعم
Première demande|First application|طلب أول
Première demande — Mineur|First application — Minor|طلب أول لقاصر
Renouvellement (invitation officielle)|Renewal (official invitation)|تجديد بدعوة رسمية
Lettre de garantie électronique|Electronic guarantee letter|خطاب ضمان إلكتروني
Visa Sticker Express (30J/90J)|Express sticker visa (30D/90D)|تأشيرة ملصقة سريعة (30 / 90 يوماً)
Visa Sticker Multiple (5 ans)|Multiple-entry sticker visa (5 years)|تأشيرة متعددة الدخول (5 سنوات)
Visa Sticker Multiple (6 mois)|Multiple-entry sticker visa (6 months)|تأشيرة متعددة الدخول (6 أشهر)
Visa Sticker Ordinaire (30J/90J)|Standard sticker visa (30D/90D)|تأشيرة ملصقة عادية (30 / 90 يوماً)
Visa Sticker Super Express (30J/90J)|Super express sticker visa (30D/90D)|تأشيرة ملصقة مستعجلة (30 / 90 يوماً)
Visa Sticker|Sticker visa|تأشيرة ملصقة
Visa Ghana|Ghana visa|تأشيرة غانا
Visa électronique|Electronic visa|تأشيرة إلكترونية
Visa touristique|Tourist visa|تأشيرة سياحية
Sticker|Sticker|ملصقة
Sponsorisé|Sponsored|بكفالة
Garantie|Guarantee|ضمان
Électronique|Electronic|إلكترونية
Formule|Visa option|النوع
formule|option|نوع
formules|options|أنواع
Dès|From|ابتداء من
1 jour ouvré|1 business day|يوم عمل واحد
jour ouvré|business day|يوم عمل
jours ouvrés|business days|أيام عمل
jour|day|يوم
jours|days|أيام
dossiers|cases|ملفات
dossier|case|ملف
voyageurs|travellers|مسافرين
Dernier choix|Last choice|الاختيار الأخير
Choisir|Select|اختيار
Aucune formule ne correspond à ces filtres.|No matching visa options.|لا توجد تأشيرات مطابقة.
Comparer|Compare|مقارنة
Rechercher une formule|Find a visa option|ابحث عن نوع التأشيرة
Catégorie|Category|الفئة
Toutes les catégories|All categories|كل الفئات
Trier les formules|Sort visa options|ترتيب التأشيرات
Trier par|Sort by|ترتيب حسب
Prix croissant|Lowest price|السعر الأقل
Plus rapide|Fastest|الأسرع
Facultatif|Optional|اختياري
Conditions|Terms|الشروط
Comparer les formules|Compare options|مقارنة الأنواع
Conditions et pièces|Terms and documents|الشروط والوثائق
Choisir cette formule|Select this option|اختيار هذا النوع
Identité du voyageur|Traveller identity|هوية المسافر
Infos du voyageur|Traveller details|بيانات المسافر
Nouveau voyageur|New traveller|مسافر جديد
Nom complet|Full name|الاسم الكامل
Nom et prénom|Full name|اللقب والاسم
Nationalité|Nationality|الجنسية
Numéro du passeport|Passport number|رقم جواز السفر
Expiration du passeport|Passport expiry|انتهاء جواز السفر
Choisir une date|Choose a date|اختر تاريخاً
Note pour ESSAFARIA|Note for ESSAFARIA|ملاحظة إلى ESSAFARIA
Utiliser pour cette demande|Use for this application|استخدام لهذا الطلب
Compléter la fiche|Complete traveller profile|استكمال ملف المسافر
Vérifier la fiche|Review traveller profile|مراجعة ملف المسافر
Numéro de passeport|Passport number|رقم جواز السفر
Ces informations seront enregistrées dans la fiche du voyageur et utilisées pour cette demande.|These details will be saved in the traveller’s profile and used for this application.|ستُحفظ هذه المعلومات في ملف المسافر وتُستخدم في هذا الطلب.
Enregistrer et continuer|Save and continue|حفظ ومتابعة
Revenir au formulaire|Back to the form|العودة إلى الاستمارة
Fiche voyageur complétée.|Traveller profile completed.|تم استكمال ملف المسافر.
Actualiser la fiche|Refresh profile|تحديث الملف
La fiche a changé. Actualisez-la puis vérifiez les pièces avant de renvoyer la demande.|The profile has changed. Refresh it and review the documents before submitting again.|تغيّرت بيانات المسافر. حدّث الملف ثم راجع الوثائق قبل إعادة إرسال الطلب.
Fiche actualisée. Vérifiez les pièces avant l’envoi.|Profile refreshed. Check the documents before submitting.|تم تحديث الملف. راجع الوثائق قبل الإرسال.
Ce passeport figure déjà dans une autre fiche. Vérifiez le numéro ou sélectionnez la fiche existante.|This passport is already linked to another profile. Check the number or select the existing profile.|جواز السفر هذا مرتبط بملف آخر. تحقّق من الرقم أو اختر الملف الموجود.
Vérifiez le voyageur sélectionné.|Check the selected traveller.|تحقّق من المسافر المحدد.
Modifiez le nom dans la fiche voyageur.|Edit the name in the traveller’s profile.|عدّل الاسم في ملف المسافر.
Modifiez la nationalité dans la fiche voyageur.|Edit the nationality in the traveller’s profile.|عدّل الجنسية في ملف المسافر.
Modifiez la date déjà enregistrée dans la fiche voyageur.|Edit the saved expiry date in the traveller’s profile.|عدّل تاريخ الانتهاء المحفوظ في ملف المسافر.
Rechercher un voyageur|Find a traveller|البحث عن مسافر
Déjà sélectionné|Already selected|محدد مسبقا
Passeport valide|Valid passport|جواز صالح
Aucun voyageur trouvé.|No travellers found.|لم نعثر على مسافر.
Choisir un voyageur|Select a traveller|اختيار مسافر
Vos voyageurs|Your travellers|المسافرون
Nom ou passeport|Name or passport|الاسم أو جواز السفر
Autre voyageur|Another traveller|مسافر آخر
Autre|Other|آخر
Expire le|Expires|ينتهي في
Expiration manquante|Expiry missing|تاريخ الانتهاء غير متوفر
Compléter le passeport|Enter passport details|استكمال الجواز
Infos et note|Details and note|التفاصيل والملاحظة
Ajouter un voyageur|Add traveller|إضافة مسافر
Mes groupes|My groups|مجموعاتي
Retirer ce voyageur|Remove traveller|إزالة المسافر
Équipe Alger|Algiers team|فريق الجزائر
Listes de voyageurs|Traveller lists|قوائم المسافرين
Chargez une liste pour remplacer les voyageurs de cette demande. Leurs pièces restent à ajouter.|Load a list to replace these travellers, then add their documents.|استخدم قائمة لاستبدال المسافرين الحاليين ثم أضف وثائقهم.
Renommer|Rename|إعادة تسمية
Supprimer|Delete|حذف
Enregistrer ce groupe|Save this group|حفظ المجموعة
Nom de la liste|List name|اسم القائمة
Enregistrer les voyageurs|Save travellers|حفظ المسافرين
Ce voyageur ou son passeport est déjà dans le groupe.|This traveller or passport is already in the group.|أضيف المسافر أو جوازه إلى المجموعة مسبقا.
Départ serré, délai estimé de|Tight departure, estimated time|موعد قريب، المدة المتوقعة
Marge estimée de|Estimated buffer of|هامش متوقع
Hors vendredi et samedi, jours fériés non déduits.|Excludes Fridays and Saturdays. Public holidays included.|باستثناء الجمعة والسبت، وتشمل أيام العطل الرسمية.
Récapitulatif|Summary|الملخص
Votre demande|Your application|طلبك
Départ le|Departure|المغادرة في
Départ|Departure|المغادرة
Solde disponible|Available balance|الرصيد المتاح
Montant manquant|Shortfall|المبلغ الناقص
Solde après envoi|Balance after submission|الرصيد بعد الإرسال
Total|Total|المجموع
Voir le portefeuille|View wallet|عرض المحفظة
Aucun envoi ni débit réel.|No actual transfer or charge.|لا إرسال أو خصم فعلي.
Variation de prix|Price change|تغير السعر
Interruption|Interruption|انقطاع
Dossier similaire|Similar case|ملف مشابه
Reprendre plus tard|Resume later|متابعة لاحقا
Ajouté|Added|تمت الإضافة
Pièces|Documents|الوثائق
Gérer|Manage|إدارة
Réutiliser|Reuse|إعادة استخدام
Ajouter|Add|إضافة
Importer|Import|استيراد
Ajoutées|Added|تمت الإضافة
Tout ajouter|Add all|إضافة الكل
Changer|Change|تغيير
Individuel|Individual|فردي
Groupe|Group|مجموعة
Pièces du dossier|Case documents|وثائق الملف
Depuis le coffre|From vault|من الخزنة
Fichier local|Local file|ملف محلي
Pièce commune|Shared document|وثيقة مشتركة
Aperçu|Preview|معاينة
Remplacer|Replace|استبدال
Retirer|Remove|إزالة
Importer depuis cet appareil|Import from device|استيراد من الجهاز
Utiliser|Use|استخدام
Copier pour le groupe|Copy to group|نسخ للمجموعة
La pièce commune sera ajoutée aux voyageurs sans fichier dans cette rubrique.|We’ll add this document for travellers missing it.|ستضاف الوثيقة المشتركة لمن لم يرفقها بعد.
Terminé|Done|تم
Aperçu de la pièce|Document preview|معاينة الوثيقة
Image locale.|Local image.|صورة محلية.
Réduire|Zoom out|تصغير
Agrandir|Zoom in|تكبير
Retour|Back|رجوع
Remplacer un fichier|Replace file|استبدال ملف
Importer des pièces|Import documents|استيراد الوثائق
Ajouter des fichiers|Add files|إضافة ملفات
Glissez ou choisissez|Drop or select files|اسحب الملفات أو اخترها
Retirer du lot|Remove from batch|إزالة من الدفعة
Affecter|Assign|تخصيص
Confirmer le remplacement|Confirm replacement|تأكيد الاستبدال
Ajouter au dossier|Add to case|إضافة إلى الملف
Au prochain envoi|Next submission|الإرسال التالي
Envoi habituel|Standard submission|إرسال عادي
Tarif modifié de 500 DZD|Price change of 500 DZD|تغير السعر بمقدار 500 دج
Envoi interrompu|Interrupted submission|إرسال متوقف
Vérifier le voyageur|Check traveller|تحقق من المسافر
Un dossier similaire existe|Similar case found|يوجد ملف مشابه
Consulter le dossier|View case|عرض الملف
Créer une autre demande|Create another application|إنشاء طلب آخر
Revoir la demande|Review application|مراجعة الطلب
Le tarif a changé|Price changed|تغير السعر
Actualiser le montant|Update amount|تحديث المبلغ
Votre demande est conservée|Application saved|تم حفظ الطلب
Réessayer sans double débit|Retry without double charge|أعد المحاولة دون خصم مزدوج
Date de départ|Departure date|تاريخ المغادرة
Revenir à une demande individuelle|Switch to individual application|العودة لطلب فردي
Les autres voyageurs et leurs fichiers seront retirés de cette demande.|Other travellers and their files will be removed.|سيتم حذف المسافرين الآخرين وملفاتهم من هذا الطلب.
Conserver ce voyageur|Keep traveller|الاحتفاظ بهذا المسافر
Enregistrer le nom|Save name|حفظ الاسم
Brouillon conservé dans cet onglet|Draft saved in this tab|المسودة محفوظة في هذا التبويب
Sélectionnez un voyageur.|Select a traveller.|اختر مسافرا.
Complétez le passeport.|Complete the passport details.|أكمل بيانات جواز السفر.
Solde insuffisant pour cette formule.|Insufficient funds for this visa option.|الرصيد غير كاف لهذا النوع.
Un passeport distinct par voyageur est requis.|Each traveller needs a different passport.|يلزم جواز مستقل لكل مسافر.
Indiquez le nom complet.|Enter full name.|أدخل الاسم الكامل.
Choisissez une nationalité.|Choose a nationality.|اختر الجنسية.
Passeport obligatoire pour un groupe.|A passport is required for groups.|جواز السفر مطلوب للمجموعة.
Numéro de passeport invalide.|Invalid passport number.|رقم جواز السفر غير صالح.
Indiquez la date d’expiration du passeport.|Enter passport expiry.|أدخل تاريخ انتهاء الجواز.
Appliquer la période à|Apply range to|تطبيق الفترة على
Affichage|Display|العرض
Standard|Standard|عادي
Compact|Compact|مضغوط
La vue se combine avec le statut, le pays et la période choisis dans la liste.|This view also uses the selected status, country and date range.|يراعي هذا العرض الحالة والبلد والفترة المحددة.
Effacer tous les filtres|Clear all filters|مسح كل الفلاتر
Effacer|Clear|مسح
Fermer|Close|إغلاق
Aujourd’hui|Today|اليوم
`);
 extend(`
Tous|All|الكل
Récents|Recent|الأحدث
Nom|Name|الاسم
Message non lu|Unread message|رسالة غير مقروءة
Messages non lus|Unread messages|الرسائل غير المقروءة
Nouveau message|New message|رسالة جديدة
Non lus|Unread|غير مقروءة
À répondre|Needs reply|بانتظار الرد
Brouillons|Drafts|المسودات
Voyageur, référence ou message|Traveller, reference or message|مسافر أو مرجع أو رسالة
Nouvelle conversation|New conversation|محادثة جديدة
Aucune conversation pour cette vue.|No conversations here.|لا توجد محادثات هنا.
Toutes les conversations|All conversations|كل المحادثات
Suivant|Next|التالي
Écrivez le premier message de ce dossier.|Write the first message for this case.|اكتب أول رسالة لهذا الملف.
Écrire à ESSAFARIA…|Write to ESSAFARIA…|اكتب للسفارية…
Réponses rapides|Quick replies|ردود سريعة
Effacer le brouillon|Clear draft|مسح المسودة
Envoyer|Send|إرسال
Brouillon enregistré|Draft saved|تم حفظ المسودة
Ctrl + Entrée|Ctrl + Enter|Ctrl + Enter
Choisir un dossier|Select a case|اختر ملفاً
Nom ou référence|Name or reference|الاسم أو المرجع
Aucun dossier.|No cases.|لا توجد ملفات.
Suivi du dossier|Case update|متابعة الملف
Document remplacé|Document replaced|تم استبدال الوثيقة
Actualités|Updates|المستجدات
Toutes les notifications|All notifications|كل الإشعارات
Tout marquer comme lu|Mark all as read|تحديد الكل كمقروء
Chercher une notification|Search notifications|البحث عن إشعار
Son activé|Sound on|الصوت مفعل
Son coupé|Sound off|الصوت متوقف
Non lues|Unread|غير مقروءة
Agence|Agency|الوكالة
Marquer comme non lue|Mark as unread|تحديد كغير مقروء
Marquer comme lue|Mark as read|تحديد كمقروء
Aucune notification dans cette vue.|No notifications here.|لا توجد إشعارات هنا.
Effacer le brouillon ?|Clear draft?|مسح المسودة؟
Conserver|Keep|الاحتفاظ
La vérification suit son cours.|Review in progress.|المراجعة مستمرة.
Nous avons bien reçu le dossier de Maya.|We've received Maya's application.|استلمنا ملف مايا.
Merci. Peut-on recevoir le détail des pièces à fournir ici ?|Thanks. Can you send the document list here?|شكرا. هل يمكنكم إرسال قائمة الوثائق المطلوبة هنا؟
Oui. Merci de remplacer la copie du passeport et de joindre la lettre d’invitation. Vous trouverez les deux demandes dans le dossier.|Yes. Please replace the passport copy and attach the invitation letter. Both requests are in the case.|نعم، يرجى استبدال نسخة جواز السفر وإرفاق رسالة الدعوة. ستجد الطلبين في الملف.
Le visa est disponible dans le dossier. Vous pouvez télécharger le document pour le voyageur.|The visa is available in the case. You can download it for the traveller.|التأشيرة جاهزة في الملف. يمكنك تنزيلها للمسافر.
Bonjour, les deux pièces ont-elles bien été reçues ?|Hello, have you received both documents?|مرحباً، هل استلمتم الوثيقتين؟
Oui, les deux pièces ont été reçues. Notre équipe les vérifie.|Yes, we received both documents. Our team is reviewing them.|نعم، استلمنا الوثيقتين. يراجعهما فريقنا الآن.
Merci pour la mise à jour.|Thanks for the update.|شكرا على المستجدات.
Le dossier a été transmis à l’ambassade. La référence de suivi est disponible dans son historique.|The file went to the embassy. The tracking reference is in the case history.|أرسل الملف إلى السفارة. مرجع المتابعة متوفر في السجل.
La décision est disponible en téléchargement.|The decision is ready to download.|القرار متاح للتنزيل.
Deux pièces à compléter|Two documents needed|وثيقتان مطلوبتان
Passeport et invitation demandés par ESSAFARIA.|The team needs the passport and invitation.|يطلب الفريق جواز السفر والدعوة.
Vérification des pièces|Document review|مراجعة الوثائق
Le dossier a été reçu et passe en vérification.|Application received and under review.|تم استلام الملف وهو قيد المراجعة.
Visa pour un mineur|Visa for a minor|تأشيرة لقاصر
Consulter les conditions de la formule.|Review the visa terms.|راجع شروط التأشيرة.
Recharge créditée|Wallet credited|تمت التعبئة
Confirmation du crédit du portefeuille de votre agence.|Your agency wallet was credited.|تمت تعبئة محفظة الوكالة.
Passeport à renouveler|Passport renewal due|جواز سفر يحتاج للتجديد
L’échéance approche.|Expiry is approaching.|يقترب تاريخ الانتهاء.
Bonjour, pouvez-vous me préciser où en est ce dossier ? Merci.|Hello, could you update me on this case? Thank you.|مرحباً، هل يمكنني معرفة حالة الملف؟ شكراً.
Bonjour, la pièce demandée vient d’être remplacée. Pourriez-vous confirmer sa réception ?|Hello, I just replaced the requested document. Could you confirm receipt?|مرحباً، استبدلت الوثيقة المطلوبة. هل يمكنكم تأكيد استلامها؟
Bonjour, quel est le délai indicatif pour cette demande ?|Hello, what is the estimated processing time for this application?|مرحباً، ما المدة المتوقعة لمعالجة هذا الطلب؟
Période d’activité|Activity period|فترة النشاط
Choisissez la date de début|Choose start date|اختر تاريخ البداية
Retour au calendrier|Back to calendar|العودة للتقويم
Mois précédent|Previous month|الشهر السابق
Mois suivant|Next month|الشهر التالي
An précédent|Previous year|السنة السابقة
An suivant|Next year|السنة التالية
Depuis le|From|من
Au|Until|إلى
Tous les pays|All countries|كل البلدان
Toutes les destinations|All destinations|كل الوجهات
Copier|Copy|نسخ
Ouvrir|Open|فتح
Aperçu de|Preview|معاينة
Retirer les fichiers de|Remove files for|حذف ملفات
Passeport au|Passport expires|ينتهي الجواز في
Visa au|Visa expires|تنتهي التأشيرة في
ESSAFARIA étudie votre demande. Aucun remboursement pour le moment.|ESSAFARIA is reviewing your request. No refund yet.|تدرس السفارية الطلب. لم يرد أي مبلغ بعد.
Annulation demandée|Cancellation requested|تم طلب الإلغاء
Annulation acceptée et remboursement effectué|Cancellation approved and refunded|قبل الإلغاء ورد المبلغ
Demande d’annulation refusée|Cancellation request declined|رفض طلب الإلغاء
Annulation|Cancellation|الإلغاء
Clôturé|Closed|مغلق
Voyage reporté|Travel postponed|تأجل السفر
Pièces reçues par ESSAFARIA|ESSAFARIA received your files|استلمت السفارية وثائقك
Pièce reçue|Document received|تم استلام الوثيقة
encore un complément|one more needed|وثيقة إضافية مطلوبة
ESSAFARIA reprend la vérification|ESSAFARIA resumes review|تستأنف السفارية المراجعة
une autre est demandée|one more is needed|وثيقة أخرى مطلوبة
Dossier suivant|Next case|الملف التالي
Dossier précédent|Previous case|الملف السابق
Page suivante|Next page|الصفحة التالية
Page précédente|Previous page|الصفحة السابقة
Exporter|Export|تصدير
Export CSV prêt|CSV ready|ملف CSV جاهز
Pièce reprise depuis le coffre|Document reused from vault|تم استخدام وثيقة من الخزنة
Pièce commune ajoutée aux voyageurs concernés|Shared document added for relevant travellers|تمت إضافة الوثيقة المشتركة للمسافرين المعنيين
Montant actualisé. Vérifiez le total avant envoi.|Amount updated. Check the total before submission.|تم تحديث المبلغ. راجع المجموع قبل الإرسال.
Liste enregistrée|List saved|تم حفظ القائمة
Donnez un nom à cette liste.|Enter a list name.|أدخل اسم القائمة.
Complétez tous les voyageurs avant de les enregistrer.|Complete all travellers before saving.|أكمل بيانات جميع المسافرين قبل الحفظ.
Sélectionnez un seul fichier pour le remplacement.|Choose one replacement file.|اختر ملفاً واحداً للاستبدال.
Limitez le lot à 30 fichiers.|Select 30 files or fewer.|اختر 30 ملفا على الأكثر.
Utilisez des PDF, JPG ou PNG non vides de 2 Mo au maximum.|Choose non-empty PDF, JPG or PNG files, up to 2 MB each.|اختر ملفات PDF أو JPG أو PNG غير فارغة حتى 2 ميغا لكل ملف.
`);
 extend(`
Activité récente|Recent activity|النشاط الأخير
Enregistrer|Save|حفظ
Modifier|Edit|تعديل
Rapprochement des profils|Merge profiles|دمج ملفات المسافرين
Comparer les fiches|Compare profiles|مقارنة الملفات
Fiche à garder|Profile to keep|الملف الذي سيبقى
Fiche à rapprocher|Profile to merge|الملف المراد دمجه
Confirmer le rapprochement|Confirm merge|تأكيد الدمج
Fusionner les fiches|Merge profiles|دمج الملفين
Revenir à la comparaison|Back to comparison|العودة إلى المقارنة
Continuer|Continue|متابعة
Référence|Reference|المرجع
Demandes|Applications|الطلبات
PDF, JPG ou PNG|PDF, JPG or PNG|PDF أو JPG أو PNG
maximum 2 Mo|up to 2 MB|حتى 2 ميغابايت
reste sur cet appareil|stays on this device|يبقى على هذا الجهاز
Correspondance insuffisante|Not enough matching details|البيانات المتطابقة غير كافية
Vérifiez la nationalité, la naissance et les informations des deux passeports.|Check nationality, date of birth and both passports.|راجع الجنسية وتاريخ الميلاد وبيانات الجوازين.
Aucun profil similaire.|No similar profiles.|لا توجد ملفات مشابهة.
Profil de l’agence mis à jour|Agency profile updated|تم تحديث ملف الوكالة
Aucune réponse trouvée. Essayez un autre mot ou contactez ESSAFARIA.|No answer found. Try a different word or contact the team.|لا توجد إجابة. ابحث بكلمة أخرى أو تواصل مع الفريق.
Demande de recharge reçue|Top-up request received|تم استلام طلب التعبئة
Voir le dossier|View case|عرض الملف
Voir la recharge|View top-up|عرض التعبئة
Suivre la recharge|Track top-up|متابعة التعبئة
Consultation du solde|View balance|عرض الرصيد
eVisa Sponsorisé Express|Express sponsored eVisa|تأشيرة إلكترونية سريعة بكفالة
eVisa Sponsorisé Standard|Standard sponsored eVisa|تأشيرة إلكترونية عادية بكفالة
eVisa Sponsorisé Super Express|Super express sponsored eVisa|تأشيرة إلكترونية مستعجلة بكفالة
eVisa Standard|Standard eVisa|تأشيرة إلكترونية عادية
eVisa Entrée unique|Single-entry eVisa|تأشيرة إلكترونية لدخول واحد
eVisa Touristique Standard (21J/90J)|Standard tourist eVisa (21D/90D)|تأشيرة سياحية إلكترونية (21 / 90 يوماً)
eVisa Express|Express eVisa|تأشيرة إلكترونية سريعة
eVisa Touristique Standard|Standard tourist eVisa|تأشيرة سياحية إلكترونية عادية
eVisa Touristique|Tourist eVisa|تأشيرة سياحية إلكترونية
ETA Touristique|Tourist ETA|تصريح سفر سياحي إلكتروني
eVisa touristique 10 jours|10-day tourist eVisa|تأشيرة سياحية إلكترونية لعشرة أيام
eVisa touristique 30 jours|30-day tourist eVisa|تأشيرة سياحية إلكترونية لـ30 يوماً
eVisa touristique (entrée unique)|Single-entry tourist eVisa|تأشيرة سياحية إلكترونية لدخول واحد
eVisa touristique B1|Tourist eVisa B1|تأشيرة سياحية إلكترونية B1
eVisa Multiple Ordinaire (90 jours)|Regular multiple-entry eVisa (90 days)|تأشيرة إلكترونية متعددة الدخول (90 يوماً)
eVisa Multiple Sponsorisé Express (90 jours)|Express sponsored multiple-entry eVisa (90 days)|تأشيرة إلكترونية سريعة بكفالة لدخول متعدد (90 يوماً)
eVisa Ordinaire (30 jours)|Regular eVisa (30 days)|تأشيرة إلكترونية عادية (30 يوماً)
eVisa Sponsorisé Express (30 jours)|Express sponsored eVisa (30 days)|تأشيرة إلكترونية سريعة بكفالة (30 يوماً)
Une formule dédiée regroupe les justificatifs des parents et du garant.|A dedicated option brings together the parents’ and sponsor’s documents.|نوع مخصص يجمع وثائق الوالدين والضامن.
Le délai indicatif de cette formule a été mis à jour.|The estimated processing time for this visa option changed.|تم تحديث المدة التقديرية لهذا النوع.
Consultez le tarif de la formule avant le dépôt.|Check the fee before submitting.|راجع السعر قبل الإيداع.
Vérifiez le billet et les copies de passeports nécessaires.|Check the ticket and required passport copies.|راجع التذكرة ونسخ الجوازات المطلوبة.
La fiche du visa Ghana est accessible depuis le sélecteur de pays.|Select Ghana from the country list to view visa details.|اختر غانا من قائمة البلدان للاطلاع على تفاصيل التأشيرة.
Consultez la durée du séjour prévue dans le programme.|Check the length of stay for this visa option.|راجع مدة الإقامة المحددة لهذا النوع.
Tarif|Fee|السعر
Aucun changement pour cette recherche.|No changes match this search.|لا توجد مستجدات مطابقة للبحث.
`);
 extend(`
Ville|City|المدينة
E-mail|Email|البريد الإلكتروني
Connexion|Sign-in|تسجيل الدخول
Modification du mot de passe|Password change|تغيير كلمة المرور
Coordonnées mises à jour|Contact information updated|تم تحديث بيانات الاتصال
Logo ajouté|Logo added|تمت إضافة الشعار
Logo retiré|Logo removed|تمت إزالة الشعار
Logo mis à jour|Logo updated|تم تحديث الشعار
Depuis l’accueil, sélectionnez « Reprendre le brouillon ». Le brouillon reste disponible tant que la page est ouverte.|On the home page, select “Resume draft”. Your draft remains available while this page stays open.|من الصفحة الرئيسية اختر «استئناف المسودة». تبقى المسودة متاحة ما دامت الصفحة مفتوحة.
Où consulter les coordonnées de facturation ?|Where can I find the billing details?|أين أجد بيانات الفوترة؟
Consultez le profil de votre agence. Pour une correction, contactez ESSAFARIA.|Open your agency profile. Contact ESSAFARIA if you need to make a correction.|افتح ملف وكالتك. لتصحيح البيانات تواصل مع ESSAFARIA.
Logo de l’agence|Agency logo|شعار الوكالة
Enregistrer le logo|Save logo|حفظ الشعار
Retirer le logo|Remove logo|إزالة الشعار
Activité|Activity|النشاط
Choix|Selection|الاختيار
Copiez le message dans votre messagerie.|Copy the message to your email app.|انسخ الرسالة إلى تطبيق البريد الإلكتروني.
Objet|Subject|الموضوع
Passeport, recharge, référence…|Passport, top-up, reference…|جواز السفر، الشحن، المرجع…
Retirer le logo ?|Remove logo?|إزالة الشعار؟
Consultez les pièces requises pour cette formule.|Check the documents required for this option.|راجع الوثائق المطلوبة لهذا النوع.
Recopiez les informations du passeport.|Copy the details from the passport.|انقل المعلومات كما ترد في جواز السفر.
Chargez une liste pour remplacer les voyageurs de cette demande. Les pièces des voyageurs communs sont conservées.|Load a list to replace the travellers in this application. Files are kept for travellers on both lists.|حمّل قائمة لاستبدال المسافرين في هذا الطلب. سنحتفظ بملفات المسافرين المشتركين بين القائمتين.
Solde insuffisant|Insufficient balance|الرصيد غير كافٍ
Envoyer la demande|Submit application|إرسال الطلب
Exemples|Examples|أمثلة
Fichier joint|Attachment|ملف مرفق
Aperçu indisponible.|Preview unavailable.|المعاينة غير متاحة.
PDF, JPG, PNG · 2 Mo par fichier. Transfert lors de l’envoi.|PDF, JPG, PNG · Up to 2 MB per file. Files are uploaded on submission.|PDF أو JPG أو PNG · بحد أقصى 2 ميغابايت لكل ملف. تُرفع الملفات عند إرسال الطلب.
Vérifier l’envoi|Check submission|التحقق من الإرسال
Vérifiez la réception de cette demande avant de recommencer.|Check that we received this application before trying again.|تحقق من استلام الطلب قبل المحاولة من جديد.
Actualiser le programme|Refresh visa option|تحديث نوع التأشيرة
Vérifier sans double débit|Check without a second charge|التحقق دون خصم ثانٍ
Réessayer|Try again|إعادة المحاولة
Envoi…|Submitting…|جارٍ الإرسال…
Vérifiez si une autre demande est nécessaire.|Check whether another application is needed.|تحقق من ضرورة تقديم طلب آخر.
Modifiez ce passeport dans la fiche voyageur.|Edit this passport in the traveller’s profile.|عدّل جواز السفر في ملف المسافر.
Retirez les pièces reprises du coffre avant de modifier cette identité.|Remove the files copied from the vault before editing these details.|أزل الوثائق المنسوخة من الخزنة قبل تعديل الهوية.
Enregistrez chaque voyageur dans votre carnet avant de créer une liste.|Save each traveller in your directory before creating a list.|احفظ كل مسافر في الدليل قبل إنشاء القائمة.
Six listes enregistrées. Supprimez-en une pour continuer.|Six lists saved. Delete one to continue.|لديك ست قوائم محفوظة. احذف إحداها للمتابعة.
Exemples de noms de fichiers|Example file names|أمثلة لأسماء الملفات
Retirez une pièce pour en réutiliser une autre.|Remove one file to reuse another.|أزل ملفًا لإعادة استخدام ملف آخر.
Groupe d’années|Year range|نطاق السنوات
Le dossier n’a pas encore été envoyé. Aucun débit effectué.|The application has not been submitted yet. Nothing has been charged.|لم يُرسل الطلب بعد. لم يُخصم أي مبلغ.
Le dossier est à compléter|The application needs more information|الملف بحاجة إلى استكمال
Consultez les instructions de notre équipe.|See the instructions from our team.|راجع تعليمات فريقنا.
Tout est à jour|All caught up|كل شيء محدّث
Votre agence a traité les demandes de remplacement.|Your agency has handled all replacement requests.|عالجت وكالتك جميع طلبات استبدال الوثائق.
Voir tous les dossiers|View all cases|عرض كل الملفات
La décision est enregistrée. Aucun fichier n’est disponible.|The decision has been recorded. No file is available.|سُجّل القرار. لا توجد وثيقة متاحة.
Aucun fichier ajouté.|No files added.|لم تُضف أي ملفات.
Annulation acceptée|Cancellation approved|تم قبول الإلغاء
Crédit|Credit|إيداع
Télécharger le reçu|Download receipt|تنزيل الإيصال
Aucune transaction enregistrée pour ce dossier.|No transactions recorded for this case.|لا توجد عمليات مسجلة لهذا الملف.
Motif de la décision|Reason for the decision|سبب القرار
Indiquez le motif en 8 caractères au minimum.|Enter a reason of at least 8 characters.|اكتب سببًا من 8 أحرف على الأقل.
Vérifiez le format et la taille du fichier.|Check the file type and size.|تحقق من صيغة الملف وحجمه.
Télécharger le document|Download document|تنزيل الوثيقة
Statut|Status|الحالة
À renseigner|To be completed|يُستكمل
Chargement…|Loading…|جارٍ التحميل…
Dates à renseigner|Enter the dates|أدخل التاريخين
Expiré|Expired|منتهية الصلاحية
Complétez le passeport avant d’ajouter une pièce.|Complete the passport details before adding a document.|أكمل بيانات جواز السفر قبل إضافة وثيقة.
Aucune rubrique disponible.|No categories available.|لا توجد فئات متاحة.
Choisissez un PDF, JPG ou PNG de 2 Mo maximum.|Choose a PDF, JPG or PNG file up to 2 MB.|اختر ملف PDF أو JPG أو PNG بحجم لا يتجاوز 2 ميغابايت.
Annulée|Cancelled|ملغاة
Aucun compte bancaire disponible.|No bank account available.|لا يوجد حساب بنكي متاح.
Aucun programme disponible.|No visa options available.|لا توجد أنواع تأشيرات متاحة.
Ajoutez un justificatif valable.|Add valid proof of payment.|أرفق إثبات دفع صالحًا.
Demande annulée.|Request cancelled.|تم إلغاء الطلب.
Montant (DZD)|Amount (DZD)|المبلغ (دج)
Avant (DZD)|Before (DZD)|قبل (دج)
Après (DZD)|After (DZD)|بعد (دج)
Sélectionnez une période plus courte pour le relevé.|Select a shorter date range for the statement.|اختر فترة أقصر لكشف الحساب.
Archivage|Archiving|الأرشفة
Saisissez au moins deux caractères.|Enter at least two characters.|اكتب حرفين على الأقل.
La fiche a changé. Vérifiez ses informations.|The profile has changed. Check its details.|تغيّر ملف المسافر. راجع بياناته.
Ce voyageur existe déjà dans le carnet.|This traveller is already in your directory.|هذا المسافر مسجل في الدليل.
L’espace de stockage du coffre est insuffisant.|There is not enough space in the vault.|المساحة المتاحة في الخزنة غير كافية.
Formule indisponible. Votre brouillon est conservé dans cet onglet.|Programme unavailable. Your draft is kept in this tab.|البرنامج غير متاح. تم الاحتفاظ بالمسودة في علامة التبويب هذه.
Brouillon conservé. Vérifiez le nouveau tarif et les pièces avant de confirmer.|Draft saved. Review the new fee and documents before confirming.|تم الاحتفاظ بالمسودة. راجع السعر الجديد والوثائق قبل التأكيد.
Session expirée. Reconnectez-vous.|Session expired. Sign in again.|انتهت الجلسة. سجّل الدخول مرة أخرى.
Stockage indisponible. Vérifiez vos documents avant de réessayer.|Storage unavailable. Check your documents before trying again.|التخزين غير متاح. تحقّق من وثائقك قبل إعادة المحاولة.
Service indisponible. Vérifiez le résultat avant de réessayer.|Service unavailable. Check the result before trying again.|الخدمة غير متاحة. تحقّق من النتيجة قبل إعادة المحاولة.
Certaines informations sont indisponibles. Nouvelle tentative automatique.|Some information is unavailable. We’ll retry automatically.|بعض المعلومات غير متاحة. سنعيد المحاولة تلقائيًا.
Aucun reçu trouvé. Vérifiez vos recharges avant de renvoyer la demande.|No receipt found. Check your top-ups before resending the request.|لم يُعثر على إيصال. تحقّق من طلبات الشحن قبل إعادة الإرسال.
Réception impossible à vérifier. Vérifiez le résultat avant de réessayer.|Receipt could not be verified. Check the result before trying again.|تعذّر تأكيد الاستلام. تحقّق من النتيجة قبل المحاولة من جديد.
Cette demande a changé. Vérifiez les informations saisies.|This request has changed. Check the details you entered.|تم تغيير الطلب. راجع البيانات التي أدخلتها.
Aucun reçu trouvé. Vérifiez vos dossiers avant de renvoyer la même demande.|No receipt found. Check your applications before resending the same request.|لم يُعثر على إيصال. تحقّق من ملفاتك قبل إعادة إرسال الطلب نفسه.
Renvoyer la même demande|Resend the same request|إعادة إرسال الطلب نفسه
Le serveur tarde à répondre. Vérifiez le résultat avant de réessayer.|The server is taking longer than expected. Check the result before trying again.|تأخر رد الخادم. تحقّق من النتيجة قبل المحاولة من جديد.
Connexion interrompue. Vérifiez le résultat avant de réessayer.|Connection lost. Check the result before trying again.|انقطع الاتصال. تحقّق من النتيجة قبل المحاولة من جديد.
Patientez avant de réessayer.|Wait a moment before trying again.|انتظر قليلًا قبل إعادة المحاولة.
Cette action nécessite un autre niveau d’accès.|You need additional permissions for this action.|يتطلب هذا الإجراء صلاحيات إضافية.
Vérifiez les informations saisies.|Check the details you entered.|راجع البيانات التي أدخلتها.
Ce fichier dépasse 2 Mo.|This file is larger than 2 MB.|حجم الملف يتجاوز 2 ميغابايت.
La demande de pièce est déjà traitée.|This document request has already been processed.|عولج طلب الوثيقة مسبقًا.
Cette demande existe déjà.|This request already exists.|الطلب موجود بالفعل.
Cet élément n’est plus disponible.|This item is no longer available.|لم يعد هذا العنصر متاحًا.
Cette fiche a été modifiée. Rouvrez-la avant de continuer.|The record has changed. Reopen it to continue.|عُدّل الملف. افتحه من جديد للمتابعة.
Impossible de confirmer cette opération. Vérifiez son état avant de réessayer.|We could not confirm this operation. Check its status before trying again.|تعذّر تأكيد العملية. تحقّق من حالتها قبل المحاولة من جديد.
Aperçu du document|Document preview|معاينة الوثيقة
Téléchargez le fichier pour l’ouvrir.|Download the file to open it.|نزّل الملف لفتحه.
Aperçu indisponible. Vérifiez le document ou téléchargez-le.|Preview unavailable. Check or download the document.|المعاينة غير متاحة. راجع الوثيقة أو نزّلها.
Téléchargement lancé|Download started|بدأ التنزيل
Document indisponible. Réessayez.|Document unavailable. Try again.|الوثيقة غير متاحة. أعد المحاولة.
Votre session va expirer.|Your session will expire soon.|ستنتهي جلستك قريبًا.
Se reconnecter|Sign in again|تسجيل الدخول مجددًا
Visas disponibles|Available visas|التأشيرات المتاحة
Envoi confirmé|Submission confirmed|تم تأكيد الإرسال
Recherche|Search|البحث
Retour à l’accueil|Back to home|العودة إلى الرئيسية
Catalogue|Catalogue|دليل التأشيرات
Documents en vérification|Documents under review|الوثائق قيد المراجعة
Pièce à remplacer|Document to replace|وثيقة للاستبدال
Remplacer le passeport|Replace passport|استبدال جواز السفر
Langues et préférences de travail|Language and work preferences|اللغة وتفضيلات العمل
Les informations de ce voyageur ont changé. Sélectionnez-le à nouveau.|This traveller’s details have changed. Select the traveller again.|تغيّرت معلومات هذا المسافر. اختره من جديد.
Vérifiez le nom et le numéro de passeport du voyageur.|Check the traveller’s name and passport number.|راجع اسم المسافر ورقم جواز سفره.
Passeport valable moins de sept mois.|Passport valid for fewer than seven months.|صلاحية جواز السفر أقل من سبعة أشهر.
Le programme a changé. Consultez les dernières conditions avant l’envoi.|This visa option has changed. Review the updated terms before submitting.|تغيّرت شروط هذه التأشيرة. راجع الشروط الجديدة قبل الإرسال.
PNG, JPG ou WebP · 2 Mo maximum|PNG, JPG or WebP · Up to 2 MB|PNG أو JPG أو WebP · حتى 2 ميغابايت
30 fichiers et 24 Mo maximum pour le groupe.|Up to 30 files and 24 MB per group.|30 ملفًا و24 ميغابايت على الأكثر للمجموعة.
Solde insuffisant pour cette formule.|Insufficient balance for this visa option.|الرصيد لا يكفي لهذا النوع من التأشيرات.
PDF, JPG, PNG, WebP, DOC ou DOCX · 2 Mo par fichier.|PDF, JPG, PNG, WebP, DOC or DOCX · Up to 2 MB per file.|PDF أو JPG أو PNG أو WebP أو DOC أو DOCX · حتى 2 ميغابايت للملف.
Cette formule n’est plus proposée. Choisissez une nouvelle formule.|This visa option is no longer available. Choose a new one.|لم يعد هذا النوع متاحًا. اختر نوع تأشيرة آخر.
Recopiez les informations inscrites sur le passeport.|Enter the details exactly as they appear on the passport.|أدخل البيانات كما تظهر في جواز السفر تمامًا.
Une pièce par fichier, 2 Mo maximum.|One document per file, up to 2 MB.|وثيقة واحدة لكل ملف، بحد أقصى 2 ميغابايت.
Voir l’original|View original|عرض الأصل
Formats admis|File types|الصيغ المقبولة
Retour aux pièces|Back to documents|العودة إلى الوثائق
La demande de pièce a changé. Vérifiez les fichiers.|The document request has changed. Check the files.|تغيّر طلب الوثائق. راجع الملفات.
Vérifiez les pièces reçues avant de réessayer.|Check the received documents before trying again.|تحقق من الوثائق المستلمة قبل إعادة المحاولة.
Administrateur|Administrator|مسؤول
Agent|Agent|موظف
Actualités visas|Visa news|مستجدات التأشيرات
Le suivi des dossiers par e-mail est géré par ESSAFARIA.|ESSAFARIA manages case updates by email.|تدير ESSAFARIA متابعة الملفات عبر البريد الإلكتروني.
Ces préférences sont en lecture seule.|These preferences are read-only.|هذه التفضيلات للقراءة فقط.
Confirmez votre accord pour recevoir ces e-mails.|Please confirm your consent to receive these emails.|أكد موافقتك على تلقي هذه الرسائل.
Aucun fichier disponible.|No file available.|لا توجد ملفات متاحة.
`);
 // Preserve the original editorial wording. Supplement it with the current
 // catalogue, nationalities and the business labels visible to this member.
 function include(fr,en,ar){
   if(!fr||words.has(fr))return;
   words.set(fr,[en||fr,ar||fr]);
 }
 for(const [,fr,en,ar] of live.nationalities)include(fr,en,ar);
 for(const item of live.offers){
   include(item.name,item.en?.name,item.ar?.name);
   include(item.desc,item.en?.desc,item.ar?.desc);
   for(const piece of item.requirements)include(piece.label,piece.en,piece.ar);
 }
 window.includeNoticeLabels=notices=>{
   for(const n of notices)include(n.title,n.titleEn,n.titleAr)
 };
 includeNoticeLabels(live.notices);
 const months='janv. févr. mars avr. mai juin juil. août sept. oct. nov. déc.'.split(' ');
 const fullMonths='janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split(' ');
 const weekdays='lundi mardi mercredi jeudi vendredi samedi dimanche'.split(' ');
 const title=s=>s[0].toUpperCase()+s.slice(1);
 for(let k=0;k<2;k++){
   const loc=k?'ar-DZ':'en-GB';
   function assign(src,out){let t=words.get(src)||[];t[k]=out;words.set(src,t)}
   months.forEach((m,i)=>{
    let d=new Date(2026,i,1),short=d.toLocaleDateString(loc,{month:'short'}),full=d.toLocaleDateString(loc,{month:'long'});
    [m,title(m)].forEach(s=>assign(s,short));
    [fullMonths[i],title(fullMonths[i])].forEach(s=>assign(s,full))
   });
   weekdays.forEach((w,i)=>{
     let d=new Date(2026,0,5+i);
     assign(title(w),d.toLocaleDateString(loc,{weekday:'long'}));
     assign(title(w.slice(0,2)),d.toLocaleDateString(loc,{weekday:'short'}).slice(0,k?8:2))
   })
 }
 function exact(s){const item=words.get(s)||words.get(title(s));return item&&item[lang==='ar'?1:0]}
 function content(s){
  if(!s||lang==='fr')return s;
  const ar=lang==='ar',x=exact(s);
  if(x)return x;
  const parts=s.split(/(\s*·\s*|\s+–\s+)/);
  if(parts.length>1)return parts.map((v,i)=>i%2?v:content(v)).join('');
  let m;
  if((m=s.match(/^Dernier changement le (.+)$/)))return (ar?'آخر تعديل في ':'Last changed on ')+content(m[1]);
  if((m=s.match(/^(\d+) sessions? actives?$/)))return m[1]+(ar?' جلسات نشطة':' active sessions');
  if((m=s.match(/^(.+) à (remplacer|ajouter)$/))){
    const name=content(m[1]);
    return ar?(m[2]==='remplacer'?'يلزم استبدال ':'يلزم إرفاق ')+name:name+(m[2]==='remplacer'?' to replace':' to add')
  }
  if((m=s.match(/^Tarifs pour (\d+) voyageurs$/)))return ar?'الأسعار لـ '+m[1]+' مسافرين':'Prices for '+m[1]+' travellers';
  if((m=s.match(/^(?:Passeport valable moins de sept mois\. )?Validité requise jusqu’au (.+?)(?: inclus)?\.$/)))return (s.startsWith('Passeport')?content('Passeport valable moins de sept mois.')+' ':'')+(ar?'يجب أن يبقى صالحًا حتى ':'Must be valid through ')+content(m[1])+'.';
  if((m=s.match(/^Validité insuffisante\. Minimum requis le (.+)\.$/)))return (ar?'الصلاحية غير كافية. يجب أن يبقى صالحًا حتى ':'Expiry too soon. Must be valid through ')+content(m[1])+'.';
  if((m=s.match(/^Ce visa expire le (.+)\.$/)))return (ar?'تنتهي التأشيرة في ':'This visa expires on ')+content(m[1])+'.';
  if((m=s.match(/^(\d+) Ko$/)))return m[1]+(ar?' كيلوبايت':' KB');
  if((m=s.match(/^Garder (.+) \?$/)))return (ar?'الاحتفاظ بملف ':'Keep ')+m[1]+(ar?'؟':'?');
  if((m=s.match(/^La fiche (.+) sera regroupée avec celle-ci\. Les documents seront réunis, les références des dossiers resteront distinctes\.$/)))return ar?'سيدمج ملف '+m[1]+' مع هذا الملف. ستجمع الوثائق مع بقاء مراجع الطلبات منفصلة.':'The profile for '+m[1]+' will be merged into this one. Documents will be combined and case references will remain separate.';
  if((m=s.match(/^(\d+) sur 32$/)))return m[1]+(ar?' من 32':' of 32');
  if((m=s.match(/^Quel visa pour (?:la |le |l’)?(.+?)\s*\?$/)))return ar?'أي تأشيرة إلى '+content(m[1])+'؟':'Which visa for '+content(m[1])+'?';
  if((m=s.match(/^Page (\d+) sur (\d+)$/)))return (ar?'الصفحة ':'Page ')+m[1]+(ar?' من ':' of ')+m[2];
  if((m=s.match(/^(\d+) h (\d+)$/)))return m[1]+':'+m[2];
  if((m=s.match(/^(\d+) (?:pièces?|documents?)( et conditions)?$/)))return m[1]+(ar?' وثائق':' document'+(m[1]==='1'?'':'s'))+(m[2]?(ar?' والشروط':' & terms'):'');
  if((m=s.match(/^(\d+) dossiers à compléter$/)))return m[1]+(ar?' ملفات بحاجة إلى استكمال':' cases need attention');
  if((m=s.match(/^(\d+) visas disponibles$/)))return m[1]+(ar?' تأشيرات متاحة':' visas ready');
  if((m=s.match(/^(\d+) (formules?|voyageurs?|demandes envoyées|dossiers?|jours?)( ouvrés?)?$/)))return m[1]+' '+content(m[2]+(m[3]||''));
  if((m=s.match(/^(\d+) à (\d+) (jours? ouvrés?|j)$/)))return m[1]+'–'+m[2]+' '+content('jours ouvrés');
  if((m=s.match(/^Ajoutez (\d+ pièces?)\.$/)))return (ar?'أضف ':'Add ')+content(m[1])+'.';
  if((m=s.match(/^(\d+) pièces à compléter$/)))return m[1]+(ar?' وثائق مطلوبة':' documents needed');
  if((m=s.match(/^(Passeport au|Visa au|Ouvrir|Copier|Dès|dès|Départ le|Expire le|Depuis le|Au|Voyageur|Formule|Sélectionner|À partir de|Portefeuille,|Retirer les fichiers de|Aperçu de|Marge estimée de|Départ serré, délai estimé de) (.+)$/)))return content(m[1])+' '+content(m[2]);
  if((m=s.match(/^(\d{1,2} )?([a-zéû.]+)( \d{4})?$/i))&&exact(m[2]))return (m[1]||'')+exact(m[2])+(m[3]||'');
  if((m=s.match(/^(\d+) derniers jours$/)))return ar?'آخر '+m[1]+' أيام':'Last '+m[1]+' days';
  if((m=s.match(/^L’équipe examine votre demande. Le remboursement de (.+) dépend de sa décision\.$/)))return ar?'يراجع الفريق طلبك. يعتمد استرداد مبلغ '+m[1]+' على قراره.':'Our team will review your request. The '+m[1]+' refund is subject to approval.';
  if((m=s.match(/^(\d+) (non lues|conversations?|résultat\(s\))$/)))return m[1]+' '+(m[2]==='non lues'?(ar?'غير مقروءة':'unread'):m[2].startsWith('conv')?(ar?'محادثات':m[2]):ar?'نتائج':'results');
  if(s.endsWith(' → choisir la fin'))return content(s.split(' → ')[0])+(ar?' ← اختر النهاية':' → choose end date');
  if(ar&&s.endsWith('DZD'))return s.replace(/DZD$/,'دج');
  if(s.endsWith('.')&&exact(s.slice(0,-1)))return exact(s.slice(0,-1))+'.';
  return s
 }
 function tr(v){return v.replace(/^(\s*)(.*?)(\s*)$/s,(z,a,b,c)=>a+content(b)+c)}
 const attrs=['title','aria-label','placeholder','aria-description'];
 function update(node,key){
   const val=key?node.getAttribute(key):node.data;
   if(!val||!val.trim())return;
   let logs=saved.get(node);
   const record=logs&&logs[key],base=record&&record.to===val?record.from:val,next=tr(base);
   if(val!==next){
    if(!logs){logs={};saved.set(node,logs)}
    logs[key]={from:base,to:next};
    if(key)node.setAttribute(key,next);else node.data=next
   }
 }
 function walk(node){
  if(node.nodeType===3){
    if(!node.parentElement||node.parentElement.closest('script,style,textarea,svg,[contenteditable], [translate=no],datalist'))return;
    update(node,'');return
  }
  if(node.nodeType!==1||node.matches('script,style,textarea,svg,[contenteditable],[translate=no],datalist')){
   if(node.nodeName==='TEXTAREA')attrs.forEach(a=>update(node,a));
   return
  }
  if(node.nodeName==='OPTION'&&!node.hasAttribute('value'))node.setAttribute('value',node.value);
  attrs.forEach(a=>update(node,a));
  node.childNodes.forEach(walk)
 }
 function resume(){
  if(lang==='fr')return;
  observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributeFilter:attrs,attributes:true})
 }
 function layout(){
  if(document.getElementById('panorama'))pointCountry(country);
  if(anchor&&anchor.isConnected&&fly.childElementCount)positionPop()
 }
 const observer=new MutationObserver(changes=>{
   observer.disconnect();
   let adjust=false;
   try{
    for(const m of changes){
     if(!m.target.isConnected)continue;
     if(m.type==='attributes')update(m.target,m.attributeName);
     else if(m.type==='characterData')walk(m.target);
     else m.addedNodes.forEach(n=>{if(n.isConnected)walk(n)});
     if(m.target===view||m.target===fly)adjust=true
    }
    if(adjust)layout()
   }finally{resume()}
 });
 window.applyLanguage3=function(value){
    lang=prefs3.lang=['en','ar'].includes(value)?value:'fr';
    document.documentElement.lang=lang;
    document.documentElement.dir=lang==='ar'?'rtl':'ltr';
    observer.disconnect();
    try{walk(document.body);layout()}finally{resume()}
 };
 window.addTranslations3=function(rows){extend(rows);if(lang!=='fr')window.applyLanguage3(lang)};
 window.translate3=tr;
 extend(window.extraTranslations3);
})();
