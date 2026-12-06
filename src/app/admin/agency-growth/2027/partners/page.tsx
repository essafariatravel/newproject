import Link from "next/link";
import {adminPageUser} from "@/lib/page-auth";
import {requireGrowthAccess,growthWritesAllowed} from "@/lib/agency-growth-access";
import {getUiLocale} from "@/lib/ui-i18n";
import {adminReferrals} from "@/lib/growth-2027-partners";
import {loadGrowth2027} from "@/lib/growth-2027-data";
import {LoyaltyLab} from "./loyalty-lab";
import {verifyReferralAction} from "@/app/actions/growth-2027-partners";
import {PageHeader,EmptyState,Flash} from "@/components/ui";
import {flashFrom} from "@/lib/action-helpers";
export const dynamic="force-dynamic";
const copy={
fr:{title:"Fidélité & parrainage",note:"Vérification commerciale uniquement. Aucun bonus, cashback ou tarif attribué.",denied:"Accès refusé",back:"Growth OS 2027",sponsor:"Parrain",referred:"Inscription",state:"État",confirm:"Je confirme qu'il s'agit de deux entités distinctes.",verify:"Vérifier sans récompense",empty:"Aucun parrainage enregistré",states:{PENDING:"Inscription en cours",REJECTED:"Refusée",WAITING_ORDER:"Première commande attendue",REVIEW:"À vérifier",VERIFIED:"Vérifié"}},
en:{title:"Loyalty & referral",note:"Commercial review only. No bonus, cashback or tier assigned.",denied:"Access denied",back:"Growth OS 2027",sponsor:"Sponsor",referred:"Registration",state:"Status",confirm:"I confirm these are separate legal entities.",verify:"Verify without reward",empty:"No referrals recorded",states:{PENDING:"Registration pending",REJECTED:"Rejected",WAITING_ORDER:"Awaiting first order",REVIEW:"Review required",VERIFIED:"Verified"}},
ar:{title:"الولاء والإحالة",note:"مراجعة تجارية فقط. لا مكافأة أو استرداد أو مستوى ممنوح.",denied:"غير مصرح",back:"Growth OS 2027",sponsor:"المحيل",referred:"التسجيل",state:"الحالة",confirm:"أؤكد أنهما كيانان قانونيان مستقلان.",verify:"توثيق دون مكافأة",empty:"لا توجد إحالات",states:{PENDING:"تسجيل قيد الدراسة",REJECTED:"مرفوض",WAITING_ORDER:"بانتظار الطلب الأول",REVIEW:"يتطلب المراجعة",VERIFIED:"موثق"}}
} as const;
export default async function AdminPartnerPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const user=await adminPageUser(),locale=await getUiLocale(),c=copy[locale];
 try{requireGrowthAccess(user)}catch{return <EmptyState title={c.denied}/>}
 const [rows,report]=await Promise.all([adminReferrals(user),loadGrowth2027(user,new Date()).catch(()=>null)]),sp=await searchParams,writable=user.role==="SUPER_ADMIN"&&growthWritesAllowed();
 return <div className="space-y-5" dir={locale==="ar"?"rtl":"ltr"}><Link href="/admin/agency-growth/2027" className="text-sm underline">{c.back}</Link><PageHeader title={c.title} subtitle={c.note}/><Flash {...flashFrom(sp)}/>{report?<LoyaltyLab locale={locale} volumes={report.metrics.partners.map(p=>p.orders90)}/>:<EmptyState title={({fr:"Volumes indisponibles",en:"Volumes unavailable",ar:"الحجم غير متاح"})[locale]}/> }{rows.length===0?<EmptyState title={c.empty}/>:<div className="divide-y divide-slate-200">{rows.map(r=><article key={r.registrationId} className="space-y-2 py-4"><div className="grid grid-cols-1 gap-3 sm:grid-cols-3"><div><p className="text-xs text-slate-600">{c.sponsor}</p><p className="font-medium">{r.sponsorName}</p></div><div><p className="text-xs text-slate-600">{c.referred}</p><Link href={"/admin/registrations/"+r.registrationId} className="text-sm underline">{r.referredName}</Link></div><div><p className="text-xs text-slate-600">{c.state}</p><p className="text-sm">{c.states[r.stage]}</p></div></div>{writable&&r.canReview&&<form action={verifyReferralAction} className="flex flex-wrap items-center gap-3"><input type="hidden" name="id" value={r.registrationId}/><label className="flex items-center gap-2 text-sm"><input type="checkbox" name="confirmed" required/>{c.confirm}</label><button className="btn-secondary">{c.verify}</button></form>}</article>)}</div>}</div>
}
