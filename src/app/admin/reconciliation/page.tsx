import "../billing/operations.css";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pageUser } from "@/lib/page-auth";
import { pool } from "@/lib/db";
import { getUiLocale } from "@/lib/ui-i18n";
import { flashFrom } from "@/lib/action-helpers";
import { createLegacyReconciliationService } from "@/lib/legacy-reconciliation";
import { scanReconciliationAction,recordReconciliationAction } from "@/app/actions/reconciliation";
import { AuditTime } from "@/components/audit-time";
import { Flash,PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/forms";
import { configuredStorageProvider } from "@/lib/storage-config";
export const dynamic="force-dynamic";
const words={en:{title:"Legacy reconciliation",intro:"History remains readable. Owner notes do not restore missing originals. Restoration is accepted only after the genuine persisted document and storage bytes have been verified.",scan:"Scan current records",empty:"No findings recorded. Run a scan before acceptance.",open:"Reconciliation required",restored:"Restored",decision:"Missing official decision",storage:"Missing storage object",note:"Owner or recovery note",record:"Record unresolved note",verify:"Verify restored originals",dossier:"Open dossier",provider:"Storage inventory is unavailable for this provider. Reconciliation is blocked."},fr:{title:"Régularisation des anciens dossiers",intro:"L'historique reste consultable. Les notes ne remplacent pas les originaux manquants. La restauration exige la vérification du document authentique enregistré et de ses données.",scan:"Analyser les dossiers",empty:"Aucun constat enregistré. Effectuez une analyse avant validation.",open:"Régularisation requise",restored:"Restauré",decision:"Décision officielle manquante",storage:"Fichier stocké manquant",note:"Note du propriétaire ou de récupération",record:"Enregistrer une note non résolue",verify:"Vérifier les originaux restaurés",dossier:"Ouvrir le dossier",provider:"L'inventaire du stockage est indisponible. La régularisation est bloquée."},ar:{title:"تسوية الملفات القديمة",intro:"يبقى السجل قابلاً للقراءة. لا تستعيد ملاحظات المالك الأصول المفقودة. تتطلب الاستعادة التحقق من الوثيقة الأصلية المحفوظة وبياناتها.",scan:"فحص الملفات الحالية",empty:"لا توجد نتائج مسجلة. قم بالفحص قبل الاعتماد.",open:"تسوية مطلوبة",restored:"تمت الاستعادة",decision:"قرار رسمي مفقود",storage:"ملف مخزن مفقود",note:"ملاحظة المالك أو الاستعادة",record:"تسجيل ملاحظة غير محلولة",verify:"التحقق من الأصول المستعادة",dossier:"فتح الملف",provider:"جرد التخزين غير متاح. التسوية متوقفة."}};
export default async function ReconciliationPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const user=await pageUser();if(user.agencyId||!["SUPER_ADMIN","ADMIN"].includes(user.role))notFound();
  const locale=await getUiLocale(),w=words[locale],sp=await searchParams;
  const supported=configuredStorageProvider()==="db";
  const issues=supported?await createLegacyReconciliationService(pool).list(user):[];
  const labels = {
    fr:{all:"Tous les constats", reference:"Référence du dossier", search:"Rechercher", none:"Aucun constat pour cette sélection.", clear:"Effacer les filtres"},
    en:{all:"All findings", reference:"Case reference", search:"Search", none:"No findings for these filters.", clear:"Clear filters"},
    ar:{all:"جميع النتائج", reference:"مرجع الملف", search:"بحث", none:"لا توجد نتائج لهذه التصفية.", clear:"مسح التصفية"},
  }[locale];
  const state=sp.state==="OPEN" || sp.state==="RESTORED" ? sp.state : "";
  const reference=typeof sp.reference==="string" ? sp.reference.trim() : "";
  const matching=issues.filter(i=>i.reference.toLowerCase().includes(reference.toLowerCase()));
  const pending=matching.filter(i=>i.status==="OPEN");
  const resolved=matching.filter(i=>i.status==="RESTORED");
  const visible=state==="OPEN"?pending:state==="RESTORED"?resolved:[...pending,...resolved];
  const links=[["",labels.all,matching.length],["OPEN",w.open,pending.length],["RESTORED",w.restored,resolved.length]] as const;
  return <div className="ops-records" dir={locale==="ar"?"rtl":"ltr"}><PageHeader title={w.title} subtitle={w.intro}/><Flash {...flashFrom(sp)}/>
    {supported?<form action={scanReconciliationAction}><SubmitButton className="btn-secondary">{w.scan}</SubmitButton></form>:<p role="alert">{w.provider}</p>}
    {supported && issues.length>0 && <>
      <nav className="ops-index" aria-label={w.title}>
        {links.map(([value,label,count])=>{
          const params=new URLSearchParams();
          if(value) params.set("state",value);
          if(reference) params.set("reference",reference);
          return <Link key={value} aria-current={value===state?"page":undefined} href={"/admin/reconciliation"+(params.size?"?"+params:"")}>{label} <bdi>{count}</bdi></Link>;
        })}
      </nav>
      <form method="get" action="/admin/reconciliation" className="filter-bar flex flex-wrap items-end gap-3">
        {state && <input type="hidden" name="state" value={state}/>}
        <div><label htmlFor="issue-search" className="label">{labels.reference}</label>
          <input id="issue-search" dir="ltr" className="input" name="reference" type="search" key={reference} defaultValue={reference}/></div>
        <button type="submit" className="btn-primary">{labels.search}</button>
        {(reference||state) && <Link className="filter-reset" href="/admin/reconciliation">{labels.clear}</Link>}
      </form>
      {!visible.length && <p role="status" className="ops-note">{labels.none}</p>}
    </>}
    <div className="ops-queue mt-6">{supported&&!issues.length?<p className="card p-6">{w.empty}</p>:null}
    {visible.map(i=><details key={i.id} className="ops-disclosure">
      <summary>
        <span className="ops-subject"><strong><bdi dir="ltr">{i.reference}</bdi></strong><span>{i.kind==="MISSING_OFFICIAL_DECISION"?w.decision:w.storage}</span></span>
        <span className="ops-state" data-open={i.status==="OPEN"}>{i.status==="OPEN"?w.open:w.restored}</span>
        <span className="ops-date"><AuditTime iso={i.detectedAt.toISOString()} locale={locale}/></span>
      </summary>
      <div className="ops-expanded">
      <div>
      <Link href={`/admin/applications/${i.applicationId}`} className="my-2 block underline"><bdi dir="ltr">{i.reference}</bdi> · {w.dossier}</Link>
      {i.storageKey?<p className="mt-2 break-all font-mono text-xs" dir="ltr">{i.storageKey}</p>:null}<p className="my-4 break-words text-sm">{i.note}</p>
      </div>
      <form action={recordReconciliationAction} className="space-y-4"><input type="hidden" name="issueId" value={i.id}/><label htmlFor={`note-${i.id}`} className="label">{w.note}</label><textarea id={`note-${i.id}`} name="note" required minLength={10} maxLength={2000} className="input"/>
        <div className="flex flex-wrap gap-2"><button name="outcome" value="OWNER_DISPOSITION" className="btn-secondary">{w.record}</button><button name="outcome" value="RESTORED" className="btn-secondary">{w.verify}</button></div></form>
    </div></details>)}</div></div>;
}
