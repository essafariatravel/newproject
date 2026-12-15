import Link from "next/link";
import {notFound} from "next/navigation";
import {adminPageUser} from "@/lib/page-auth";
import {getUiLocale} from "@/lib/ui-i18n";
import {smartStaffAllowed,listSmartStaffCases} from "@/lib/smart-rule-staff";
import {hasPermission} from "@/lib/rbac";
import {PageHeader} from "@/components/ui";
export const dynamic="force-dynamic";
export default async function SmartStaffCases({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const user=await adminPageUser();if(!smartStaffAllowed(user))notFound();
 const sp=await searchParams,filter=sp.profile==="minor"?"minor":sp.profile==="adult"?"adult":"all",locale=await getUiLocale();
 const t={fr:{title:"Dossiers conditionnels",all:"Tous",minor:"Mineurs",adult:"Adultes",ref:"Référence",profile:"Profil",docs:"Pièces reçues",none:"Aucun dossier conditionnel",back:"Retour aux dossiers",limit:"100 derniers dossiers qualifiés"},en:{title:"Conditional applications",all:"All",minor:"Minors",adult:"Adults",ref:"Reference",profile:"Profile",docs:"Documents received",none:"No conditional applications",back:"Back to applications",limit:"Latest 100 qualified applications"},ar:{title:"الطلبات المشروطة",all:"الكل",minor:"القصر",adult:"البالغون",ref:"المرجع",profile:"الفئة",docs:"الوثائق المستلمة",none:"لا توجد طلبات مشروطة",back:"العودة إلى الطلبات",limit:"آخر 100 طلب مؤهل"}}[locale];
 const rows=await listSmartStaffCases(user,filter);
 return <><PageHeader title={t.title} subtitle={t.limit} actions={<><Link href="/admin/applications" className="btn-secondary">{t.back}</Link>{user.role==="SUPER_ADMIN"?<Link className="btn-secondary" href="/admin/applications/smart-rules/editor">{({fr:"Simuler une règle",en:"Simulate policy",ar:"محاكاة قاعدة"})[locale]}</Link>:null}{hasPermission(user,"applications.submit.override")&&hasPermission(user,"documents.review")&&user.role!=="ACCOUNTING"?<Link href="/admin/applications/smart-rules/waivers" className="btn-secondary">{({fr:"Dispenses",en:"Waivers",ar:"الإعفاءات"})[locale]}</Link>:null}</>}/><nav className="mb-4 flex gap-2 flex-wrap">{(["all","minor","adult"] as const).map(f=><Link key={f} aria-current={f===filter?"page":undefined} href={"/admin/applications/smart-rules?profile="+f} className={f===filter?"btn-primary":"btn-secondary"}>{t[f]}</Link>)}</nav>{rows.length?<div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th className="text-start py-3">{t.ref}</th><th className="text-start">{t.profile}</th><th className="text-start">{t.docs}</th></tr></thead><tbody>{rows.map(r=><tr key={r.id} className="border-t"><td className="py-3"><Link href={"/admin/applications/"+r.id} className="font-semibold">{r.reference}</Link></td><td>{r.isMinor?t.minor:t.adult} · {r.age}</td><td>{r.received}/{r.required}</td></tr>)}</tbody></table></div>:<p>{t.none}</p>}</>
}
