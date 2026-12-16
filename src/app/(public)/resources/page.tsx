import type { Metadata } from "next";
import { getUiLocale } from "@/lib/ui-i18n";
import { buildPublicMetadata } from "@/lib/seo";
import { seoLocalizedPublicPath } from "@/lib/seo-manifest";
import { PUBLIC_RESOURCE_COPY, type GuideId } from "@/lib/public-resources";
import { PublicGuideIndex } from "@/components/public-guide-index";
import { AcademyPreview } from "./academy-preview";

export const dynamic = "force-dynamic";

const nextActions = {
  fr: ["Essayer la préparation d’un dossier", "Que faire si une pièce manque ?", "Voir les étapes du partenariat"],
  en: ["Try preparing an application", "What if a document is missing?", "See how the partnership works"],
  ar: ["جرّبوا إعداد ملف تأشيرة", "ما العمل عند نقص وثيقة؟", "تعرّفوا على مراحل الشراكة"],
} as const;

export async function generateMetadata(): Promise<Metadata> {
  return buildPublicMetadata("resources", await getUiLocale());
}

export default async function ResourcesPage() {
  const locale = await getUiLocale();
  const copy = PUBLIC_RESOURCE_COPY[locale];
  const actions = nextActions[locale];
  const nextStep: Record<GuideId, { href: string; label: string }> = {
    "resource-document-check": { href: seoLocalizedPublicPath("home", locale) + "#visa-services", label: actions[0] },
    "resource-case-followup": { href: seoLocalizedPublicPath("faq", locale) + "#document-request", label: actions[1] },
    "resource-partner-selection": { href: seoLocalizedPublicPath("b2b", locale) + "#partner-guide-title", label: actions[2] },
  };
  return (
    <section className="public-front-page public-interior partner-interior" aria-labelledby="resource-heading">
      <div className="partner-guide">
        <div className="interior-width partner-guide-intro">
          <header>
            <h1 id="resource-heading">{copy.title}</h1>
          </header>
          <div>
            <p className="interior-lede">{copy.description}</p>
            <PublicGuideIndex locale={locale} onResources />
          </div>
        </div>
        <AcademyPreview locale={locale} />
        {copy.guides.map((guide) => (
          <section key={guide.id} id={guide.id} tabIndex={-1} className="interior-width partner-guide-process" aria-labelledby={`${guide.id}-heading`}>
            <h2 id={`${guide.id}-heading`}>{guide.title}</h2>
            <div>
              <p className="mb-6 leading-relaxed">{guide.intro}</p>
              <ol className="partner-guide-steps">
                {guide.steps.map((step) => <li key={step}><p>{step}</p></li>)}
              </ol>
              <a className="interior-link" href={nextStep[guide.id].href}>{nextStep[guide.id].label}</a>
            </div>
          </section>
        ))}
        <div className="interior-width partner-guide-limits">
          <div>
            <p className="mb-3 font-semibold">{copy.publisher}</p>
            <p className="leading-relaxed">{copy.notice}</p>
          </div>
          <nav aria-label={copy.nav} className="grid gap-3">
            <a className="interior-link" href={seoLocalizedPublicPath("b2b", locale)}>{copy.partnership}</a>
            <a className="interior-link" href={seoLocalizedPublicPath("faq", locale)}>{copy.faq}</a>
            <a className="interior-link" href={seoLocalizedPublicPath("about", locale)}>{copy.about}</a>
          </nav>
        </div>
      </div>
    </section>
  );
}
