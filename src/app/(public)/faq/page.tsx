import type { Metadata } from "next";
import { getUiLocale, type UiLocale } from "@/lib/ui-i18n";
import { buildPublicMetadata } from "@/lib/seo";
import { seoLocalizedPublicPath } from "@/lib/seo-manifest";
import { Questions } from "./questions";
import { PUBLIC_RESOURCE_COPY } from "@/lib/public-resources";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return buildPublicMetadata("faq", await getUiLocale());
}

const FAQ_COPY: Record<
  UiLocale,
  {
    title: string;
    intro: string;
    items: Array<{ question: string; answer: string }>;
  }
> = {
  en: {
    title: "B2B visa services FAQ",
    intro: "Practical information for travel agencies in Algeria considering or using ESSAFARIA's B2B visa services.",
    items: [
      {
        question: "Who can use ESSAFARIA's services?",
        answer:
          "ESSAFARIA's professional services are intended for travel agencies and authorized partners using its B2B services.",
      },
      {
        question: "What can a travel agency outsource to a B2B visa partner?",
        answer:
          "An agency can coordinate file preparation, document review and request follow-up with ESSAFARIA. The agency remains responsible for checking the traveller's information and providing accurate documents. The competent authority alone decides on the visa.",
      },
      {
        question: "How can an agency request access?",
        answer:
          "An interested agency can use the agency registration process or contact ESSAFARIA. Account opening remains subject to the applicable professional partner review.",
      },
      {
        question: "How is a visa request submitted?",
        answer:
          "After signing in to its secure workspace, an authorized agency can create a request and provide the information and documents required for the relevant service.",
      },
      {
        question: "How are documents submitted?",
        answer:
          "In your secure agency workspace, “Added” means the document is attached to your application. Once you confirm the application, the files are sent to ESSAFARIA for review by our team.",
      },
      {
        question: "What happens if a document needs clarification?",
        answer:
          "If a case officer requests a replacement, open the case in your agency workspace. Read the officer’s message and send a new version of the requested document.",
      },
      {
        question: "Who makes the final visa decision?",
        answer:
          "The competent consular or immigration authority decides whether to grant a visa. ESSAFARIA coordinates preparation and follow-up but cannot guarantee approval or a fixed processing time.",
      },
      {
        question: "How can an agency follow a request?",
        answer:
          "Authorized users can review available status information in their professional workspace and use the communication channels provided by ESSAFARIA.",
      },
      {
        question: "Does the public website show every visa service currently available?",
        answer:
          "No. The public website presents ESSAFARIA and its services at a general level. Operational availability, commercial conditions and partner-only information remain inside the professional workspace.",
      },
    ],
  },
  fr: {
    title: "FAQ visas B2B",
    intro: "Informations pratiques pour les agences de voyages en Algérie qui souhaitent utiliser les services visa B2B d’ESSAFARIA.",
    items: [
      {
        question: "À qui s’adressent les services d’ESSAFARIA ?",
        answer:
          "ESSAFARIA Visa OS est destiné aux agences de voyages et partenaires professionnels autorisés qui utilisent les services B2B d’ESSAFARIA.",
      },
      {
        question: "Que peut sous-traiter une agence de voyages pour ses dossiers visa ?",
        answer:
          "L’agence peut confier à ESSAFARIA la coordination de la préparation du dossier, le contrôle des pièces et le suivi de la demande. Elle reste responsable de vérifier les informations du voyageur et de transmettre des justificatifs exacts. Seule l’autorité compétente décide de la délivrance du visa.",
      },
      {
        question: "Comment une agence peut-elle demander un accès ?",
        answer:
          "Une agence intéressée peut utiliser le parcours d’inscription agence ou contacter ESSAFARIA. L’ouverture d’un compte reste soumise au processus de validation applicable aux partenaires professionnels.",
      },
      {
        question: "Comment soumettre une demande de visa ?",
        answer:
          "Après connexion à son espace sécurisé, une agence autorisée peut créer une demande et fournir les informations et documents requis pour le service concerné.",
      },
      {
        question: "Comment les documents sont-ils transmis ?",
        answer:
          "Dans l’espace agence sécurisé, « Ajoutée » indique que la pièce est jointe à la demande. Les pièces sont envoyées à ESSAFARIA quand vous confirmez la demande. Nos agents les examinent ensuite.",
      },
      {
        question: "Que se passe-t-il si une pièce nécessite une précision ?",
        answer:
          "Si un agent vous demande de remplacer une pièce, ouvrez le dossier dans votre espace agence. Consultez son message, puis transmettez la nouvelle version de la pièce concernée.",
      },
      {
        question: "Qui prend la décision finale pour un visa ?",
        answer:
          "Seule l’autorité consulaire ou migratoire compétente décide de la délivrance du visa. ESSAFARIA accompagne la préparation et le suivi, sans garantie d’obtention ni de délai fixe.",
      },
      {
        question: "Comment suivre une demande ?",
        answer:
          "Les utilisateurs autorisés peuvent consulter les informations de suivi disponibles dans leur espace professionnel et utiliser les canaux de communication prévus par ESSAFARIA.",
      },
      {
        question: "Le site public présente-t-il tous les services visa actuellement disponibles ?",
        answer:
          "Non. Le site public présente ESSAFARIA et ses services de manière générale. Les disponibilités opérationnelles, conditions commerciales et informations réservées aux partenaires restent dans l’espace professionnel.",
      },
    ],
  },
  ar: {
    title: "أسئلة شائعة حول خدمات التأشيرات",
    intro: "معلومات عملية لوكالات السفر في الجزائر التي ترغب في استخدام خدمات التأشيرات من ESSAFARIA بنظام B2B.",
    items: [
      {
        question: "لمن صُممت خدمات ESSAFARIA؟",
        answer:
          "صُممت ESSAFARIA Visa OS لوكالات السفر والشركاء المهنيين المعتمدين الذين يستخدمون خدمات ESSAFARIA بنظام B2B.",
      },
      {
        question: "ما المهام التي يمكن لوكالة السفر إسنادها إلى شريك في خدمات التأشيرات؟",
        answer:
          "يمكن للوكالة تكليف ESSAFARIA بتنسيق إعداد الملف ومراجعة الوثائق ومتابعة الطلب. وتظل الوكالة مسؤولة عن التحقق من بيانات المسافر وتقديم مستندات صحيحة. أما قرار منح التأشيرة فيبقى من اختصاص السلطة المختصة وحدها.",
      },
      {
        question: "كيف يمكن للوكالة طلب الوصول إلى المنصة؟",
        answer:
          "يمكن للوكالة المهتمة استخدام مسار تسجيل الوكالات أو التواصل مع ESSAFARIA. ويظل فتح الحساب خاضعاً لإجراءات اعتماد الشركاء المهنيين المعمول بها.",
      },
      {
        question: "كيف يتم تقديم طلب تأشيرة؟",
        answer:
          "بعد تسجيل الدخول إلى المساحة الآمنة، يمكن للوكالة المخولة إنشاء طلب وتقديم المعلومات والوثائق المطلوبة للخدمة المعنية.",
      },
      {
        question: "كيف يتم إرسال الوثائق؟",
        answer:
          "في مساحة الوكالة الآمنة، تعني عبارة «تمت الإضافة» أن الوثيقة أُرفقت بالطلب. عند تأكيد الطلب، تُرسل الوثائق إلى فريق ESSAFARIA لمراجعتها.",
      },
      {
        question: "ماذا يحدث إذا كانت هناك حاجة لتوضيح وثيقة؟",
        answer:
          "إذا طلب أحد موظفينا استبدال وثيقة، افتحوا الملف في مساحة الوكالة. اقرأوا رسالة الموظف وأرسلوا نسخة جديدة من الوثيقة المطلوبة.",
      },
      {
        question: "من يتخذ القرار النهائي بشأن التأشيرة؟",
        answer:
          "تتخذ السلطات القنصلية أو المختصة بالهجرة وحدها قرار منح التأشيرة. تنسق ESSAFARIA إعداد الملف ومتابعته من دون ضمان الموافقة أو تحديد مدة معالجة ثابتة.",
      },
      {
        question: "كيف يمكن متابعة الطلب؟",
        answer:
          "يمكن للمستخدمين المخولين الاطلاع على معلومات المتابعة المتاحة داخل المساحة المهنية واستخدام قنوات التواصل التي توفرها ESSAFARIA.",
      },
      {
        question: "هل يعرض الموقع العام جميع خدمات التأشيرات المتاحة حالياً؟",
        answer:
          "لا. يعرض الموقع العام ESSAFARIA وخدماتها بصورة عامة، بينما تبقى التوفرات التشغيلية والشروط التجارية والمعلومات المخصصة للشركاء داخل المساحة المهنية.",
      },
    ],
  },
};

export default async function FaqPage() {
  const locale = await getUiLocale();
  const copy = FAQ_COPY[locale];

  return (
    <section className="public-front-page info-page editorial-public" aria-labelledby="faq-heading">
      <Questions key={locale} locale={locale} title={copy.title} intro={copy.intro} items={copy.items}
        resources={{ href: seoLocalizedPublicPath("resources", locale), label: PUBLIC_RESOURCE_COPY[locale].nav }} />
    </section>
  );
}
