import type { UiLocale } from "@/lib/ui-i18n";

type PublicPartnerGuide = {
  audienceTitle: string;
  audienceBody: string;
  stepsTitle: string;
  steps: Array<{ title: string; body: string }>;
  limitationsTitle: string;
  limitationsBody: string;
  faqLink: string;
  contactLink: string;
};

/** Editorial guidance only: no visa catalogue, rates, or client details belong here. */
export const PARTNER_PUBLIC_GUIDE: Record<UiLocale, PublicPartnerGuide> = {
  en: {
    audienceTitle: "Who can submit a visa application?",
    audienceBody:
      "The travel agency prepares the traveller’s file and sends the documents to ESSAFARIA. Its agents can follow visa and eVisa requests in Visa OS once their partner account has been approved. Individual travellers should contact their agency directly.",
    stepsTitle: "How an agency partnership works",
    steps: [
      {
        title: "Request professional access",
        body: "An agency applies for a partner account. ESSAFARIA reviews the registration before granting access to the professional workspace.",
      },
      {
        title: "Prepare the traveller’s case",
        body: "An authorized agency enters the traveller’s details, chooses an available service inside the portal and uploads the documents required for that request.",
      },
      {
        title: "Coordinate document review",
        body: "The ESSAFARIA team examines the submitted information and can ask the agency for clarification or missing supporting documents through the case workflow.",
      },
      {
        title: "Follow the request",
        body: "The agency consults the case status and related updates in its secure workspace and contacts the team when an operational follow-up is needed.",
      },
    ],
    limitationsTitle: "A dedicated partner service, with clear responsibilities",
    limitationsBody:
      "Visa rules, document requirements and processing times depend on the destination and the individual application. The relevant authorities retain responsibility for visa decisions; no approval is guaranteed. Service availability and commercial conditions are shared with verified partners in their private workspace.",
    faqLink: "Read the questions agencies ask",
    contactLink: "Contact our visa team",
  },
  fr: {
    audienceTitle: "Qui peut déposer un dossier ?",
    audienceBody:
      "Votre agence prépare le dossier du voyageur et transmet les pièces à ESSAFARIA. Une fois votre accès partenaire validé, vos agents suivent les demandes de visa et d’eVisa dans Visa OS. Les voyageurs s’adressent directement à leur agence.",
    stepsTitle: "Comment fonctionne le partenariat agence",
    steps: [
      {
        title: "Demander un accès professionnel",
        body: "L’agence transmet sa demande d’inscription. ESSAFARIA vérifie les informations communiquées avant d’autoriser l’accès à l’espace partenaires.",
      },
      {
        title: "Préparer le dossier du voyageur",
        body: "Une fois habilitée, l’agence renseigne les données du voyageur, sélectionne un service disponible dans le portail et joint les documents requis.",
      },
      {
        title: "Coordonner le contrôle documentaire",
        body: "L’équipe ESSAFARIA examine les informations transmises et peut demander des précisions ou des pièces complémentaires dans le suivi du dossier.",
      },
      {
        title: "Suivre l’avancement de la demande",
        body: "L’agence consulte les statuts et les mises à jour disponibles dans son espace sécurisé et échange avec l’équipe si un suivi opérationnel est nécessaire.",
      },
    ],
    limitationsTitle: "Un service professionnel avec des responsabilités définies",
    limitationsBody:
      "Les formalités, les justificatifs et les délais varient selon la destination et la situation du demandeur. La décision d’accorder un visa appartient aux autorités compétentes : aucune délivrance n’est garantie. Les disponibilités et les conditions commerciales sont communiquées uniquement aux partenaires validés dans leur espace privé.",
    faqLink: "Consulter les questions des agences",
    contactLink: "Contacter notre équipe visas",
  },
  ar: {
    audienceTitle: "من يقدّم ملف التأشيرة؟",
    audienceBody:
      "تُعِدّ وكالة السفر ملف المسافر وترسل الوثائق إلى فريق ESSAFARIA. بعد اعتماد حساب الوكالة، يتابع الموظفون طلبات التأشيرات الإلكترونية والعادية عبر Visa OS. يتواصل المسافرون مباشرة مع وكالتهم.",
    stepsTitle: "كيف تعمل الشراكة مع الوكالات؟",
    steps: [
      {
        title: "طلب حساب مهني",
        body: "تقدّم وكالة السفر طلب التسجيل كشريك. ويراجع فريق ESSAFARIA بيانات التسجيل قبل منح الوصول إلى المساحة المهنية.",
      },
      {
        title: "تحضير ملف المسافر",
        body: "تُدخل الوكالة المخوّلة بيانات المسافر وتختار الخدمة المتاحة داخل البوابة ثم تُرفق الوثائق المطلوبة للطلب المعني.",
      },
      {
        title: "تنسيق مراجعة الوثائق",
        body: "يفحص فريق ESSAFARIA المعلومات المقدمة، ويمكنه طلب توضيحات أو وثائق تكميلية من الوكالة عبر مسار متابعة الملف.",
      },
      {
        title: "متابعة تقدّم الطلب",
        body: "تطّلع الوكالة على حالة الملف والتحديثات المتاحة في مساحتها الآمنة، وتتواصل مع الفريق عند الحاجة إلى متابعة عملية.",
      },
    ],
    limitationsTitle: "خدمة للشركاء مع توضيح المسؤوليات",
    limitationsBody:
      "تختلف شروط التأشيرة والوثائق المطلوبة ومدد المعالجة حسب الوجهة وحالة صاحب الطلب. ويعود قرار منح التأشيرة إلى السلطات المختصة، ولا يمكن ضمان الموافقة. تُعرض الخدمات المتاحة والشروط التجارية للشركاء المعتمدين فقط داخل المساحة الخاصة بهم.",
    faqLink: "الاطلاع على أسئلة وكالات السفر",
    contactLink: "التواصل مع فريق التأشيرات",
  },
};
