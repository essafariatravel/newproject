import Link from "next/link";
import { StatusBadge } from "@/components/badges";
import { CountryFlag } from "@/components/country-flag";
import { configName } from "@/lib/config-localization";
import { countryName } from "@/lib/country-names";
import type { agencyDashboard } from "@/lib/queries";
import { localizedDocTypeName, localizedStatusName } from "@/lib/ui-i18n";
import { caseDateTime, caseTabLink, detailLink } from "./applications/case-workspace";
import { caseAction } from "./dashboard-smart";
import { HomeCasePreview } from "./home-case-tools";
import { HomeCaseViews, type CaseView } from "./home-case-views";
import styles from "./home-workspace.module.css";

type Dashboard = Awaited<ReturnType<typeof agencyDashboard>>;
type Row = Dashboard["recentApplications" | "needsAttention" | "recentDecisions"][number];
type Group = CaseView["id"];

const labels = {
  fr: {
    title: "Suivi des dossiers", recent: "Récents", attention: "À traiter", decisions: "Décisions",
    destination: "Destination / visa", traveller: "Voyageur", status: "Statut", action: "Action",
    requested: "Pièce demandée", activity: "Dernière activité", decided: "Date de décision",
    documents: "Compléter", decision: "Voir la décision", cancellation: "Suivre l’annulation",
    cancelled: "Voir l’annulation", view: "Consulter", other: "Documents à compléter",
    clear: "Aucune pièce en attente.", all: "Voir les dossiers concernés",
    process: "Traiter la file", moreDecisions: "Voir les décisions",
  },
  en: {
    title: "Application tracking", recent: "Recent", attention: "To do", decisions: "Decisions",
    destination: "Destination / visa", traveller: "Traveller", status: "Status", action: "Action",
    requested: "Requested document", activity: "Last activity", decided: "Decision date",
    documents: "Complete", decision: "View decision", cancellation: "Track cancellation",
    cancelled: "View cancellation", view: "View", other: "Documents needed",
    clear: "No documents requested.", all: "View affected applications",
    process: "Process queue", moreDecisions: "View decisions",
  },
  ar: {
    title: "متابعة الطلبات", recent: "الأخيرة", attention: "للمتابعة", decisions: "القرارات",
    destination: "الوجهة / التأشيرة", traveller: "المسافر", status: "الحالة", action: "الإجراء",
    requested: "الوثيقة المطلوبة", activity: "آخر نشاط", decided: "تاريخ القرار",
    documents: "استكمال", decision: "عرض القرار", cancellation: "متابعة الإلغاء",
    cancelled: "عرض الإلغاء", view: "عرض", other: "وثائق مطلوبة",
    clear: "لا توجد وثائق مطلوبة.", all: "عرض الطلبات المعنية",
    process: "معالجة الطلبات", moreDecisions: "عرض القرارات",
  },
};

export function HomeCaseList({ locale, data, canUpload, pendingIds }: {
  locale: keyof typeof labels;
  data: Pick<Dashboard, "totals" | "needsAttention" | "recentApplications" | "recentDecisions">;
  canUpload: boolean;
  pendingIds: ReadonlySet<string>;
}) {
  const t = labels[locale];
  const attention = data.totals.actionRequired ?? 0;
  const requests = new Map(data.needsAttention.map(row => [row.app.id, row]));
  const queues = {
    attention: "/portal/applications?documents=requested&sort=oldest",
    recent: "/portal/applications?sort=recent",
    decisions: "/portal/applications?focus=decision",
  };
  const arrow = <span className="dash-arrow" aria-hidden="true">→</span>;

  function requestName(doc: Dashboard["needsAttention"][number]["requestDocument"]) {
    if (!doc) return t.other;
    if (doc.code === "MARRIAGE_CERTIFICATE" || /^marriage certificate$/i.test(doc.name.trim())) {
      return {fr: "Acte de mariage", en: "Marriage certificate", ar: "عقد الزواج"}[locale];
    }
    if (doc.code === "TRAVEL_INSURANCE" || /^travel insurance$/i.test(doc.name.trim())) {
      return {fr: "Assurance voyage", en: "Travel insurance", ar: "تأمين السفر"}[locale];
    }
    return (locale === "fr" ? doc.nameFr : locale === "ar" ? doc.nameAr : null)?.trim()
      || localizedDocTypeName(doc.code, doc.name, locale);
  }

  function table(group: Group, rows: Row[]) {
    const context = group === "attention" ? t.requested : group === "decisions" ? t.decided : t.activity;
    return <div className={styles.table} role="table" aria-label={t[group]}>
      <div className="dash-record-head" role="row">
        {[t.destination, t.traveller, t.status, context, t.action].map(label =>
          <span key={label} role="columnheader">{label}</span>
        )}
      </div>
      {rows.map(row => {
        const { app, statusCode, statusName } = row;
        const request = requests.get(app.id);
        const action = caseAction(statusCode, !row.isTerminal && (!!request || row.agencyNextAction === "Upload requested documents"),
          group === "recent" && !row.isTerminal && pendingIds.has(app.id));
        const caption = action === "documents" && !canUpload ? t.view : t[action];
        const base = detailLink(app.id, queues[group]);
        const href = action === "documents"
          ? caseTabLink(app.id, queues[group], "documents", request?.requestId ? "request-" + request.requestId : undefined)
          : action === "decision" ? base + "#official-decision"
          : action === "cancellation" || action === "cancelled" ? base + "#cancellation" : base;
        const name = row.applicantSummary || "—";
        const destination = countryName({ name: app.countryName, iso2: row.countryIso2 }, locale);
        const activity = caseDateTime("caseActivity" in row ? row.caseActivity : app.updatedAt, locale);
        const detail = group === "attention" ? requestName(request?.requestDocument ?? null)
          : group === "decisions" ? caseDateTime(app.decisionAt, locale) : activity;

        return <div className="dash-record-row" role="row" key={app.id}>
          <span role="cell" className="dash-destination">
            <CountryFlag iso={row.countryIso2 ?? ""}/>
            <span><strong><bdi>{destination}</bdi></strong>
              <small><bdi>{configName({name: app.visaTypeName, nameFr: row.visaNameFr, nameAr: row.visaNameAr}, locale)}</bdi></small>
            </span>
          </span>
          <span role="cell" className="dash-traveller">
            <Link className="dash-record-link" href={href} aria-label={caption + " — " + name + " · " + app.reference}>
              <bdi>{name}</bdi>
            </Link>
            <small><bdi dir="ltr">{app.reference}</bdi></small>
          </span>
          <span role="cell" className="dash-state" data-status={statusCode}>
            <StatusBadge code={statusCode} name={statusName}/>
          </span>
          <span role="cell" className={styles.context} data-request={group === "attention"}>
            <span>{context}</span><bdi>{detail}</bdi>
          </span>
          <span role="cell" className={styles.action}>
            <span>{caption} {arrow}</span>
            {group === "recent" && <HomeCasePreview locale={locale} name={name} reference={app.reference}
              destination={destination} status={localizedStatusName(statusCode, statusName, locale)}
              activity={activity} href={href}
              action={action === "documents" && canUpload ? "documents" : action === "decision" ? "decision" : "view"}/>}
          </span>
        </div>;
      })}
    </div>;
  }

  const views: CaseView[] = [
    {
      id: "attention", label: t.attention, count: attention,
      panel: attention > 0 ? <>
        {table("attention", data.needsAttention)}
        <div className={styles.links}>
          {canUpload && <Link href={queues.attention + "&work=1"}>{t.process} {arrow}</Link>}
          {(attention > data.needsAttention.length || !canUpload) && <Link href={queues.attention}>{t.all} {arrow}</Link>}
        </div>
      </> : <p className={styles.clear}>{t.clear}</p>,
    },
    { id: "recent", label: t.recent, panel: table("recent", data.recentApplications) },
  ];
  if (data.recentDecisions.length) {
    views.push({
      id: "decisions", label: t.decisions,
      panel: <>
        {table("decisions", data.recentDecisions)}
        <div className={styles.links}><Link href={queues.decisions}>{t.moreDecisions} {arrow}</Link></div>
      </>,
    });
  }

  return <HomeCaseViews label={t.title} views={views} rtl={locale === "ar"}/>;
}
