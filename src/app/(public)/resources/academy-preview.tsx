import Link from "next/link";
import { publicBrandCopy } from "@/lib/public-brand-copy";
import type { UiLocale } from "@/lib/ui-locale-values";

const practice = {
  fr: {
    intro: "Dans l’espace agence, votre équipe peut s’entraîner à préparer une demande, vérifier les pièces et répondre à une correction.",
    heading: "Vérifier une copie de passeport",
    problem: "Que faut-il contrôler avant de remplacer une copie à la demande du service visas ?",
    reveal: "Voir les points à vérifier",
    answer: "Vérifiez que les quatre coins de la page sont visibles. Comparez le nom, la date de naissance et le numéro de passeport avec la demande. Si la copie est nette et complète, joignez-la à la demande de correction dans le dossier existant.",
    guide: "Vérifier les pièces avant l’envoi",
  },
  en: {
    intro: "In the agency workspace, your team can practise preparing an application, checking documents and responding to a correction request.",
    heading: "Checking a passport copy",
    problem: "What should you check before replacing a document at the request of the visa desk?",
    reveal: "Show the checklist",
    answer: "Check that all four corners of the page are visible. Match the name, date of birth and passport number to the application. If the copy is complete and legible, attach it to the correction request in the existing case.",
    guide: "Review documents before submission",
  },
  ar: {
    intro: "يمكن لفريقكم في مساحة الوكالة التدرّب على إعداد الطلبات ومراجعة الوثائق والرد على طلبات التصحيح.",
    heading: "مراجعة نسخة جواز السفر",
    problem: "ما الذي يجب التحقّق منه قبل استبدال نسخة جواز السفر بطلب من مكتب التأشيرات؟",
    reveal: "عرض نقاط المراجعة",
    answer: "تأكّدوا من ظهور زوايا الصفحة الأربع، وطابقوا الاسم وتاريخ الميلاد ورقم الجواز مع الطلب. إذا كانت النسخة كاملة وواضحة، أرفقوها بطلب التصحيح في الملف نفسه.",
    guide: "مراجعة الوثائق قبل الإرسال",
  },
};

// Public reference only. No learner, session or catalogue data.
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
