import type { Metadata } from "next";
import { getUiLocale, type UiLocale } from "@/lib/ui-i18n";
import { buildPublicMetadata } from "@/lib/seo";
import { seoLocalizedPublicPath } from "@/lib/seo-manifest";
import { Questions } from "./questions";
import { PUBLIC_RESOURCE_COPY } from "@/lib/public-resources";
import { publicBrandCopy } from "@/lib/public-brand-copy";

function helpActions(locale: UiLocale) {
  const brand = publicBrandCopy(locale);
  const resources = PUBLIC_RESOURCE_COPY[locale];
  const guidePath = seoLocalizedPublicPath("resources", locale);
  function guideLink(id: string) {
    const guide = resources.guides.find(entry => entry.id === id);
    return guide && { href: `${guidePath}#${id}`, label: guide.title };
  }
  return {
    partnership: { href: seoLocalizedPublicPath("b2b", locale), label: resources.partnership },
    signIn: { href: `/login?lang=${locale}`, label: brand.signIn },
    apply: { href: `/agency/register?lang=${locale}`, label: brand.applyTitle },
    recovery: { href: `/forgot-password?lang=${locale}`, label: brand.recovery },
    academy: { href: `${guidePath}#academy`, label: brand.practice },
    steps: { href: `${seoLocalizedPublicPath("home", locale)}#visa-services`, label: brand.steps },
    documents: guideLink("resource-document-check"),
    followup: guideLink("resource-case-followup"),
    partnerGuide: guideLink("resource-partner-selection"),
  };
}

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return buildPublicMetadata("faq", await getUiLocale());
}

const FAQ_COPY: Record<
  UiLocale,
  {
    title: string;
    intro: string;
    items: Array<{ question: string; answer: string; action?: keyof ReturnType<typeof helpActions> }>;
  }
> = {
  en: {
    title: "B2B visa services FAQ",
    intro: "Practical information for travel agencies in Algeria considering or using ESSAFARIA's B2B visa services.",
    items: [
      {
        action: "partnership",
        question: "Who can use ESSAFARIA's services?",
        answer:
          "ESSAFARIA's professional services are intended for travel agencies and authorized partners using its B2B services.",
      },
      {
        action: "partnerGuide",
        question: "What can a travel agency outsource to a B2B visa partner?",
        answer:
          "An agency can coordinate file preparation, document review and request follow-up with ESSAFARIA. The agency remains responsible for checking the traveller's information and providing accurate documents. The competent authority alone decides on the visa.",
      },
      {
        action: "apply",
        question: "How can an agency request access?",
        answer:
          "An interested agency can use the agency registration process or contact ESSAFARIA. Account opening remains subject to the applicable professional partner review.",
      },
      {
        action: "steps",
        question: "How is a visa request submitted?",
        answer:
          "After signing in to its secure workspace, an authorized agency can create a request and provide the information and documents required for the relevant service.",
      },
      {
        action: "documents",
        question: "How are documents submitted?",
        answer:
          "Requested case documents are provided through the secure professional workspace. Client documents are not published on the public website.",
      },
      {
        action: "followup",
        question: "What happens if a document needs clarification?",
        answer:
          "During document review, ESSAFARIA may ask the agency for a clarification or an additional supporting file. The agency checks the request and sends the relevant document in its authorized workspace.",
      },
      {
        question: "Who makes the final visa decision?",
        answer:
          "The competent consular or immigration authority decides whether to grant a visa. ESSAFARIA coordinates preparation and follow-up but cannot guarantee approval or a fixed processing time.",
      },
      {
        action: "signIn",
        question: "How can an agency follow a request?",
        answer:
          "Authorized users can review available status information in their professional workspace and use the communication channels provided by ESSAFARIA.",
      },
      {
        action: "signIn",
        question: "Where can I check destinations, services and partner rates?",
        answer:
          "Sign in to your approved agency workspace to check service availability by destination and view the terms that apply to your agency.",
      },
      {
        action: "recovery",
        question: "I forgot my password. How can I sign in?",
        answer: "Open the account recovery page and enter the email address registered to your account. Never share a password or verification code.",
      },
      {
        action: "academy",
        question: "Where can my team learn to check a visa file?",
        answer: "ESSAFARIA Academy offers practice for partner agencies inside the workspace. The public guide explains how to check a new passport copy.",
      },
    ],
  },
  fr: {
    title: "FAQ visas B2B",
    intro: "Informations pratiques pour les agences de voyages en Algérie qui souhaitent utiliser les services visa B2B d’ESSAFARIA.",
    items: [
      {
        action: "partnership",
        question: "À qui s’adressent les services d’ESSAFARIA ?",
        answer:
          "ESSAFARIA Visa OS est destiné aux agences de voyages et partenaires professionnels autorisés qui utilisent les services B2B d’ESSAFARIA.",
      },
      {
        action: "partnerGuide",
        question: "Que peut sous-traiter une agence de voyages pour ses dossiers visa ?",
        answer:
          "L’agence peut confier à ESSAFARIA la coordination de la préparation du dossier, le contrôle des pièces et le suivi de la demande. Elle reste responsable de vérifier les informations du voyageur et de transmettre des justificatifs exacts. Seule l’autorité compétente décide de la délivrance du visa.",
      },
      {
        action: "apply",
        question: "Comment une agence peut-elle demander un accès ?",
        answer:
          "Une agence intéressée peut utiliser le parcours d’inscription agence ou contacter ESSAFARIA. L’ouverture d’un compte reste soumise au processus de validation applicable aux partenaires professionnels.",
      },
      {
        action: "steps",
        question: "Comment soumettre une demande de visa ?",
        answer:
          "Après connexion à son espace sécurisé, une agence autorisée peut créer une demande et fournir les informations et documents requis pour le service concerné.",
      },
      {
        action: "documents",
        question: "Comment les documents sont-ils transmis ?",
        answer:
          "Les documents demandés pour un dossier sont transmis dans l’espace professionnel sécurisé. Les documents clients ne sont pas publiés sur le site public.",
      },
      {
        action: "followup",
        question: "Que se passe-t-il si une pièce nécessite une précision ?",
        answer:
          "Lors du contrôle du dossier, ESSAFARIA peut demander une précision ou un justificatif complémentaire. L’agence consulte cette demande et transmet la pièce adaptée depuis son espace professionnel autorisé.",
      },
      {
        question: "Qui prend la décision finale pour un visa ?",
        answer:
          "Seule l’autorité consulaire ou migratoire compétente décide de la délivrance du visa. ESSAFARIA accompagne la préparation et le suivi, sans garantie d’obtention ni de délai fixe.",
      },
      {
        action: "signIn",
        question: "Comment suivre une demande ?",
        answer:
          "Les utilisateurs autorisés peuvent consulter les informations de suivi disponibles dans leur espace professionnel et utiliser les canaux de communication prévus par ESSAFARIA.",
      },
      {
        action: "signIn",
        question: "Où consulter les destinations, les services et les tarifs partenaires ?",
        answer:
          "Connectez-vous à votre espace agence après validation de votre accès pour consulter les disponibilités par destination et les conditions commerciales de votre agence.",
      },
      {
        action: "recovery",
        question: "J’ai oublié mon mot de passe. Comment me connecter ?",
        answer: "Ouvrez la page de récupération d’accès et saisissez l’adresse e-mail associée à votre compte. Ne communiquez jamais votre mot de passe ou votre code de vérification.",
      },
      {
        action: "academy",
        question: "Comment former mon équipe au contrôle d’un dossier visa ?",
        answer: "Les agences partenaires peuvent se former dans ESSAFARIA Academy depuis leur espace agence. Le guide public explique comment vérifier une nouvelle copie de passeport.",
      },
    ],
  },
  ar: {
    title: "أسئلة شائعة حول خدمات التأشيرات",
    intro: "معلومات عملية لوكالات السفر في الجزائر التي ترغب في استخدام خدمات التأشيرات من ESSAFARIA بنظام B2B.",
    items: [
      {
        action: "partnership",
        question: "لمن صُممت خدمات ESSAFARIA؟",
        answer:
          "صُممت ESSAFARIA Visa OS لوكالات السفر والشركاء المهنيين المعتمدين الذين يستخدمون خدمات ESSAFARIA بنظام B2B.",
      },
      {
        action: "partnerGuide",
        question: "ما المهام التي يمكن لوكالة السفر إسنادها إلى شريك في خدمات التأشيرات؟",
        answer:
          "يمكن للوكالة تكليف ESSAFARIA بتنسيق إعداد الملف ومراجعة الوثائق ومتابعة الطلب. وتظل الوكالة مسؤولة عن التحقق من بيانات المسافر وتقديم مستندات صحيحة. أما قرار منح التأشيرة فيبقى من اختصاص السلطة المختصة وحدها.",
      },
      {
        action: "apply",
        question: "كيف يمكن للوكالة طلب الوصول إلى المنصة؟",
        answer:
          "يمكن للوكالة المهتمة استخدام مسار تسجيل الوكالات أو التواصل مع ESSAFARIA. ويظل فتح الحساب خاضعاً لإجراءات اعتماد الشركاء المهنيين المعمول بها.",
      },
      {
        action: "steps",
        question: "كيف يتم تقديم طلب تأشيرة؟",
        answer:
          "بعد تسجيل الدخول إلى المساحة الآمنة، يمكن للوكالة المخولة إنشاء طلب وتقديم المعلومات والوثائق المطلوبة للخدمة المعنية.",
      },
      {
        action: "documents",
        question: "كيف يتم إرسال الوثائق؟",
        answer:
          "تُرسل الوثائق المطلوبة للملف عبر المساحة المهنية الآمنة، ولا يتم نشر وثائق العملاء على الموقع العام.",
      },
      {
        action: "followup",
        question: "ماذا يحدث إذا كانت هناك حاجة لتوضيح وثيقة؟",
        answer:
          "قد يطلب فريق ESSAFARIA توضيحاً أو مستنداً داعماً إضافياً أثناء مراجعة الملف. تطّلع الوكالة على الطلب وترسل الوثيقة المناسبة من خلال مساحتها المهنية المصرّح بها.",
      },
      {
        question: "من يتخذ القرار النهائي بشأن التأشيرة؟",
        answer:
          "تتخذ السلطات القنصلية أو المختصة بالهجرة وحدها قرار منح التأشيرة. تنسق ESSAFARIA إعداد الملف ومتابعته من دون ضمان الموافقة أو تحديد مدة معالجة ثابتة.",
      },
      {
        action: "signIn",
        question: "كيف يمكن متابعة الطلب؟",
        answer:
          "يمكن للمستخدمين المخولين الاطلاع على معلومات المتابعة المتاحة داخل المساحة المهنية واستخدام قنوات التواصل التي توفرها ESSAFARIA.",
      },
      {
        action: "signIn",
        question: "أين يمكنني الاطلاع على الوجهات والخدمات وأسعار الشركاء؟",
        answer:
          "بعد اعتماد حسابكم، سجّلوا الدخول إلى مساحة الوكالة للاطلاع على الخدمات المتاحة لكل وجهة والشروط التجارية الخاصة بوكالتكم.",
      },
      {
        action: "recovery",
        question: "نسيت كلمة المرور، كيف أسجّل الدخول؟",
        answer: "افتحوا صفحة استعادة الوصول وأدخلوا عنوان البريد الإلكتروني المرتبط بحسابكم. لا تشاركوا كلمة المرور أو رمز التحقق مع أي شخص.",
      },
      {
        action: "academy",
        question: "كيف يتدرّب فريقي على مراجعة ملف التأشيرة؟",
        answer: "تتيح أكاديمية ESSAFARIA لوكالات السفر الشريكة التدرّب في مساحة الوكالة. يشرح الدليل العام كيفية التحقّق من نسخة جديدة لجواز السفر.",
      },
    ],
  },
};

export default async function FaqPage() {
  const locale = await getUiLocale();
  const copy = FAQ_COPY[locale];
  const actions = helpActions(locale);

  return (
    <section className="public-front-page info-page" aria-labelledby="faq-heading">
      <Questions key={locale} locale={locale} title={copy.title} intro={copy.intro}
        items={copy.items.map(item => ({
          ...item,
          anchor: item.action === "followup" ? "document-request" : undefined,
          action: item.action && actions[item.action],
        }))}
        resources={{ href: seoLocalizedPublicPath("resources", locale), label: PUBLIC_RESOURCE_COPY[locale].nav }} />
    </section>
  );
}
