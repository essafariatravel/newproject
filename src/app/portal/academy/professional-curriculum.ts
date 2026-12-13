import type {Locale} from "./curriculum";
import type {LessonBundle} from "./lms-model";
import type {Supplement} from "./content-model";
export const professionalTracks=["advice","travel","business"] as const;
export type ProfessionalTrack=typeof professionalTracks[number];
export const professionalLabels={fr:{advice:"Conseil voyage et formalités",travel:"Production de voyages",business:"Vente et gestion d’agence"},en:{advice:"Travel advice and formalities",travel:"Travel production",business:"Sales and agency management"},ar:{advice:"استشارات السفر والإجراءات",travel:"إنتاج الرحلات",business:"البيع وإدارة الوكالة"}} satisfies Record<Locale,Record<ProfessionalTrack,string>>;
export type ProfessionalCourse={key:string;track:ProfessionalTrack;minutes:number;bundle:LessonBundle};
export const professionalCourses:readonly ProfessionalCourse[]=[
  {
    "key": "extra-v1-qualification",
    "track": "advice",
    "minutes": 15,
    "bundle": {
      "fr": {
        "title": "Conseil client et qualification du besoin",
        "summary": "Structurer un entretien, identifier les contraintes et établir une offre adaptée.",
        "steps": [
          "Avant de chercher un produit, recueillir le motif du voyage, la nationalité, le pays de résidence, les dates, le nombre de personnes, le budget et les contraintes de mobilité. Distinguer les souhaits des obligations : une date flexible n'est pas une échéance impérative. Ne demander que les données nécessaires à cette étape.",
          "Construire deux propositions comparables : destination, dates, prestations incluses et exclues, conditions de modification et prix total. Expliquer les hypothèses et les informations qui restent à confirmer. Noter la préférence du client et obtenir son accord avant tout engagement irréversible.",
          "Cas pratique : une famille souhaite partir dans trois semaines mais n'a pas encore de visa. Préparer une fiche de qualification avec le calendrier, les conditions d'entrée à contrôler, les options flexibles et la prochaine action. Ne pas présenter une réservation non remboursable comme indispensable sans justification."
        ],
        "question": "Un client exige un prix ferme et une garantie de départ avant de communiquer sa nationalité. Quelle réponse adopter ?",
        "choices": [
          "Garantir le départ pour conclure la vente",
          "Qualifier le besoin et vérifier les contraintes avant de confirmer une offre",
          "Réserver immédiatement un billet non modifiable"
        ],
        "correct": 1,
        "explanation": "L'agence doit établir une offre réalisable et transparente. La nationalité et les conditions d'entrée peuvent modifier la faisabilité du voyage.",
        "action": "Retour aux formations"
      },
      "en": {
        "title": "Client consultation and needs assessment",
        "summary": "Structure an interview, identify constraints and prepare a suitable offer.",
        "steps": [
          "Before searching for a product, collect travel purpose, nationality, residence, dates, party size, budget and mobility constraints. Separate preferences from mandatory requirements: flexible dates are not a firm deadline. Request only information necessary at this stage.",
          "Build two comparable proposals: destination, dates, included and excluded services, change conditions and total price. Explain assumptions and details still needing confirmation. Record preferences and obtain approval before any irreversible commitment.",
          "Practice: a family wants to travel in three weeks but has no visa yet. Create a needs sheet with timeline, entry requirements to check, flexible options and next action. Do not present a non-refundable booking as necessary without justification."
        ],
        "question": "A client demands a firm price and guaranteed departure before giving nationality. What should you do?",
        "choices": [
          "Guarantee departure to close the sale",
          "Assess needs and verify constraints before confirming an offer",
          "Immediately book a non-changeable ticket"
        ],
        "correct": 1,
        "explanation": "The agency must prepare a feasible, transparent offer. Nationality and entry conditions may affect feasibility.",
        "action": "Back to training"
      },
      "ar": {
        "title": "استشارة العميل وتحديد احتياجاته",
        "summary": "تنظيم المقابلة وتحديد القيود وإعداد عرض مناسب.",
        "steps": [
          "قبل البحث عن الخدمة، اسأل عن غرض السفر والجنسية وبلد الإقامة والتواريخ وعدد المسافرين والميزانية واحتياجات التنقل. ميز بين التفضيلات والشروط الإلزامية؛ فالتاريخ المرن ليس موعدا نهائيا. اطلب فقط البيانات اللازمة لهذه المرحلة.",
          "أعد عرضين قابلين للمقارنة يشملان الوجهة والتواريخ والخدمات المشمولة وغير المشمولة وشروط التعديل والسعر الإجمالي. وضح الافتراضات وما يحتاج تأكيدا. سجل تفضيل العميل واحصل على موافقته قبل أي التزام غير قابل للتراجع.",
          "حالة تطبيقية: عائلة ترغب في السفر بعد ثلاثة أسابيع دون تأشيرة. أعد بطاقة احتياجات تتضمن الجدول الزمني وشروط الدخول الواجب التحقق منها والخيارات المرنة والخطوة التالية. لا تعرض حجزا غير قابل للاسترداد على أنه إلزامي دون مبرر."
        ],
        "question": "يطلب عميل سعرا نهائيا وضمان السفر قبل الإفصاح عن جنسيته. ما التصرف المناسب؟",
        "choices": [
          "ضمان السفر لإتمام البيع",
          "تحديد الاحتياجات والتحقق من القيود قبل تأكيد العرض",
          "حجز تذكرة غير قابلة للتعديل فورا"
        ],
        "correct": 1,
        "explanation": "يجب إعداد عرض قابل للتنفيذ وشفاف. قد تؤثر الجنسية وشروط الدخول في إمكانية السفر.",
        "action": "العودة إلى التكوين"
      }
    }
  },
  {
    "key": "extra-v1-visa-advice",
    "track": "advice",
    "minutes": 20,
    "bundle": {
      "fr": {
        "title": "Conseil visa et vérification des formalités",
        "summary": "Évaluer la faisabilité sans confondre conseil commercial et décision consulaire.",
        "steps": [
          "Identifier la nationalité, le passeport utilisé, la résidence, le motif, la durée et les escales. Vérifier auprès d'une source officielle compétente les exigences d'entrée, de transit et de dépôt à la date du conseil. Une prestation disponible dans le catalogue n'établit pas l'éligibilité d'un voyageur.",
          "Établir une fiche de dossier : pièces exigées par la prestation, sources datées, validité requise, frais, délais indicatifs, modalités de dépôt et conditions de remboursement. Distinguer frais de service et frais dus à l'autorité. Si une règle est contradictoire ou inconnue, suspendre la confirmation et demander une clarification officielle.",
          "Cas pratique : deux voyageurs ont la même destination mais des nationalités différentes. Construire deux listes de vérification distinctes, sans recopier les conditions de l'un sur l'autre. Expliquer qu'un visa approuvé ne dispense pas de vérifier les autres conditions de voyage."
        ],
        "question": "Une prestation eVisa figure au catalogue mais la nationalité du client n'est pas clairement couverte. Quelle action ?",
        "choices": [
          "Vérifier la source officielle et confirmer l'éligibilité avant de vendre",
          "Appliquer les règles d'un autre client",
          "Promettre le visa puisque la prestation est active"
        ],
        "correct": 0,
        "explanation": "La vérification doit être individualisée et datée. La disponibilité commerciale n'est ni une preuve d'éligibilité ni une garantie de délivrance.",
        "action": "Retour aux formations"
      },
      "en": {
        "title": "Visa advice and travel formalities",
        "summary": "Assess feasibility without confusing commercial advice with a consular decision.",
        "steps": [
          "Identify nationality, passport used, residence, purpose, duration and connections. Check entry, transit and application requirements against the competent official source on the date of advice. A service in the catalogue does not establish a traveller's eligibility.",
          "Create a case sheet: service-specific documents, dated sources, required validity, fees, indicative times, submission process and refund terms. Separate service fees from authority fees. If a rule is conflicting or unknown, pause confirmation and seek official clarification.",
          "Practice: two travellers have the same destination but different nationalities. Build separate verification lists without copying one person's requirements to the other. Explain that visa approval does not remove the need to check other travel conditions."
        ],
        "question": "An eVisa service is listed but the client's nationality is not clearly covered. What should you do?",
        "choices": [
          "Verify the official source and confirm eligibility before selling",
          "Apply another customer's rules",
          "Promise the visa because the service is active"
        ],
        "correct": 0,
        "explanation": "Verification must be individual and dated. Commercial availability is neither proof of eligibility nor a guarantee of issuance.",
        "action": "Back to training"
      },
      "ar": {
        "title": "استشارات التأشيرة والتحقق من الإجراءات",
        "summary": "تقييم إمكانية السفر دون الخلط بين الاستشارة التجارية والقرار القنصلي.",
        "steps": [
          "حدد الجنسية وجواز السفر المستخدم والإقامة والغرض والمدة ومحطات العبور. تحقق من شروط الدخول والعبور والإيداع عبر المصدر الرسمي المختص بتاريخ تقديم الاستشارة. وجود الخدمة في الدليل لا يثبت أهلية المسافر.",
          "أعد بطاقة ملف تشمل الوثائق المطلوبة للخدمة والمصادر المؤرخة والصلاحية والرسوم والمدد التقديرية وإجراءات الإيداع والاسترداد. ميز بين رسوم الخدمة ورسوم السلطة. عند تضارب القواعد أو غيابها، أوقف التأكيد واطلب توضيحا رسميا.",
          "حالة تطبيقية: مسافران إلى الوجهة نفسها بجنسيتين مختلفتين. أعد قائمتين مستقلتين للتحقق دون نسخ شروط أحدهما للآخر. وضح أن الموافقة على التأشيرة لا تعفي من التحقق من شروط السفر الأخرى."
        ],
        "question": "خدمة تأشيرة إلكترونية موجودة في الدليل لكن جنسية العميل غير مشمولة بوضوح. ماذا تفعل؟",
        "choices": [
          "التحقق من المصدر الرسمي وتأكيد الأهلية قبل البيع",
          "تطبيق شروط عميل آخر",
          "ضمان التأشيرة لأن الخدمة نشطة"
        ],
        "correct": 0,
        "explanation": "يجب أن يكون التحقق فرديا ومؤرخا. توفر الخدمة تجاريا لا يثبت الأهلية ولا يضمن صدور التأشيرة.",
        "action": "العودة إلى التكوين"
      }
    }
  },
  {
    "key": "extra-v1-document-quality",
    "track": "advice",
    "minutes": 15,
    "bundle": {
      "fr": {
        "title": "Contrôle qualité et confidentialité des dossiers",
        "summary": "Appliquer un contrôle documentaire structuré et protéger les données.",
        "steps": [
          "Comparer chaque identité avec le document d'origine : orthographe, ordre des noms, date de naissance, numéro, nationalité et validité. Vérifier la qualité du scan, l'intégralité des pages requises et l'absence de document d'un autre client. Ne jamais corriger une donnée officielle dans une image pour la faire correspondre au formulaire.",
          "Utiliser une checklist spécifique à la prestation avec les statuts reçu, contrôlé, à remplacer et non applicable. En cas d'écart, demander la pièce correcte et noter l'action. Une deuxième lecture indépendante est utile pour les dossiers complexes ; ne pas stocker les passeports dans des canaux publics ou non autorisés.",
          "Cas pratique : un passeport net, une photo trop claire et un justificatif comportant un nom différent. Préparer un retour précis pour chaque anomalie, expliquer les corrections attendues et ne transmettre le dossier que lorsque les pièces nécessaires ont été vérifiées."
        ],
        "question": "Le nom du justificatif diffère du passeport. Que faire ?",
        "choices": [
          "Modifier le justificatif avec un logiciel",
          "Ignorer l'écart si le client est pressé",
          "Demander une clarification et une pièce authentique appropriée"
        ],
        "correct": 2,
        "explanation": "Les pièces officielles doivent rester authentiques. Un écart d'identité doit être résolu avant la soumission.",
        "action": "Retour aux formations"
      },
      "en": {
        "title": "Document quality and confidentiality",
        "summary": "Use a structured document review and protect customer information.",
        "steps": [
          "Compare identity with the original document: spelling, name order, birth date, number, nationality and validity. Check scan quality, completeness of required pages and absence of another customer's document. Never alter official data in an image to match a form.",
          "Use a service-specific checklist with received, checked, replacement required and not applicable statuses. When a mismatch occurs, request the correct document and record the action. Independent second review helps complex cases; never store passports in public or unauthorized channels.",
          "Practice: a clear passport, an overexposed photo and supporting evidence bearing a different name. Prepare precise feedback for each issue, explain the needed replacements and transmit only after checking necessary documents."
        ],
        "question": "The supporting document name differs from the passport. What should you do?",
        "choices": [
          "Alter the document using software",
          "Ignore the mismatch if the customer is in a hurry",
          "Seek clarification and appropriate authentic evidence"
        ],
        "correct": 2,
        "explanation": "Official documents must remain authentic. Identity discrepancies need resolution before submission.",
        "action": "Back to training"
      },
      "ar": {
        "title": "جودة الوثائق وسرية الملفات",
        "summary": "تطبيق مراقبة منظمة للوثائق وحماية بيانات العملاء.",
        "steps": [
          "قارن الهوية بالوثيقة الأصلية: الإملاء وترتيب الأسماء وتاريخ الميلاد والرقم والجنسية والصلاحية. تحقق من وضوح المسح واكتمال الصفحات المطلوبة وعدم وجود وثيقة لعميل آخر. لا تعدل بيانات وثيقة رسمية في صورة لتطابق استمارة.",
          "استعمل قائمة خاصة بالخدمة بحالات مستلمة ومراجعة وتحتاج استبدالا وغير منطبقة. عند وجود اختلاف اطلب الوثيقة الصحيحة وسجل الإجراء. تساعد المراجعة المستقلة الثانية في الملفات المعقدة؛ لا تخزن جوازات السفر في قنوات عامة أو غير مصرح بها.",
          "حالة تطبيقية: جواز واضح وصورة شديدة الإضاءة ووثيقة باسم مختلف. أعد ملاحظات دقيقة لكل خلل واشرح المطلوب استبداله ولا ترسل الملف إلا بعد مراجعة الوثائق اللازمة."
        ],
        "question": "اسم الوثيقة الداعمة مختلف عن جواز السفر. ماذا تفعل؟",
        "choices": [
          "تعديل الوثيقة ببرنامج",
          "تجاهل الاختلاف بسبب استعجال العميل",
          "طلب توضيح ووثيقة أصلية مناسبة"
        ],
        "correct": 2,
        "explanation": "يجب الحفاظ على أصالة الوثائق الرسمية وحل اختلافات الهوية قبل الإيداع.",
        "action": "العودة إلى التكوين"
      }
    }
  },
  {
    "key": "extra-v1-ticketing",
    "track": "travel",
    "minutes": 20,
    "bundle": {
      "fr": {
        "title": "Billetterie aérienne : devis et règles tarifaires",
        "summary": "Lire une offre aérienne, comparer le coût réel et maîtriser les engagements.",
        "steps": [
          "Lire les segments, aéroports, dates locales, correspondances, transporteur opérant, franchise bagages et type de billet. Vérifier le nom du passager selon les règles du transporteur et les documents. Une correspondance peut nécessiter un contrôle des formalités de transit ; ne pas déduire ces conditions de la seule durée de l'escale.",
          "Comparer les offres sur une même base : prix total, bagages, frais éventuels, conditions de modification, remboursement, no-show et délai d'émission. Distinguer réservation, émission et confirmation. Les règles tarifaires et disponibilités doivent être relues auprès de la source de distribution au moment de l'émission.",
          "Cas chiffré fictif : offre A 42 000 DA sans bagage, supplément bagage 8 000 DA ; offre B 48 000 DA avec bagage. Pour un client qui en a besoin, A revient à 50 000 DA contre 48 000 DA pour B. Avant de recommander B, comparer également les horaires, conditions et correspondances."
        ],
        "question": "Le client a besoin d'un bagage. Quelle comparaison est correcte dans le cas fictif ?",
        "choices": [
          "A est moins chère car 42 000 DA < 48 000 DA",
          "B coûte 2 000 DA de moins, sous réserve des autres conditions",
          "Les offres sont identiques"
        ],
        "correct": 1,
        "explanation": "Comparer le coût total réellement nécessaire : 42 000 + 8 000 = 50 000 DA, contre 48 000 DA.",
        "action": "Retour aux formations"
      },
      "en": {
        "title": "Air ticketing: quotes and fare rules",
        "summary": "Read air offers, compare actual total cost and manage commitments.",
        "steps": [
          "Review segments, airports, local dates, connections, operating carrier, baggage allowance and ticket type. Verify passenger names against carrier rules and documents. Connections may require transit checks; do not infer these from layover duration alone.",
          "Compare on the same basis: total price, baggage, possible fees, changes, refunds, no-show rules and ticketing deadline. Distinguish reservation, ticket issuance and confirmation. Recheck fare rules and availability with the distribution source at issuance.",
          "Fictional exercise: offer A is DZD 42,000 without baggage, plus DZD 8,000 for a bag; B is DZD 48,000 with baggage. A costs DZD 50,000 versus B at DZD 48,000 for this customer. Before recommending B, compare timing, conditions and connections too."
        ],
        "question": "The client needs a bag. Which comparison is correct in the example?",
        "choices": [
          "A is cheaper because 42,000 is less than 48,000",
          "B costs DZD 2,000 less, subject to other conditions",
          "Both offers are identical"
        ],
        "correct": 1,
        "explanation": "Compare the required total cost: 42,000 + 8,000 = 50,000 DZD versus 48,000 DZD.",
        "action": "Back to training"
      },
      "ar": {
        "title": "تذاكر الطيران: العروض وقواعد الأسعار",
        "summary": "قراءة عرض الطيران ومقارنة التكلفة الفعلية والتحكم في الالتزامات.",
        "steps": [
          "راجع المقاطع والمطارات والتواريخ المحلية والربط والناقل المشغل والأمتعة ونوع التذكرة. تحقق من اسم المسافر وفق قواعد الناقل ووثائقه. قد تتطلب محطات الربط التحقق من شروط العبور؛ لا تستنتجها من مدة التوقف وحدها.",
          "قارن على أساس واحد: السعر الإجمالي والأمتعة والرسوم المحتملة وشروط التغيير والاسترداد وعدم الحضور وآخر أجل للإصدار. ميز بين الحجز وإصدار التذكرة والتأكيد. أعد التحقق من القواعد والتوفر عند الإصدار من مصدر التوزيع.",
          "تمرين افتراضي: العرض أ بسعر 42000 دج دون أمتعة مع إضافة 8000 دج للحقيبة، والعرض ب بسعر 48000 دج مع الأمتعة. للعميل المحتاج إليها يصبح أ 50000 دج مقابل 48000 دج لب. قارن أيضا التوقيت والشروط والربط."
        ],
        "question": "يحتاج العميل حقيبة. ما المقارنة الصحيحة في المثال؟",
        "choices": [
          "أ أرخص لأن 42000 أقل من 48000",
          "ب أقل بـ2000 دج مع مراعاة بقية الشروط",
          "العرضان متطابقان"
        ],
        "correct": 1,
        "explanation": "قارن التكلفة المطلوبة فعلا: 42000 + 8000 = 50000 دج مقابل 48000 دج.",
        "action": "العودة إلى التكوين"
      }
    }
  },
  {
    "key": "extra-v1-hotels",
    "track": "travel",
    "minutes": 15,
    "bundle": {
      "fr": {
        "title": "Hôtellerie : sélection et distribution B2B",
        "summary": "Lire un tarif hôtelier et sécuriser les informations de réservation.",
        "steps": [
          "Définir les besoins : localisation, nombre de chambres, adultes/enfants avec âges, dates, accessibilité, type de lit et régime repas. Vérifier les horaires d'arrivée et de départ, les taxes et suppléments éventuels, ainsi que les conditions propres à l'établissement ou au distributeur.",
          "Comparer tarif net et prix de vente, devise, politique d'annulation, heure limite et garantie de réservation. Vérifier que le montant est par chambre ou pour l'ensemble du séjour, et que l'occupation correspond à l'offre. Ne pas confondre disponibilité affichée et confirmation définitive.",
          "Cas pratique : hôtel A à 18 000 DA par nuit, 3 nuits, non remboursable ; hôtel B à 20 000 DA par nuit, annulable selon conditions. Coûts fictifs 54 000 et 60 000 DA. Si les dates sont incertaines, présenter le surcoût de 6 000 DA et expliquer précisément la fenêtre d'annulation avant accord."
        ],
        "question": "Le client hésite sur ses dates. Que faut-il comparer en priorité ?",
        "choices": [
          "Seulement la catégorie en étoiles",
          "Uniquement la photo de la chambre",
          "Prix total et conditions d'annulation réellement applicables"
        ],
        "correct": 2,
        "explanation": "Le tarif le plus bas n'est pas nécessairement adapté. Les conditions de flexibilité et le prix total doivent être explicités.",
        "action": "Retour aux formations"
      },
      "en": {
        "title": "Hotel sourcing and B2B distribution",
        "summary": "Read hotel rates and secure booking information.",
        "steps": [
          "Define needs: location, rooms, adults and children with ages, dates, accessibility, bed type and meal plan. Check arrival/departure times, possible taxes and supplements, and property or supplier-specific terms.",
          "Compare net rate and selling price, currency, cancellation policy, cutoff and booking guarantee. Check whether the amount is per room or entire stay and whether occupancy matches. Displayed availability is not final confirmation.",
          "Practice: hotel A is DZD 18,000 per night for three nights, non-refundable; B is DZD 20,000 per night, cancellable under conditions. Fictional totals are 54,000 and 60,000 DZD. If dates are uncertain, present the 6,000 DZD difference and explain the actual cancellation window before approval."
        ],
        "question": "The customer is uncertain about dates. What should be compared first?",
        "choices": [
          "Only the star category",
          "Only the room photo",
          "Total price and applicable cancellation conditions"
        ],
        "correct": 2,
        "explanation": "The lowest rate is not necessarily suitable. Explain flexibility conditions and total price.",
        "action": "Back to training"
      },
      "ar": {
        "title": "الفنادق والتوزيع بين الوكالات",
        "summary": "قراءة أسعار الفنادق وتأمين معلومات الحجز.",
        "steps": [
          "حدد الاحتياجات: الموقع والغرف وعدد البالغين والأطفال وأعمارهم والتواريخ وإمكانية الوصول ونوع السرير والوجبات. تحقق من أوقات الدخول والخروج والضرائب والإضافات المحتملة وشروط الفندق أو الموزع.",
          "قارن السعر الصافي وسعر البيع والعملة وسياسة الإلغاء وآخر أجل والضمان. تحقق هل المبلغ للغرفة أم للإقامة كاملة وهل الإشغال مطابق للعرض. التوفر المعروض لا يعني التأكيد النهائي.",
          "حالة تطبيقية: الفندق أ بـ18000 دج لليلة لثلاث ليال غير قابل للاسترداد؛ ب بـ20000 دج لليلة وقابل للإلغاء حسب الشروط. المجموع الافتراضي 54000 و60000 دج. عند عدم ثبات التواريخ اشرح فرق 6000 دج ومدة الإلغاء الفعلية قبل الموافقة."
        ],
        "question": "العميل غير متأكد من تواريخه. ما المقارنة ذات الأولوية؟",
        "choices": [
          "عدد النجوم فقط",
          "صورة الغرفة فقط",
          "السعر الإجمالي وشروط الإلغاء المطبقة"
        ],
        "correct": 2,
        "explanation": "أقل سعر ليس بالضرورة الأنسب. يجب توضيح المرونة والسعر الإجمالي.",
        "action": "العودة إلى التكوين"
      }
    }
  },
  {
    "key": "extra-v1-packages",
    "track": "travel",
    "minutes": 20,
    "bundle": {
      "fr": {
        "title": "Conception d'un séjour et forfait touristique",
        "summary": "Construire un programme cohérent, chiffrer les prestations et limiter les risques.",
        "steps": [
          "Concevoir un itinéraire jour par jour : arrivée, transferts, hébergement, activités, temps libres et départ. Vérifier les horaires et la faisabilité avec les fournisseurs ; prévoir une marge pour les retards. Adapter le programme aux capacités et besoins des voyageurs plutôt qu'empiler des visites.",
          "Construire une fiche de coûts par prestation et par voyageur : transport, nuitées, transferts, activités, accompagnement, taxes et éventuels imprévus. Séparer coûts fixes et variables. Définir inclusions, exclusions, échéances de paiement, conditions d'annulation et minimum de participants si pertinent.",
          "Cas fictif : transport commun 60 000 DA, hébergement et activités 24 000 DA par personne, 10 voyageurs. Coût par personne : 6 000 + 24 000 = 30 000 DA. À huit voyageurs, le coût fixe devient 7 500 DA par personne. Recalculer avant d'annoncer un prix ferme."
        ],
        "question": "Si le groupe passe de dix à huit, quel coût par personne obtient-on dans l'exemple ?",
        "choices": [
          "31 500 DA",
          "30 000 DA",
          "24 000 DA"
        ],
        "correct": 0,
        "explanation": "Le coût commun est réparti sur huit personnes : 60 000/8 + 24 000 = 31 500 DA. Les autres coûts et conditions restent à vérifier.",
        "action": "Retour aux formations"
      },
      "en": {
        "title": "Itinerary and travel package design",
        "summary": "Build a coherent itinerary, price services and limit risks.",
        "steps": [
          "Design a day-by-day itinerary: arrival, transfers, accommodation, activities, free time and departure. Verify schedules and feasibility with suppliers; allow for delays. Adapt the programme to travellers' needs and abilities rather than stacking visits.",
          "Build a cost sheet by service and traveller: transport, nights, transfers, activities, escort, taxes and potential contingency. Separate fixed and variable costs. Specify inclusions, exclusions, payment deadlines, cancellation terms and minimum participants if relevant.",
          "Fictional case: shared transport DZD 60,000, accommodation and activities DZD 24,000 per person, ten travellers. Cost per person: 6,000 + 24,000 = 30,000 DZD. At eight travellers the fixed cost becomes 7,500 DZD per person. Recalculate before quoting a firm price."
        ],
        "question": "If the group drops from ten to eight, what is the example cost per person?",
        "choices": [
          "DZD 31,500",
          "DZD 30,000",
          "DZD 24,000"
        ],
        "correct": 0,
        "explanation": "Shared cost is allocated to eight: 60,000/8 + 24,000 = 31,500 DZD. Check other costs and conditions.",
        "action": "Back to training"
      },
      "ar": {
        "title": "تصميم برنامج إقامة وباقة سياحية",
        "summary": "إنشاء برنامج متناسق وحساب تكلفة الخدمات وتقليل المخاطر.",
        "steps": [
          "صمم برنامجا يوميا: الوصول والتنقل والإقامة والأنشطة والوقت الحر والمغادرة. تحقق من التوقيت وإمكانية التنفيذ مع الموردين واترك هامشا للتأخير. كيف البرنامج مع قدرات واحتياجات المسافرين بدل تكديس الزيارات.",
          "أنشئ بطاقة تكلفة لكل خدمة ومسافر: النقل والليالي والتنقل والأنشطة والمرافقة والضرائب والطوارئ المحتملة. افصل التكاليف الثابتة والمتغيرة. حدد المشمول والمستثنى وآجال الدفع والإلغاء والحد الأدنى للمشاركين عند الحاجة.",
          "حالة افتراضية: نقل مشترك 60000 دج وإقامة وأنشطة 24000 دج للفرد مع عشرة مسافرين. تكلفة الفرد 6000 + 24000 = 30000 دج. عند ثمانية مسافرين تصبح حصة التكلفة الثابتة 7500 دج. أعد الحساب قبل إعلان سعر نهائي."
        ],
        "question": "إذا انخفض عدد المجموعة من عشرة إلى ثمانية، فما تكلفة الفرد في المثال؟",
        "choices": [
          "31500 دج",
          "30000 دج",
          "24000 دج"
        ],
        "correct": 0,
        "explanation": "توزع التكلفة المشتركة على ثمانية: 60000/8 + 24000 = 31500 دج. تحقق من بقية التكاليف والشروط.",
        "action": "العودة إلى التكوين"
      }
    }
  },
  {
    "key": "extra-v1-pricing",
    "track": "business",
    "minutes": 20,
    "bundle": {
      "fr": {
        "title": "Tarification, marge et rentabilité d'une agence",
        "summary": "Distinguer marge sur vente, majoration du coût et dépenses de distribution.",
        "steps": [
          "Établir le coût direct complet : fournisseur, frais de paiement, commissions éventuelles, change réellement applicable et autres coûts imputables. Vérifier le traitement des taxes avec la comptabilité. Ne pas confondre encaissement client et bénéfice : les charges fixes restent à couvrir.",
          "Calculer la marge brute en montant : prix de vente moins coût direct. Taux de marge sur vente = marge / prix de vente. Taux de majoration sur coût = marge / coût. Définir un prix cible selon les coûts, le risque, les conditions et le positionnement commercial.",
          "Cas fictif : coût direct 80 000 DA, prix de vente 100 000 DA. Marge brute 20 000 DA, soit 20 % du prix de vente et 25 % du coût. Une remise de 10 000 DA laisse 10 000 DA de marge brute sur 90 000 DA de vente, avant charges fixes."
        ],
        "question": "Dans le cas à 80 000 DA de coût et 100 000 DA de vente, quel est le taux de marge sur vente ?",
        "choices": [
          "25 %",
          "20 %",
          "80 %"
        ],
        "correct": 1,
        "explanation": "20 000/100 000 = 20 %. La majoration sur coût est différente : 20 000/80 000 = 25 %.",
        "action": "Retour aux formations"
      },
      "en": {
        "title": "Agency pricing, margin and profitability",
        "summary": "Distinguish sales margin, markup and distribution costs.",
        "steps": [
          "Determine full direct cost: supplier, payment fees, commissions, actual applicable exchange cost and other attributable expenses. Verify tax handling with accounting. Customer receipts are not profit; overhead remains to be covered.",
          "Calculate gross margin amount: selling price less direct cost. Margin on sales = margin / selling price. Markup on cost = margin / cost. Set a target price considering costs, risk, conditions and commercial positioning.",
          "Fictional example: direct cost DZD 80,000, sale DZD 100,000. Gross margin DZD 20,000, or 20% of sales and 25% markup. A DZD 10,000 discount leaves DZD 10,000 gross margin on DZD 90,000 sales, before overhead."
        ],
        "question": "At DZD 80,000 cost and DZD 100,000 sales, what is the sales margin rate?",
        "choices": [
          "25%",
          "20%",
          "80%"
        ],
        "correct": 1,
        "explanation": "20,000/100,000 = 20%. Markup is different: 20,000/80,000 = 25%.",
        "action": "Back to training"
      },
      "ar": {
        "title": "التسعير والهامش وربحية الوكالة",
        "summary": "التمييز بين هامش المبيعات والزيادة على التكلفة وتكاليف التوزيع.",
        "steps": [
          "حدد التكلفة المباشرة الكاملة: المورد ورسوم الدفع والعمولات وتكلفة الصرف المطبقة فعليا والمصاريف المنسوبة للخدمة. تحقق من معالجة الضرائب مع المحاسبة. المقبوضات ليست ربحا؛ تبقى المصاريف الثابتة واجبة التغطية.",
          "احسب مبلغ الهامش الإجمالي: سعر البيع ناقص التكلفة المباشرة. نسبة الهامش على المبيعات = الهامش / سعر البيع. نسبة الزيادة على التكلفة = الهامش / التكلفة. حدد السعر حسب التكلفة والمخاطر والشروط والتموقع التجاري.",
          "مثال افتراضي: تكلفة 80000 دج وبيع 100000 دج. الهامش 20000 دج، أي 20% من البيع و25% زيادة على التكلفة. خصم 10000 دج يترك هامشا إجماليا 10000 دج من بيع 90000 دج قبل المصاريف الثابتة."
        ],
        "question": "عند تكلفة 80000 دج وبيع 100000 دج، ما نسبة الهامش على المبيعات؟",
        "choices": [
          "25%",
          "20%",
          "80%"
        ],
        "correct": 1,
        "explanation": "20000/100000 = 20%. الزيادة على التكلفة مختلفة: 20000/80000 = 25%.",
        "action": "العودة إلى التكوين"
      }
    }
  },
  {
    "key": "extra-v1-sales",
    "track": "business",
    "minutes": 15,
    "bundle": {
      "fr": {
        "title": "Vente consultative et fidélisation",
        "summary": "Transformer une demande en offre claire et développer la relation client.",
        "steps": [
          "Poser des questions ouvertes sur les priorités, reformuler le besoin et expliquer les compromis prix, confort et flexibilité. Présenter une option principale et une alternative comparable. Préciser ce qui est confirmé et ce qui reste sous réserve du fournisseur.",
          "Traiter l'objection en identifiant son origine : budget, confiance, délai ou conditions. Détailler la valeur du service et proposer une alternative réaliste, sans pression ni garantie infondée. Présenter uniquement les prestations complémentaires utiles et obtenir l'accord du client.",
          "Cas pratique : un client trouve un tarif moins cher en ligne. Comparer les inclusions, bagages, conditions et accompagnement plutôt que dénigrer le concurrent. Préparer un message récapitulatif et une relance commerciale uniquement dans le respect des préférences du client."
        ],
        "question": "Le concurrent affiche un prix inférieur. Quelle approche est professionnelle ?",
        "choices": [
          "Dénigrer le concurrent",
          "Promettre systématiquement de battre son prix",
          "Comparer les conditions et proposer une alternative transparente"
        ],
        "correct": 2,
        "explanation": "La vente consultative repose sur une comparaison vérifiable et une proposition adaptée, pas sur une promesse incontrôlée.",
        "action": "Retour aux formations"
      },
      "en": {
        "title": "Consultative sales and customer loyalty",
        "summary": "Turn a request into a clear offer and build client relationships.",
        "steps": [
          "Ask open questions about priorities, restate needs and explain trade-offs between price, comfort and flexibility. Present a main option and comparable alternative. State what is confirmed and what is subject to supplier availability.",
          "Handle objections by finding the cause: budget, trust, time or conditions. Explain service value and offer a realistic alternative without pressure or unsupported guarantees. Offer only relevant complementary services and obtain consent.",
          "Practice: a client finds a lower rate online. Compare inclusions, baggage, terms and support rather than criticizing a competitor. Prepare a clear recap and follow up commercially only in line with client preferences."
        ],
        "question": "A competitor advertises a lower price. What is a professional response?",
        "choices": [
          "Criticize the competitor",
          "Always promise to beat the price",
          "Compare terms and offer a transparent alternative"
        ],
        "correct": 2,
        "explanation": "Consultative selling uses verifiable comparisons and tailored proposals, not uncontrolled promises.",
        "action": "Back to training"
      },
      "ar": {
        "title": "البيع الاستشاري وولاء العملاء",
        "summary": "تحويل الطلب إلى عرض واضح وتطوير العلاقة مع العميل.",
        "steps": [
          "اطرح أسئلة مفتوحة عن الأولويات وأعد صياغة الاحتياجات واشرح المفاضلة بين السعر والراحة والمرونة. قدم خيارا أساسيا وآخر قابلا للمقارنة. وضح ما هو مؤكد وما يخضع لتوفر المورد.",
          "حدد مصدر الاعتراض: الميزانية أو الثقة أو الأجل أو الشروط. اشرح قيمة الخدمة واقترح بديلا واقعيا دون ضغط أو ضمان غير مؤكد. اعرض الخدمات التكميلية المفيدة فقط واحصل على الموافقة.",
          "حالة تطبيقية: وجد العميل سعرا أقل على الإنترنت. قارن المشمول والأمتعة والشروط والمرافقة بدل الإساءة للمنافس. أعد رسالة تلخيص ومتابعة تجارية تحترم تفضيلات العميل."
        ],
        "question": "يعرض منافس سعرا أقل. ما الرد المهني؟",
        "choices": [
          "الإساءة للمنافس",
          "الوعد دائما بسعر أقل",
          "مقارنة الشروط وتقديم بديل شفاف"
        ],
        "correct": 2,
        "explanation": "يعتمد البيع الاستشاري على مقارنة قابلة للتحقق وعرض مناسب وليس وعدا غير مضبوط.",
        "action": "العودة إلى التكوين"
      }
    }
  },
  {
    "key": "extra-v1-after-sales",
    "track": "business",
    "minutes": 15,
    "bundle": {
      "fr": {
        "title": "Service après-vente, incidents et réclamations",
        "summary": "Organiser une réponse professionnelle aux modifications, annulations et incidents.",
        "steps": [
          "Identifier le dossier, la prestation, le fournisseur, la nature du problème, l'urgence et les preuves utiles. Accuser réception sans promettre un résultat. Prioriser la sécurité du voyageur et les départs imminents ; utiliser les canaux autorisés du fournisseur.",
          "Vérifier les conditions contractuelles, les options réellement disponibles, les coûts et les délais indicatifs. Présenter les alternatives au client et obtenir son accord avant toute action payante. Documenter les échanges, les références, les dates et les engagements, sans divulguer les données d'autres clients.",
          "Cas pratique : un vol est modifié et le client risque de manquer un transfert. Contrôler le nouvel horaire, contacter le fournisseur du transfert et présenter les options. Faire un suivi écrit jusqu'à résolution. Après clôture, analyser la cause et adapter la procédure interne."
        ],
        "question": "Un client demande un remboursement immédiat après une annulation. Quelle première réponse ?",
        "choices": [
          "Accuser réception, vérifier les conditions et expliquer les prochaines étapes",
          "Garantir un remboursement intégral le jour même",
          "Ignorer jusqu'à la réponse du fournisseur"
        ],
        "correct": 0,
        "explanation": "Une réponse rapide et documentée est essentielle, mais le remboursement dépend des conditions et du traitement applicable.",
        "action": "Retour aux formations"
      },
      "en": {
        "title": "After-sales service, incidents and complaints",
        "summary": "Manage changes, cancellations and incidents professionally.",
        "steps": [
          "Identify booking, service, supplier, issue, urgency and useful evidence. Acknowledge receipt without guaranteeing an outcome. Prioritize traveller safety and imminent departures; use authorized supplier channels.",
          "Verify contractual terms, actual options, costs and indicative timelines. Explain alternatives and obtain approval before any chargeable action. Document exchanges, references, dates and commitments without disclosing other customers' data.",
          "Practice: a flight changes and a client may miss a transfer. Check the new timing, contact the transfer supplier and present options. Follow up in writing until resolution. After closure, analyze causes and adjust the internal process."
        ],
        "question": "A client demands an immediate refund after cancellation. What is the first response?",
        "choices": [
          "Acknowledge, check terms and explain next steps",
          "Guarantee a full refund the same day",
          "Ignore until the supplier responds"
        ],
        "correct": 0,
        "explanation": "A prompt documented response matters, but refunds depend on applicable terms and processing.",
        "action": "Back to training"
      },
      "ar": {
        "title": "خدمة ما بعد البيع والحوادث والشكاوى",
        "summary": "إدارة التعديلات والإلغاءات والحوادث بمهنية.",
        "steps": [
          "حدد الحجز والخدمة والمورد والمشكلة والاستعجال والأدلة المفيدة. أكد الاستلام دون ضمان النتيجة. أعط الأولوية لسلامة المسافر والمغادرات القريبة واستعمل قنوات المورد المعتمدة.",
          "تحقق من الشروط التعاقدية والخيارات الفعلية والتكاليف والمدد التقديرية. اعرض البدائل واحصل على الموافقة قبل أي إجراء مدفوع. وثق المراسلات والمراجع والتواريخ والالتزامات دون كشف بيانات عملاء آخرين.",
          "حالة تطبيقية: تغير موعد رحلة وقد يفوت العميل النقل. تحقق من التوقيت الجديد واتصل بمورد النقل واعرض الخيارات. تابع كتابيا حتى الحل. بعد الإغلاق حلل السبب وحسن الإجراء الداخلي."
        ],
        "question": "يطلب العميل استردادا فوريا بعد الإلغاء. ما الرد الأول؟",
        "choices": [
          "تأكيد الاستلام والتحقق من الشروط وشرح الخطوات التالية",
          "ضمان استرداد كامل في اليوم نفسه",
          "التجاهل حتى يرد المورد"
        ],
        "correct": 0,
        "explanation": "الرد السريع والموثق مهم لكن الاسترداد يتوقف على الشروط والمعالجة المطبقة.",
        "action": "العودة إلى التكوين"
      }
    }
  }
];
export function professionalPreview(locale:Locale):Supplement[]{return professionalCourses.map(c=>({key:c.key,version:1,lesson:c.bundle[locale],completed:false}))}
export function courseMeta(key:string){return professionalCourses.find(c=>c.key===key)}
