import Link from "next/link";
import {portalPageUser} from "@/lib/page-auth";
import {hasPermission} from "@/lib/rbac";
import {getUiLocale} from "@/lib/ui-i18n";
import {PageHeader} from "@/components/ui";
import {AcademyQuiz} from "./quiz";
export const dynamic="force-dynamic";
const copy={
fr:{title:"ESSAFARIA Academy",subtitle:"Guides essentiels pour vos opérations visa.",open:"Ouvrir le module",guides:[
["Première demande","Sélectionnez une prestation active, vérifiez ses conditions et choisissez le type de visa. Ajoutez les voyageurs, puis les documents demandés. Vérifiez le prix et le récapitulatif avant de soumettre. Un brouillon n'est pas une demande transmise."],
["Documents et conformité","Suivez la liste documentaire propre à chaque prestation. Utilisez des documents lisibles et complets. Vérifiez que les informations saisies correspondent au passeport. Si le service demande un remplacement, utilisez la demande de correction correspondante."],
["Suivi des dossiers","Ouvrez la rubrique Dossiers pour retrouver les statuts et les prochaines actions. Consultez les messages et les notifications du portail. Une demande déposée ne garantit pas la délivrance du visa."],
["Portefeuille et transactions","Consultez le solde et l'historique si votre compte dispose des permissions financières. Utilisez les instructions de recharge officielles. Les crédits de portefeuille ne sont pas des commandes de visa."],
["Communication commerciale","L'administrateur de votre agence peut choisir les préférences marketing disponibles et retirer son accord. Les notifications opérationnelles concernant vos dossiers restent distinctes."]]},
en:{title:"ESSAFARIA Academy",subtitle:"Essential guides for visa operations.",open:"Open workspace",guides:[
["First application","Select an active service, check its conditions and visa type. Add travellers and required documents. Review the price and summary before submitting. A draft is not a submitted application."],
["Documents and compliance","Follow the document checklist for the chosen service. Upload legible, complete documents. Check that entered details match the passport. Use the relevant correction request when a replacement is requested."],
["Case tracking","Open Applications to see statuses and next actions. Check messages and portal notifications. Submission does not guarantee visa issuance."],
["Wallet and transactions","Review balance and transaction history if your account has financial permissions. Follow official top-up instructions. Wallet credits are not visa orders."],
["Marketing communications","Your agency administrator can choose available marketing preferences or withdraw consent. Operational case notifications are separate."]]},
ar:{title:"أكاديمية ESSAFARIA",subtitle:"أدلة أساسية لعمليات التأشيرات.",open:"فتح القسم",guides:[
["الطلب الأول","اختر خدمة نشطة وتحقق من شروطها ونوع التأشيرة. أضف المسافرين والوثائق المطلوبة. راجع السعر والملخص قبل الإرسال. المسودة ليست طلبا مرسلا."],
["الوثائق والمطابقة","اتبع قائمة الوثائق الخاصة بالخدمة. ارفع وثائق واضحة وكاملة. تحقق من تطابق البيانات مع جواز السفر. استخدم طلب التصحيح المناسب عند طلب استبدال وثيقة."],
["متابعة الملفات","افتح قسم الطلبات لمعرفة الحالة والخطوة التالية. راجع الرسائل والإشعارات. إيداع الطلب لا يضمن إصدار التأشيرة."],
["المحفظة والمعاملات","راجع الرصيد وسجل المعاملات إذا كانت لديك الصلاحيات المالية. اتبع تعليمات التعبئة الرسمية. تعبئة المحفظة ليست طلب تأشيرة."],
["التواصل التجاري","يمكن لمسؤول الوكالة اختيار تفضيلات التسويق المتاحة أو سحب الموافقة. إشعارات الملفات التشغيلية منفصلة."]]}
} as const;
export default async function AcademyPage(){
 const u=await portalPageUser(),locale=await getUiLocale(),c=copy[locale];
 const routes=["/portal/applications/new","/portal/applications","/portal/applications","/portal/wallet","/portal/profile/marketing"];
 return <div className="max-w-4xl space-y-6" dir={locale==="ar"?"rtl":"ltr"}><PageHeader title={c.title} subtitle={c.subtitle}/>{c.guides.map(([title,body],i)=><section key={title} className="border-b border-line pb-5"><h2 className="text-lg font-semibold">{title}</h2><p className="mt-2 text-sm leading-relaxed text-slate-700">{body}</p>{(i!==0||hasPermission(u,"applications.create"))&&(i!==3||hasPermission(u,"wallet.view.own"))&&<Link href={routes[i]!} className="mt-3 inline-block text-sm font-medium underline">{c.open}</Link>}</section>)}<AcademyQuiz key={u.id} locale={locale} scope={u.id}/></div>
}
