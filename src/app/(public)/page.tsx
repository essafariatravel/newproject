import Link from "next/link";
import type { Metadata } from "next";
import { getUiLocale } from "@/lib/ui-i18n";
import { publicBrandCopy } from "@/lib/public-brand-copy";
import { PublicFlightTitle } from "@/components/public-flight-title";
import { PublicDemo } from "@/components/public-demo";
import { buildPublicMetadata } from "@/lib/seo";
import { PublicVisaChapters } from "@/components/public-visa-chapters";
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
    title: "La plateforme visa et eVisa des agences de voyages en Algérie.",
    demo: "Essayer la démo", explore: "Découvrir",
    chapter: "Avant le départ", heading: "Le voyage commence en agence.",
    body: "Un passeport à vérifier, une réservation à ajouter, un client qui attend une réponse. Avec Visa OS, votre équipe retrouve les pièces, les demandes de complément et l’avancement du dossier au même endroit.",
    details: "Comment ça marche", contact: "Contacter le service visas",
    partnership: "Rejoignez ESSAFARIA", access: "Présentez votre agence à notre équipe à Alger. Nous étudions chaque demande de partenariat avant l’ouverture de l’accès.",
  },
  en: {
    title: "The visa and eVisa platform for travel agencies in Algeria.",
    demo: "Try the demo", explore: "Explore",
    chapter: "Before departure", heading: "The journey starts at your agency.",
    body: "A passport to check, a booking to attach, a client waiting for news. With Visa OS, your team can find the documents, requests for more information and the latest update in the same file.",
    details: "How it works", contact: "Contact the visa desk",
    partnership: "Join ESSAFARIA", access: "Introduce your agency to our team in Algiers. We review each partnership request before granting access.",
  },
  ar: {
    title: "منصة التأشيرات العادية والإلكترونية لوكالات السفر في الجزائر",
    demo: "جرّبوا المنصة", explore: "اكتشفوا المزيد",
    chapter: "قبل الإقلاع", heading: "الرحلة تبدأ من وكالتكم",
    body: "جواز سفر يحتاج إلى مراجعة، وحجز ينتظر الإرفاق، ومسافر يسأل عن طلبه. مع منصة Visa OS يجد فريقكم المستندات وطلبات الاستكمال وآخر المستجدات في ملف واحد.",
    details: "كيف تعمل المنصة", contact: "تواصلوا مع مكتب التأشيرات",
    partnership: "انضمّوا إلى شركاء ESSAFARIA", access: "عرّفوا فريقنا في الجزائر العاصمة بوكالتكم. ندرس كل طلب شراكة قبل منح صلاحية الدخول.",
  },
} as const;

function Arrow({ down = false }: { down?: boolean }) {
  return <svg className={down ? "flight-down" : "flight-ahead"} aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55">
    <path d={down ? "M12 2v19M4 13l8 8 8-8" : "M2 12h19M13 4l8 8-8 8"} />
  </svg>;
}

export default async function HomePage() {
  const locale = await getUiLocale();
  const copy = publicBrandCopy(locale);
  const labels = story[locale];
  return (
    <div className="platform-home">
      <PublicFlightCover locale={locale}>
        <div className="film-copy">
          <h1 id="public-hero-title">
            <span className="sr-only">ESSAFARIA — </span>
            <PublicFlightTitle />
            <span className="film-intro">{labels.title}</span>
          </h1>
          <a className="flight-link film-demo" href="#visa-services" aria-haspopup="dialog">
            <span><Arrow /></span>{labels.demo}
          </a>
        </div>
        <a className="film-explore" href="#voyage">{labels.explore}<Arrow down /></a>
      </PublicFlightCover>
      <section id="voyage" className="departure-story" aria-labelledby="departure-title">
        <div className="departure-print">
          <picture className="journey-image">
            <source media="(max-width: 680px)" srcSet="/images/travel/cape-greco-small.webp" />
            <img src="/images/travel/cape-greco.webp" alt="" width="1680" height="1095" loading="lazy" decoding="async" />
          </picture>
          <svg viewBox="0 0 620 310" fill="none" aria-hidden="true" className="departure-route">
            <path pathLength="1" d="M-14 58C48 201 208 247 359 206C484 172 548 116 588 49" stroke="currentColor" strokeWidth="2" />
            <path transform="translate(588 49) rotate(31)" fill="currentColor" d="M0-32Q4-30 4-20L4-6 26 10V14L4 6 3 20 10 26V29L0 26-10 29V26L-3 20-4 6-26 14V10L-4-6-4-20Q-4-30 0-32Z" />
          </svg>
        </div>
        <div className="departure-copy">
          <p className="chapter-name">{labels.chapter}</p>
          <h2 id="departure-title">{labels.heading}</h2>
          <p>{labels.body}</p>
          <Link prefetch={false} className="flight-link" href={seoLocalizedPublicPath("b2b", locale)}>
            <span><Arrow /></span>{labels.details}
          </Link>
        </div>
      </section>
      <HomeGuides locale={locale} />
      <section id="agency-access" className="agency-finale" aria-labelledby="partner-title">
        <picture>
          <source media="(max-width: 680px)" srcSet="/images/travel/dulles-terminal-small.webp" />
          <img src="/images/travel/dulles-terminal.webp" alt="" loading="lazy" decoding="async" width="1680" height="998" />
        </picture>
        <div>
          <h2 id="partner-title">{labels.partnership}</h2>
          <p>{labels.access}</p>
          <div className="finale-links">
            <Link prefetch={false} href={`/agency/register?lang=${locale}`} className="flight-link"><span><Arrow /></span><PublicActionLabel locale={locale}>{copy.partner}</PublicActionLabel></Link>
            <Link prefetch={false} href={seoLocalizedPublicPath("contact", locale)}>{labels.contact}</Link>
          </div>
        </div>
      </section>
      <PublicDemo locale={locale}>
        <PublicVisaChapters locale={locale} />
      </PublicDemo>
    </div>
  );
}
