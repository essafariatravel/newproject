import Link from "next/link";
import { publicBrandCopy } from "@/lib/public-brand-copy";
import type { UiLocale } from "@/lib/ui-locale-values";

const practice = {
  fr: {
    intro: "Dans l’espace agence, votre équipe peut s’entraîner à préparer une demande, vérifier les pièces et répondre à une correction.",
    heading: "Exercice fictif · Une pièce à remplacer",
    problem: "Le service visas demande une nouvelle copie du passeport. Le voyageur vous envoie une photo plus nette, mais un coin de la page est coupé. Que faites-vous avant de répondre ?",
    reveal: "Voir la réponse expliquée",
    answer: "Demandez une copie qui montre la page entière. Vérifiez que les données sont lisibles et correspondent au voyageur. Joignez la pièce à la demande de correction du dossier existant pour conserver le fil des échanges.",
    guide: "Vérifier les pièces avant l’envoi",
  },
  en: {
    intro: "In the agency workspace, your team can practise preparing an application, checking documents and responding to a correction request.",
    heading: "Sample exercise · Replacing a document",
    problem: "The visa desk asks for a new passport copy. The traveller sends a clearer photo, but one corner of the page is missing. What should you do before replying?",
    reveal: "Show the answer and explanation",
    answer: "Ask for a copy that shows the entire page. Check that all details are legible and match the traveller. Attach the copy to the correction request in the existing case to keep the correspondence together.",
    guide: "Review documents before submission",
  },
  ar: {
    intro: "يمكن لفريقكم في مساحة الوكالة التدرّب على إعداد الطلبات ومراجعة الوثائق والرد على طلبات التصحيح.",
    heading: "تمرين افتراضي حول استبدال وثيقة",
    problem: "طلب مكتب التأشيرات نسخة جديدة من جواز السفر. أرسل المسافر صورة أوضح لكن إحدى زوايا الصفحة لا تظهر فيها. ما الإجراء المناسب قبل الرد؟",
    reveal: "عرض الإجابة وشرحها",
    answer: "اطلبوا نسخة تُظهر الصفحة كاملة. تأكّدوا من وضوح البيانات ومطابقتها لبيانات المسافر. أرفقوا النسخة بطلب التصحيح في الملف نفسه للحفاظ على تسلسل المراسلات.",
    guide: "مراجعة الوثائق قبل الإرسال",
  },
};

// A standalone fictional exercise. No learner, session or catalogue data.
export function AcademyPreview({ locale }: { locale: UiLocale }) {
  const copy = practice[locale];
  const actions = publicBrandCopy(locale);
  return (
    <section id="academy" tabIndex={-1} className="interior-width partner-guide-process academy-preview" aria-labelledby="academy-heading">
      <header>
        <h2 id="academy-heading"><bdi dir="ltr">ESSAFARIA Academy</bdi></h2>
        <p>{copy.intro}</p>
        <div className="interior-actions">
          <Link prefetch={false} className="interior-button" href={`/login?lang=${locale}`}>{actions.signIn}</Link>
          <Link prefetch={false} className="interior-link" href={`/agency/register?lang=${locale}`}>{actions.applyTitle}</Link>
        </div>
      </header>
      <div>
        <h3>{copy.heading}</h3>
        <p>{copy.problem}</p>
        <details>
          <summary>{copy.reveal}</summary>
          <p>{copy.answer}</p>
          <a className="interior-link" href="#resource-document-check">{copy.guide}</a>
        </details>
      </div>
    </section>
  );
}
