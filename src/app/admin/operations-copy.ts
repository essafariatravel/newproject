import type { UiLocale } from "@/lib/ui-locale-values";

const labels = {
  overview: ["Operations overview", "Pilotage des opérations", "نظرة عامة على العمليات"],
  lastMonth: ["Files created in the last 30 days", "Dossiers créés sur 30 jours", "ملفات أُنشئت خلال آخر 30 يومًا"],
  pending: ["Pending registrations", "Inscriptions en attente", "طلبات تسجيل معلّقة"],
  inReview: ["Registrations under review or awaiting information", "Inscriptions à l’étude ou à compléter", "تسجيلات قيد المراجعة أو تنتظر معلومات"],
  documents: ["Latest documents awaiting review on open files", "Dernières versions à vérifier sur dossiers ouverts", "أحدث نسخ الوثائق بانتظار المراجعة في الملفات المفتوحة"],
  workload: ["Team workload", "Charge par agent", "عبء العمل حسب الموظف"],
  assigned: ["Open files assigned", "Dossiers ouverts attribués", "ملفات مفتوحة مسندة"],
  handling: ["Officers with open files", "Agents avec des dossiers ouverts", "موظفون لديهم ملفات مفتوحة"],
  worklist: ["Priority files", "Dossiers prioritaires", "الملفات ذات الأولوية"],
  ranking: [
    "Up to 8 files from intake to embassy submission, by priority then oldest creation date.",
    "Jusqu’à 8 dossiers du dépôt à l’envoi à l’ambassade, par priorité puis du plus ancien au plus récent.",
    "حتى 8 ملفات من الإيداع إلى الإرسال للسفارة، حسب الأولوية ثم من الأقدم إنشاءً."
  ],
  noPriority: ["No files in this queue", "Aucun dossier dans cette file", "لا توجد ملفات في هذه القائمة"],
  age: ["7+ days in status", "Même statut depuis 7 j ou plus", "بنفس الحالة منذ 7 أيام أو أكثر"],
  age3: ["3+ days", "3 jours ou plus", "3 أيام أو أكثر"],
  age7: ["7+ days", "7 jours ou plus", "7 أيام أو أكثر"],
  waiting: ["Waiting for the agency", "En attente de l’agence", "بانتظار الوكالة"],
  noOwner: ["No officer", "Sans agent", "دون موظف"],
  unnamed: ["Officer name unavailable", "Nom de l’agent indisponible", "اسم الموظف غير متاح"],
  unknownTime: ["Check dates", "Dates à vérifier", "تحقّق من التواريخ"],
  noApplicant: ["No traveller on file", "Aucun voyageur enregistré", "لا يوجد مسافر مسجّل"],
  noFiles: ["No documents on file", "Aucun document enregistré", "لا توجد وثائق مسجّلة"],
  allStates: [
    "The urgent and unassigned counts exclude final decisions. Their lists include all statuses.",
    "Les compteurs Urgent et Sans agent excluent les décisions finales. Les listes incluent tous les statuts.",
    "لا تشمل أعداد الملفات العاجلة وغير المسندة القرارات النهائية. تعرض القوائم جميع الحالات."
  ],
  reviewFiles: ["Files to check", "Dossiers à vérifier", "ملفات للمراجعة"],
  ageRule: [
    "Waiting time runs from the latest entry into the current status or, if unavailable, from creation. The 7-day marker is a review cue.",
    "L’attente est calculée depuis le dernier passage au statut actuel ou, à défaut, depuis la création. Le repère de 7 jours invite à vérifier le dossier.",
    "تُحسب مدة الانتظار من آخر انتقال إلى الحالة الحالية أو من تاريخ الإنشاء عند غياب السجل. علامة 7 أيام تذكير بالمراجعة."
  ],
  groups: ["Groups", "Groupes", "المجموعات"],
  advanced: ["Search and filters", "Recherche et filtres", "البحث والتصفية"],
  remove: ["Remove filter", "Retirer le filtre", "إزالة عامل التصفية"],
  refine: ["Combine filters", "Combiner les filtres", "دمج عوامل التصفية"],
  selected: ["Selected on this page", "Sélection sur cette page", "المحدد في هذه الصفحة"],
  selectionHint: [
    "Select open files to assign them or change their priority.",
    "Sélectionnez des dossiers ouverts pour les attribuer ou modifier leur priorité.",
    "حدّد ملفات مفتوحة لإسنادها أو تغيير أولويتها."
  ],
  assign: ["Assign", "Attribuer", "إسناد"],
  reason: ["Reason (10–1,000 characters)", "Motif (10 à 1 000 caractères)", "السبب (من 10 إلى 1000 حرف)"],
  choose: ["Choose an action", "Choisir une action", "اختيار إجراء"],
  chooseOfficer: ["Choose an officer", "Choisir un agent", "اختيار موظف"],
  choosePriority: ["Choose a priority", "Choisir une priorité", "اختيار أولوية"],
  controls: ["Actions for selected files", "Actions sur la sélection", "إجراءات للملفات المحددة"],
} satisfies Record<string, [string, string, string]>;

export function operationsCopy(locale: UiLocale) {
  const index = { en: 0, fr: 1, ar: 2 } as const;
  return (key: keyof typeof labels) => labels[key][index[locale]];
}
