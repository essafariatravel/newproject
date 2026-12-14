import type { Translation, Workshop } from "./workshop-model";

const t = (fr: string, en: string, ar: string): Translation => ({ fr, en, ar });
const option = (correct: boolean, text: Translation, feedback: Translation) => ({ correct, text, feedback });

// Fictional desk records only. No live fares, GDS commands or regulatory assertions.
export const workshops: readonly Workshop[] = [
  {
    id: "gds",
    title: t("Alger–Lisbonne via Madrid", "Algiers to Lisbon via Madrid", "من الجزائر إلى لشبونة عبر مدريد"),
    description: t("Lire un dossier GDS et gérer une échéance d’émission.", "Read a GDS record and manage a ticketing deadline.", "قراءة حجز في نظام التوزيع العالمي وإدارة مهلة إصدار التذكرة."),
    steps: [
      {
        skill: t("Statut des vols", "Flight status", "حالة الرحلات"),
        course: "extra-v1-ticketing",
        brief: t(
          "Une voyageuse demande si son billet aller est prêt. Voici les quatre lignes de son dossier dans le système de distribution (GDS).",
          "A traveller asks whether her outbound ticket is ready. Her global distribution system (GDS) record shows four entries.",
          "تسأل مسافرة إن كانت تذكرة الذهاب جاهزة. يعرض نظام التوزيع العالمي أربعة بنود في حجزها."
        ),
        prompt: t("Quelles lignes empêchent de répondre oui ?", "Which entries prevent you from saying yes?", "ما البنود التي تمنعك من تأكيد جاهزية التذكرة؟"),
        multiple: true,
        options: [
          option(true, t("Madrid–Lisbonne en attente", "Madrid to Lisbon on hold for confirmation", "مدريد إلى لشبونة بانتظار التأكيد"),
            t("Le second vol doit encore être confirmé.", "The second flight still needs confirmation.", "لا يزال المقطع الثاني يحتاج إلى تأكيد.")),
          option(false, t("Alger–Madrid confirmé", "Algiers to Madrid confirmed", "الجزائر إلى مدريد مؤكد"),
            t("Le premier vol est confirmé. Vérifiez le second séparément.", "The first flight is confirmed. Check the second independently.", "المقطع الأول مؤكد. راجع الثاني على حدة.")),
          option(true, t("Émission non effectuée", "Ticket not issued", "لم تصدر التذكرة"),
            t("Même avec un dossier de réservation, le billet reste à émettre.", "The booking record exists, but the ticket still needs issuing.", "وجود ملف الحجز لا يعني إصدار التذكرة.")),
          option(false, t("Une place demandée pour une passagère", "One seat requested for one passenger", "مقعد واحد مطلوب لمسافرة واحدة"),
            t("La quantité correspond à la demande.", "The quantity matches the request.", "عدد المقاعد يطابق الطلب.")),
        ],
      },
      {
        skill: t("Échéance d’émission", "Ticketing deadline", "مهلة الإصدار"),
        course: "extra-v1-ticketing",
        brief: t(
          "Les deux vols sont maintenant confirmés. Il est 14 h 10 à l’agence. La limite d’émission est 15 h, heure de l’agence. La cliente prévoit de donner son accord à 15 h 30.",
          "Both flights are now confirmed. It is 14:10 at the agency. The ticketing deadline is 15:00 agency time. The traveller plans to approve at 15:30.",
          "تأكد المقطعان الآن. الساعة 14:10 في الوكالة ومهلة الإصدار تنتهي في 15:00 بالتوقيت نفسه. تتوقع المسافرة الموافقة في 15:30."
        ),
        prompt: t("Quelle action lancer maintenant ?", "What do you do now?", "ما الخطوة التي تتخذها الآن؟"),
        options: [
          option(false, t("Programmer l’émission à 15 h 30", "Schedule issuance for 15:30", "جدولة الإصدار في 15:30"),
            t("L’accord prévu arrive 30 minutes après la limite. Les conditions pourraient changer.", "Approval would be 30 minutes late. The terms could change.", "ستصل الموافقة بعد المهلة بنصف ساعة وقد تتغير الشروط.")),
          option(true, t("Demander un accord anticipé et vérifier si un report est possible", "Seek earlier approval and check whether an extension is possible", "طلب موافقة مبكرة والتحقق من إمكانية التمديد"),
            t("Il reste 50 minutes. Sans prolongation confirmée, revérifiez l’offre après l’échéance.", "You have 50 minutes. Without a confirmed extension, recheck the offer after expiry.", "تبقى 50 دقيقة. إن لم يتأكد التمديد فراجع العرض بعد انتهاء المهلة.")),
          option(false, t("Émettre dès maintenant pour préserver les places", "Issue now to protect the seats", "إصدار التذكرة فورًا للحفاظ على المقاعد"),
            t("Une place confirmée ne vaut pas accord de la cliente. Demandez son autorisation.", "A confirmed seat does not mean the traveller has agreed. Ask for approval.", "تأكيد المقعد لا يعني موافقة المسافرة. اطلب موافقتها.")),
        ],
      },
      {
        skill: t("Relève entre agents", "Agent handover", "تسليم المتابعة بين الموظفين"),
        course: "extra-v1-after-sales",
        brief: t("À 14 h 35, vous passez la main à Samir. La cliente et le fournisseur n’ont pas répondu. Samir peut rappeler à 14 h 45.", "At 14:35 you hand over to Samir. Neither the traveller nor the supplier has replied. Samir can call at 14:45.", "الساعة 14:35 وتسلم المتابعة إلى سمير. لم ترد المسافرة ولا المورد. يمكن لسمير الاتصال في 14:45."),
        prompt: t("Quelle note permet à Samir de prendre le relais ?", "Which note lets Samir take over?", "أي ملاحظة تمكّن سميرًا من متابعة الحجز؟"),
        options: [
          option(false, t("Vols confirmés. Envoyer le billet à 14 h 45.", "Flights confirmed. Send ticket at 14:45.", "الرحلتان مؤكدتان. أرسل التذكرة في 14:45."),
            t("La note fait croire que le billet existe déjà. Précisez l’état de l’émission.", "This implies a ticket already exists. Record issuance status.", "توحي الملاحظة بأن التذكرة صدرت. حدد حالة الإصدار.")),
          option(false, t("Report demandé. Attendre la cliente à 15 h 30.", "Extension requested. Wait for the traveller at 15:30.", "طلبنا التمديد. انتظر المسافرة حتى 15:30."),
            t("Le report reste sans réponse. Conservez l’échéance initiale dans la note.", "The extension is unconfirmed. Keep the original deadline in the note.", "لم يتأكد التمديد. احتفظ بالموعد الأصلي في الملاحظة.")),
          option(true, t("Vols confirmés, billet non émis. Samir rappelle à 14 h 45. Accord et report en attente, limite à 15 h.", "Flights confirmed, ticket unissued. Samir calls at 14:45. Approval and extension pending, cutoff 15:00.", "الرحلتان مؤكدتان والتذكرة لم تصدر. يتصل سمير في 14:45. ننتظر الموافقة والتمديد والمهلة تنتهي في 15:00."),
            t("La note distingue le statut, les deux réponses attendues, le responsable et les horaires.", "The note distinguishes status, both pending replies, ownership and timing.", "توضح الملاحظة الحالة والردين المنتظرين والمسؤول والتوقيت.")),
        ],
      },
    ],
  },
  {
    id: "tour",
    title: t("Circuit d’Oran à Tlemcen", "Oran to Tlemcen tour", "جولة من وهران إلى تلمسان"),
    description: t("Vérifier les nuitées et réorganiser une visite après un retard.", "Check the room nights and reschedule a visit after a delay.", "مراجعة ليالي الإقامة وإعادة ترتيب زيارة بعد تأخر الرحلة."),
    steps: [
      {
        skill: t("Contrôle du bon d’hôtel", "Hotel voucher check", "مراجعة قسيمة الفندق"),
        course: "extra-v1-hotels",
        brief: t(
          "Quatre adultes partent d’Oran le 12 juin. Ils demandent à Tlemcen deux chambres à lits séparés, du 12 au 14 juin, petit-déjeuner compris.",
          "Four adults leave Oran on 12 June. They want two twin rooms in Tlemcen from 12 to 14 June, including breakfast.",
          "يغادر أربعة بالغين وهران يوم 12 يونيو. طلبوا غرفتين بسريرين منفصلين في كل غرفة بتلمسان من 12 إلى 14 يونيو مع الإفطار."
        ),
        prompt: t("Quelles lignes du bon faut-il corriger ?", "Which voucher entries need correcting?", "ما البنود التي تحتاج إلى تصحيح في القسيمة؟"),
        multiple: true,
        options: [
          option(false, t("Tlemcen, quatre adultes", "Tlemcen, four adults", "تلمسان، أربعة بالغين"),
            t("Oran est la ville de départ. L’hôtel et l’effectif correspondent au séjour.", "Oran is the departure city. The hotel location and party size match.", "وهران مدينة الانطلاق. مكان الإقامة والعدد مطابقان للطلب.")),
          option(true, t("Arrivée le 12, départ le 13 juin", "Check-in 12 June, check-out 13 June", "الدخول في 12 يونيو والمغادرة في 13 يونيو"),
            t("Le bon couvre une seule nuit. Il manque celle du 13 au 14 juin.", "This covers just one night. The night of 13 June is missing.", "تغطي القسيمة ليلة واحدة فقط. تنقصها ليلة 13 إلى 14 يونيو.")),
          option(false, t("Deux chambres à deux lits séparés", "Two rooms with two separate beds each", "غرفتان بسريرين منفصلين في كل غرفة"),
            t("Les quatre couchages et la répartition correspondent.", "All four beds and the room split match.", "عدد الأسرّة وتوزيعها مطابقان للطلب.")),
          option(true, t("Hébergement seul", "Room only", "إقامة دون وجبات"),
            t("Le groupe a demandé le petit-déjeuner. Faites confirmer son inclusion par écrit.", "The group requested breakfast. Confirm inclusion in writing.", "طلبت المجموعة الإفطار. اطلب تأكيدًا كتابيًا بأنه مشمول.")),
        ],
      },
      {
        skill: t("Temps de trajet et marge", "Journey time and buffer", "مدة الطريق وهامش الوقت"),
        course: "extra-v1-packages",
        brief: t(
          "Le bon est corrigé. Le car part finalement à 9 h 20. Le conducteur prévoit 2 h de route vers Tlemcen, puis 25 min jusqu’au site après une pause de 15 min. Vous prévoyez 20 min de marge.",
          "The voucher is fixed. The coach now leaves at 09:20. The driver estimates two hours to Tlemcen, a 15-minute break and 25 minutes to the site. Include a 20-minute buffer.",
          "صُححت القسيمة. تنطلق الحافلة في 09:20. يقدر السائق الطريق إلى تلمسان بساعتين، ثم استراحة 15 دقيقة و25 دقيقة إلى الموقع. أضف هامش 20 دقيقة."
        ),
        prompt: t("Quel est le premier créneau compatible ?", "Which is the earliest feasible slot?", "ما أول موعد يناسب البرنامج؟"),
        options: [
          option(false, t("Visite à 11 h 45", "Visit at 11:45", "زيارة في 11:45"),
            t("Ce calcul oublie la pause et la marge. Reprenez le trajet depuis 9 h 20.", "This omits the break and the buffer. Count again from 09:20.", "نسيت الاستراحة وهامش الوقت. أعد الحساب انطلاقًا من 09:20.")),
          option(false, t("Visite à 12 h", "Visit at noon", "زيارة في 12:00"),
            t("Le groupe arrive à midi si tout va bien. La marge de 20 minutes manque.", "The group arrives at noon if all goes well. The 20-minute buffer is missing.", "تصل المجموعة ظهرًا إذا سار كل شيء حسب الخطة. ينقص هامش 20 دقيقة.")),
          option(true, t("Visite à 12 h 20", "Visit at 12:20", "زيارة في 12:20"),
            t("Arrivée à Tlemcen à 11 h 20, fin de pause à 11 h 35, site à midi. La visite peut commencer à 12 h 20.", "Arrival in Tlemcen at 11:20, break until 11:35, site at noon. The visit can start at 12:20.", "الوصول إلى تلمسان في 11:20 ونهاية الاستراحة في 11:35 والوصول إلى الموقع ظهرًا. تبدأ الزيارة في 12:20.")),
        ],
      },
      {
        skill: t("Arbitrage avec le groupe", "Group priorities", "أولويات المجموعة"),
        course: "extra-v1-qualification",
        brief: t(
          "Le guide ne propose que 13 h pour une visite de 90 min. Le groupe tient à déjeuner à l’hôtel à 14 h. Le retour du site prend 25 min. Le guide peut aussi venir le lendemain matin.",
          "The guide only has 13:00 for a 90-minute visit today. The group needs lunch at the hotel at 14:00. Return travel takes 25 minutes. The guide is also available tomorrow morning.",
          "يعرض المرشد اليوم موعد 13:00 فقط لزيارة مدتها 90 دقيقة. تتمسك المجموعة بالغداء في الفندق في 14:00. العودة تستغرق 25 دقيقة. يتوفر المرشد صباح الغد أيضًا."
        ),
        prompt: t("Que proposer au groupe ?", "What do you propose?", "ماذا تقترح على المجموعة؟"),
        options: [
          option(false, t("Maintenir la visite et le déjeuner prévus", "Keep both today's visit and lunch as planned", "الإبقاء على الزيارة والغداء في موعديهما"),
            t("Le retour serait à 14 h 55 au plus tôt, après le déjeuner prévu.", "The earliest return is 14:55, after the planned lunch.", "أقرب عودة ممكنة في 14:55 بعد موعد الغداء.")),
          option(true, t("Garder le déjeuner et vérifier le programme du lendemain avant de déplacer la visite", "Keep lunch and check tomorrow’s schedule before moving the visit", "تثبيت الغداء ومراجعة برنامج الغد قبل نقل الزيارة"),
            t("Le déjeuner est impératif. Après vérification des disponibilités, faites valider le nouveau programme par le groupe.", "Lunch is fixed. After checking availability, ask the group to approve the revised plan.", "موعد الغداء ثابت. بعد التحقق من التوافر اطلب موافقة المجموعة على البرنامج المعدل.")),
          option(false, t("Décaler le déjeuner à 15 h sans consulter le groupe", "Move lunch to 15:00 without checking with the group", "تأخير الغداء إلى 15:00 دون سؤال المجموعة"),
            t("Vous modifiez une contrainte explicite. Vérifiez aussi si l’hôtel peut encore servir.", "You are changing a stated constraint. Hotel service hours would also need checking.", "هذا يغير طلبًا صريحًا ويستلزم التحقق من موعد خدمة المطعم.")),
        ],
      },
    ],
  },
  {
    id: "campaign",
    title: t("Une campagne pour Djanet", "A campaign for Djanet", "حملة سياحية لجانت"),
    description: t("Préparer un brief anonyme, corriger un texte généré par IA et lire les résultats.", "Prepare an anonymous brief, check AI copy and interpret the results.", "إعداد موجز دون بيانات شخصية ومراجعة نص بالذكاء الاصطناعي وقراءة النتائج."),
    steps: [
      {
        skill: t("Préparation du brief", "Preparing the brief", "إعداد الموجز"),
        course: "extra-v1-document-quality",
        brief: t("Vous préparez une annonce pour un séjour à Djanet. Votre atelier de rédaction accepte uniquement les éléments publics du produit. L’objectif est d’obtenir des demandes de devis.", "You are drafting an ad for a trip to Djanet. Only public product information may be used for this writing exercise. The goal is to generate quote requests.", "تُعد إعلانًا لرحلة إلى جانت. يقتصر تمرين الكتابة على المعلومات العامة عن العرض. الهدف تلقي طلبات عروض أسعار."),
        prompt: t("Que retenir pour le brouillon ?", "What belongs in the draft brief?", "ما المعلومات التي تدرجها في الموجز؟"),
        multiple: true,
        options: [
          option(true, t("Itinéraire publié et durée du séjour", "Published itinerary and trip length", "البرنامج المنشور ومدة الرحلة"),
            t("Le programme publié permet de décrire le séjour avec précision.", "The published itinerary supports a precise trip description.", "يساعد البرنامج المنشور في وصف الرحلة بدقة.")),
          option(false, t("Historique de conversation d’un voyageur sans son nom", "A traveller’s chat history with their name removed", "سجل محادثة مسافر بعد حذف اسمه"),
            t("Le récit peut encore identifier une personne. Il est inutile pour cette annonce.", "The conversation could still identify someone. The ad does not need it.", "قد تكشف تفاصيل المحادثة هوية الشخص ولا يحتاج إليها الإعلان.")),
          option(false, t("Liste interne des demandes de devis", "Internal list of quote requests", "القائمة الداخلية لطلبات عروض الأسعار"),
            t("Les coordonnées et demandes individuelles n’ont pas leur place dans le brief produit.", "Contact details and individual requests do not belong in a product brief.", "لا يحتاج موجز العرض إلى بيانات الاتصال والطلبات الفردية.")),
          option(true, t("Prestations incluses et exclusions publiées", "Published inclusions and exclusions", "الخدمات المشمولة والمستثناة المنشورة"),
            t("Ces limites servent à contrôler les promesses du texte.", "These limits help you check the claims in the draft.", "تساعد هذه الحدود على مراجعة وعود الإعلان.")),
        ],
      },
      {
        skill: t("Relecture du texte généré", "Reviewing AI copy", "مراجعة النص المولّد"),
        course: "extra-v1-sales",
        brief: t(
          "La fiche annonce trois nuits, hébergement et guide inclus, vol exclu et dates sur demande. Le brouillon IA propose « Quatre jours tout compris à Djanet, départ garanti ce vendredi ».",
          "The offer lists three nights with accommodation and guide, flights excluded and dates on request. The AI draft says “Four days all inclusive in Djanet, guaranteed departure this Friday.”",
          "يتضمن العرض ثلاث ليالٍ مع الإقامة والمرشد دون الطيران والمواعيد عند الطلب. يقترح النص المولّد «أربعة أيام في جانت شاملة كل شيء والانطلاق مضمون هذا الجمعة»."
        ),
        prompt: t("Quelle version soumettre à la relecture humaine ?", "Which version do you send for human review?", "أي صياغة تعرضها للمراجعة البشرية؟"),
        options: [
          option(true, t("Trois nuits à Djanet avec hébergement et guide, hors vol. Demandez vos dates et un devis.", "Three nights in Djanet with accommodation and guide. Flights excluded. Ask for dates and a quote.", "ثلاث ليالٍ في جانت مع الإقامة والمرشد دون الطيران. اطلب المواعيد وعرض سعر."),
            t("La durée et les inclusions reprennent la fiche. La demande de devis laisse les dates ouvertes.", "Length and inclusions match the offer. The quote request leaves dates open.", "المدة والخدمات تطابق العرض وطلب السعر يترك المواعيد مفتوحة.")),
          option(false, t("Trois nuits à Djanet avec guide et vol. Demandez un devis.", "Three nights in Djanet with guide and flights. Request a quote.", "ثلاث ليالٍ في جانت تشمل المرشد والطيران. اطلب عرض سعر."),
            t("Le vol est exclu. Le texte pourrait faire croire que le transport aérien est compris.", "Flights are excluded. Readers may think airfare is covered.", "الطيران مستثنى وقد يفهم القارئ أنه مشمول.")),
          option(false, t("Trois nuits à Djanet avec guide, hors vol. Départ confirmé vendredi.", "Three nights in Djanet with guide, flights excluded. Friday departure confirmed.", "ثلاث ليالٍ في جانت مع المرشد دون الطيران. الانطلاق مؤكد يوم الجمعة."),
            t("La fiche ne confirme ni vendredi ni un départ garanti. Revenez aux dates sur demande.", "The offer confirms neither Friday nor a guaranteed departure. Keep dates on request.", "لا يحدد العرض يوم الجمعة ولا يضمن الانطلاق. اذكر أن المواعيد عند الطلب.")),
        ],
      },
      {
        skill: t("Conversion des visites en demandes", "Converting visits into enquiries", "تحويل الزيارات إلى طلبات"),
        brief: t(
          "Deux annonces fictives visent des demandes de devis. La première génère 12 demandes pour 400 visites. La seconde en génère 9 pour 180 visites.",
          "Two sample ads aim to attract quote requests. The first generated 12 requests from 400 visits. The second generated 9 from 180 visits.",
          "يهدف إعلانان افتراضيان إلى جذب طلبات عروض أسعار. حقق الأول 12 طلبًا من 400 زيارة والثاني 9 طلبات من 180 زيارة."
        ),
        prompt: t("Quel bilan rend compte du taux de conversion observé ?", "Which summary reports the observed conversion rate?", "أي خلاصة تصف معدل التحويل المرصود؟"),
        options: [
          option(false, t("La première convertit mieux avec 12 demandes", "The first converts better with 12 requests", "الأول أفضل في التحويل لأنه حقق 12 طلبًا"),
            t("Douze est un volume. Pour comparer les taux, divisez chaque volume par son nombre de visites.", "Twelve is a count. Divide each count by the corresponding number of visits.", "العدد 12 يمثل حجم الطلبات. اقسم عدد الطلبات على عدد الزيارات لكل إعلان.")),
          option(false, t("La seconde est plus rentable avec moins de visites", "The second is more profitable with fewer visits", "الثاني أكثر ربحية بزيارات أقل"),
            t("Sans coûts ni ventes, la rentabilité reste inconnue. Mesurez les demandes par visite.", "Without costs and sales, profitability is unknown. Measure requests per visit.", "لا يمكن تحديد الربحية دون معرفة التكاليف والمبيعات. قِس الطلبات نسبةً إلى الزيارات.")),
          option(true, t("La seconde atteint 5 % contre 3 % pour la première", "The second reaches 5% versus 3% for the first", "حقق الثاني 5٪ مقابل 3٪ للأول"),
            t("9 sur 180 donnent 5 % et 12 sur 400 donnent 3 %. Refaites le test avant de généraliser.", "9 out of 180 is 5% and 12 out of 400 is 3%. Repeat the test before generalising.", "9 من 180 تعادل 5٪ و12 من 400 تعادل 3٪. كرر الاختبار قبل تعميم النتيجة.")),
        ],
      },
    ],
  },
];
