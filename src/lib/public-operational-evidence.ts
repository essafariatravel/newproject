import type { UiLocale } from "@/lib/ui-i18n";

/**
 * Public editorial examples of the existing agency workflow.
 * These are not client cases, visa instructions, SLAs or performance claims.
 */
export const PUBLIC_OPERATIONAL_EVIDENCE: Record<UiLocale, {
  kicker: string;
  title: string;
  intro: string;
  screenshotCaption: string;
  screenshotAlt: string;
  scenarios: Array<{ title: string; detail: string }>;
  limits: string;
}> = {
  en: {
    kicker: "Inside the professional workspace",
    title: "From an agency file to a documented follow-up",
    intro: "In the agency workspace you can prepare an application, answer a request for documents and check the latest status. Your team can review the history of each file.",
    screenshotCaption: "The blank application form before a visa service is selected and traveller details are entered.",
    screenshotAlt: "The Trip and traveller step is open, with a destination search and blank traveller fields. Documents and Confirmation follow.",
    scenarios: [
      {
        title: "When a document is missing or unclear",
        detail: "The ESSAFARIA team can request a clarification or an additional supporting document during its review. The agency checks the request and provides the appropriate file through its authorized workspace.",
      },
      {
        title: "When an agency needs a status update",
        detail: "Its authorized users consult the case status and available activity history in the portal, rather than relying on a public page. The visible status records the operational follow-up; it does not constitute a consular decision.",
      },
      {
        title: "Before sending a new request",
        detail: "The agency selects an available service in the private catalogue, verifies the traveller information and required attachments, and can check its agency wallet balance before submission.",
      },
    ],
    limits: "The relevant consular or immigration authority alone decides whether to grant a visa. Requirements, service availability and processing times vary by case; ESSAFARIA does not guarantee approval.",
  },
  fr: {
    kicker: "Au sein de l’espace professionnel",
    title: "Du dossier préparé par l’agence au suivi documenté",
    intro: "Dans votre espace agence, préparez la demande de visa, répondez aux demandes de pièces et consultez l’avancement du dossier. Votre équipe retrouve les échanges au même endroit.",
    screenshotCaption: "Le formulaire vierge, avant le choix de la prestation et la saisie des informations du voyageur.",
    screenshotAlt: "L’étape Voyage et voyageur affiche la recherche de destination et les champs du voyageur encore vides. Viennent ensuite Documents et Confirmation.",
    scenarios: [
      {
        title: "Lorsqu’une pièce manque ou doit être clarifiée",
        detail: "Pendant le contrôle du dossier, l’équipe ESSAFARIA peut demander un justificatif complémentaire ou une précision. L’agence consulte cette demande et transmet le document approprié dans son espace autorisé.",
      },
      {
        title: "Lorsqu’une agence souhaite connaître l’avancement",
        detail: "Ses utilisateurs habilités consultent le statut du dossier et l’historique disponible dans le portail. Ce suivi indique une étape opérationnelle, mais ne représente pas une décision consulaire.",
      },
      {
        title: "Avant l’envoi d’une nouvelle demande",
        detail: "L’agence choisit un service disponible dans le catalogue privé, vérifie les informations du voyageur et les pièces requises, puis peut contrôler le solde de son portefeuille agence avant la soumission.",
      },
    ],
    limits: "Seule l’autorité consulaire ou migratoire compétente décide de la délivrance du visa. Les justificatifs, disponibilités et délais varient selon les dossiers ; ESSAFARIA ne garantit pas l’obtention du visa.",
  },
  ar: {
    kicker: "داخل المساحة المهنية",
    title: "من إعداد ملف الوكالة إلى متابعة موثّقة",
    intro: "يمكن لفريقكم في مساحة الوكالة إعداد طلب التأشيرة والردّ على طلبات الوثائق الإضافية ومراجعة آخر المستجدّات وتتبّع المراسلات المرتبطة بكلّ ملف.",
    screenshotCaption: "استمارة الطلب الفارغة قبل اختيار خدمة التأشيرة وإدخال بيانات المسافر.",
    screenshotAlt: "في خطوة «الرحلة والمسافر» يظهر البحث عن الوجهة وحقول المسافر الفارغة. تليها خطوتا «الوثائق» و«التأكيد».",
    scenarios: [
      {
        title: "عند نقص وثيقة أو الحاجة إلى توضيح",
        detail: "يمكن لفريق ESSAFARIA طلب مستند داعم إضافي أو توضيح أثناء مراجعة الملف. تطّلع الوكالة على الطلب وترسل الوثيقة المناسبة داخل مساحتها المصرّح بها.",
      },
      {
        title: "عندما تحتاج الوكالة إلى معرفة حالة الملف",
        detail: "يراجع المستخدمون المخوّلون حالة الطلب وسجلّ النشاط المتاح في البوابة. تعكس هذه المعلومات المتابعة التشغيلية ولا تُعدّ قراراً قنصلياً.",
      },
      {
        title: "قبل إرسال طلب جديد",
        detail: "تختار الوكالة خدمة متاحة من الفهرس الخاص، وتراجع بيانات المسافر والوثائق المطلوبة، ويمكنها التحقق من رصيد محفظتها قبل تقديم الطلب.",
      },
    ],
    limits: "قرار منح التأشيرة يعود حصراً إلى السلطات القنصلية أو المختصة بالهجرة. تختلف المتطلبات وتوفر الخدمات ومدد المعالجة بحسب الملف، ولا تضمن ESSAFARIA الموافقة على التأشيرة.",
  },
};
