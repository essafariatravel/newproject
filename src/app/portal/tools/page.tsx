import { portalPageUser } from "@/lib/page-auth";
import { getUiLocale } from "@/lib/ui-i18n";
import { PageHeader } from "@/components/ui";
import { deskTitles } from "@/lib/travel-desk";
import { TravelDesk } from "./travel-desk";
import styles from "./tools.module.css";

export default async function AgencyToolsPage() {
  await portalPageUser();
  const locale = await getUiLocale();
  return <div className={styles.desk} dir={locale === "ar" ? "rtl" : "ltr"}>
    <PageHeader title={deskTitles[locale]} subtitle={{
      fr: "Préparez une estimation en dinars. Les données restent sur cette page et ne modifient pas le portefeuille.",
      en: "Prepare an estimate in dinars. Entries stay on this page and do not affect your wallet.",
      ar: "أعدّ تقديراً بالدينار. تبقى البيانات في هذه الصفحة ولا تؤثر على رصيد المحفظة.",
    }[locale]} />
    <TravelDesk locale={locale} />
  </div>;
}
