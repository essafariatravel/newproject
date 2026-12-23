import Link from "next/link";
import type { Metadata } from "next";
import { getUiLocale } from "@/lib/ui-i18n";
import { publicBrandCopy } from "@/lib/public-brand-copy";
import { buildPublicMetadata } from "@/lib/seo";
import { HomeGuides } from "@/components/public-guide-index";
import { PublicActionLabel } from "@/components/public-action-label";
import { PublicFlightCover } from "@/components/public-flight-cover";
import { seoLocalizedPublicPath } from "@/lib/seo-manifest";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return buildPublicMetadata("home", await getUiLocale());
}

const story = {
  fr: {
    title: "Les visas de vos voyageurs",
    intro: "Préparez et suivez vos demandes de visa et d’eVisa depuis votre agence en Algérie.",
    register: "Inscrire mon agence", signIn: "Se connecter",
    shortcuts: "Accès rapides", steps: "Comment ça marche", partnership: "Le partenariat", contact: "Contacter le service visas",
    heading: "Du passeport au suivi du dossier",
    tasks: [
      ["Choisir la destination", "Dans votre espace agence, indiquez la destination et le nombre de voyageurs. Consultez les formules disponibles et les pièces demandées."],
      ["Préparer la demande", "Vérifiez les informations de chaque voyageur sur son passeport. Joignez les justificatifs, puis confirmez l’envoi du dossier."],
      ["Suivre les réponses", "Retrouvez l’avancement de la demande et les messages de l’équipe ESSAFARIA. Si une pièce manque, ajoutez-la au dossier en cours."],
    ],
    details: "Services aux agences",
    join: "Devenir partenaire ESSAFARIA", access: "Présentez votre agence à notre équipe à Alger. Nous étudions chaque demande avant d’ouvrir l’accès à l’espace agence.",
  },
  en: {
    title: "Visas for your travellers",
    intro: "Prepare and track visa and eVisa applications from your travel agency in Algeria.",
    register: "Register my agency", signIn: "Sign in",
    shortcuts: "Quick links", steps: "How it works", partnership: "Agency partnership", contact: "Contact the visa desk",
    heading: "From passport checks to case updates",
    tasks: [
      ["Choose the destination", "In your agency workspace, choose the destination and the number of travellers. Check the available services and required documents."],
      ["Prepare the application", "Check each traveller’s details against their passport. Attach the supporting documents, then confirm the submission."],
      ["Follow up", "Check the status of the application and read messages from the ESSAFARIA team. If a document is missing, add it to the existing case."],
    ],
    details: "Services for agencies",
    join: "Become an ESSAFARIA partner", access: "Introduce your agency to our team in Algiers. We review each request before opening access to the agency workspace.",
  },
  ar: {
    title: "تأشيرات مسافريكم",
    intro: "جهّزوا طلبات التأشيرات العادية والإلكترونية وتابعوها من وكالتكم في الجزائر.",
    register: "تسجيل وكالتي", signIn: "تسجيل الدخول",
    shortcuts: "روابط سريعة", steps: "كيف تعمل المنصة؟", partnership: "الشراكة", contact: "تواصلوا مع مكتب التأشيرات",
    heading: "من مراجعة جواز السفر إلى متابعة الطلب",
    tasks: [
      ["اختيار الوجهة", "حدّدوا الوجهة وعدد المسافرين في مساحة الوكالة، ثم اطّلعوا على الخدمات المتاحة والوثائق المطلوبة."],
      ["تجهيز الطلب", "طابقوا بيانات كل مسافر مع جواز سفره. أرفقوا المستندات المطلوبة ثم أكّدوا إرسال الملف."],
      ["متابعة الردود", "تابعوا حالة الطلب ورسائل فريق ESSAFARIA. إذا طُلبت وثيقة إضافية، أرفقوها بالملف نفسه."],
    ],
    details: "خدمات الوكالات",
    join: "انضمّوا إلى شركاء ESSAFARIA", access: "عرّفوا فريقنا في الجزائر العاصمة بوكالتكم. ندرس كل طلب قبل إتاحة الدخول إلى مساحة الوكالة.",
  },
} as const;

function SymbolIcon({ name }: { name: "guide" | "desk" | "agency" | "login" | "forward" }) {
  const paths = {
    guide: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1Zm0 0v14",
    agency: "M3 21h18M5 21V4l10-2v19m0-13h4v13M8.5 7h3m-3 4h3m-3 4h3",
    desk: "M3 14v-3a9 9 0 0 1 18 0v5a5 5 0 0 1-5 5h-4M3 11h3a1 1 0 0 1 1 1v5H5a2 2 0 0 1-2-2Zm18 0h-3a1 1 0 0 0-1 1v5h4",
    login: "M14 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5M3 12h12M10 7l5 5-5 5",
    forward: "M4 12h16m-6-6 6 6-6 6",
  };
  return <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
    className={name === "login" || name === "forward" ? "flight-ahead" : undefined}>
    <path d={paths[name]} />
  </svg>;
}

export default async function HomePage() {
  const locale = await getUiLocale();
  const labels = story[locale];
  const agency = seoLocalizedPublicPath("b2b", locale);
  const register = `/agency/register?lang=${locale}`;
  const login = `/login?lang=${locale}`;
  return (
    <div className="platform-home">
      <PublicFlightCover locale={locale}>
        <div className="film-copy">
          <h1 id="public-hero-title">{labels.title}</h1>
          <p>{labels.intro}</p>
          <div className="flight-actions">
            <Link prefetch={false} className="flight-primary" href={register}>
              <SymbolIcon name="agency" /><PublicActionLabel locale={locale}>{labels.register}</PublicActionLabel>
            </Link>
            <Link prefetch={false} className="flight-login" href={login}>
              <SymbolIcon name="login" /><PublicActionLabel locale={locale}>{labels.signIn}</PublicActionLabel>
            </Link>
          </div>
        </div>
      </PublicFlightCover>
      <nav id="voyage" className="journey-nav" aria-label={labels.shortcuts}>
        <a href="#visa-services"><SymbolIcon name="guide" />{labels.steps}</a>
        <Link prefetch={false} href={agency}><SymbolIcon name="agency" />{labels.partnership}</Link>
        <Link prefetch={false} href={seoLocalizedPublicPath("contact", locale)}><SymbolIcon name="desk" />{labels.contact}</Link>
      </nav>
      <HomeGuides locale={locale} />
      <section className="journey-steps" id="visa-services" aria-labelledby="departure-title" tabIndex={-1}>
        <div>
          <h2 id="departure-title">{labels.heading}</h2>
          <Link prefetch={false} className="journey-link" href={agency}>{labels.details}<SymbolIcon name="forward" /></Link>
        </div>
        <div className="journey-tasks">
          {labels.tasks.map(([title, body], index) => (
            <details key={title} open={index === 0}>
              <summary>{title}</summary>
              <p>{body}</p>
            </details>
          ))}
        </div>
      </section>
      <section id="agency-access" className="agency-finale" aria-labelledby="partner-title">
        <picture>
          <source media="(max-width: 680px)" srcSet="/images/travel/dulles-terminal-small.webp" />
          <img src="/images/travel/dulles-terminal.webp" alt="" loading="lazy" decoding="async" width="1680" height="998" />
        </picture>
        <div>
          <h2 id="partner-title">{labels.join}</h2>
          <p>{labels.access}</p>
          <div className="flight-actions">
            <Link prefetch={false} href={register} className="flight-primary"><PublicActionLabel locale={locale}>{labels.register}</PublicActionLabel></Link>
            <Link prefetch={false} href={login} className="flight-login"><PublicActionLabel locale={locale}>{publicBrandCopy(locale).signIn}</PublicActionLabel></Link>
          </div>
        </div>
      </section>
    </div>
  );
}
