import "./emails.css";
import { notFound } from "next/navigation";
import { adminPageUser } from "@/lib/page-auth";
import { getUiLocale } from "@/lib/ui-i18n";
import { canReadMailActivity,readMailActivity } from "@/lib/visa-os-gmail/activity";
import { MailReport } from "./report";

export const dynamic="force-dynamic";

export default async function EmailActivityPage(){
  const actor=await adminPageUser();
  if(!canReadMailActivity(actor))notFound();
  const [locale,data]=await Promise.all([getUiLocale(),readMailActivity(actor)]);
  return <MailReport locale={locale} data={data} owner={actor.role==="SUPER_ADMIN"}/>;
}
