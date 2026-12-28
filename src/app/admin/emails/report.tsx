import Link from "next/link";
import type { UiLocale } from "@/lib/ui-i18n";
import type { Incident, MailActivity } from "@/lib/visa-os-gmail/activity";
import { DeliveryReviewForm } from "./review-form";

export function MailReport({data:d,locale,owner}:{data:MailActivity|null;locale:UiLocale;owner:boolean}){
  const t=(fr:string,en:string,ar:string)=>locale==="ar"?ar:locale==="en"?en:fr;
  const clock=new Intl.DateTimeFormat(locale==="en"?"en-GB":locale,{
    timeZone:"Africa/Algiers",numberingSystem:"latn",day:"numeric",month:"short",
    hour:"2-digit",minute:"2-digit",hourCycle:"h23"
  });
  const date=(at:string)=><time dateTime={at}>{clock.format(new Date(at))}</time>;
  const duration=(sec:number|null)=>{
    if(sec===null)return t("Aucun cas résolu","No completed case","لا توجد حالات مكتملة");
    const minutes=Math.floor(sec/60);
    if(!minutes)return t("Moins d’une minute","Under one minute","أقل من دقيقة");
    const m=minutes%60+ t(" min"," min"," د");
    return minutes<60?m:[Math.floor(minutes/60)+t(" h"," h"," س"),minutes%60?m:""].join(" ").trim();
  };
  const title=t("E-mails transactionnels","Transactional email","البريد الآلي");
  const head=<header className="mail-head">
    <div><h1>{title}</h1>{d?<p>{date(d.now)} · {t("Heure d’Alger","Algiers time","بتوقيت الجزائر")}</p>:null}</div>
    <form action="/admin/emails" method="get"><button className="btn-secondary btn-sm">{t("Actualiser","Refresh","تحديث")}</button></form>
  </header>;
  if(!d)return <div className="mail-report">{head}<p className="mail-attention" role="alert">{t("Le suivi est indisponible. Actualisez la page avant toute intervention.",
    "Activity data is unavailable. Refresh the page before taking action.","المتابعة غير متاحة. حدّث الصفحة قبل أي إجراء.")}</p></div>;
  const late=!d.tick||Date.parse(d.now)-Date.parse(d.tick)>30*60_000;
  const state=d.sample?t("Aperçu fictif. Aucun envoi réel.","Sample data. No real email is sent.","بيانات تجريبية. لا تُرسل رسائل حقيقية."):
    !d.active?t("Envois interrompus ou configuration incomplète","Sending paused or configuration incomplete","الإرسال متوقّف أو الإعدادات غير مكتملة"):
    late?t("Planificateur à vérifier","Check the scheduler","تحقّق من المجدول"):
    !d.reminders?t("Relances suspendues","Reminders paused","التذكيرات متوقّفة"):
    t("Envois actifs","Sending active","الإرسال نشط");
  const label={
    permanent:t("Adresse à vérifier","Check address","مراجعة العنوان"),
    temporary:t("Nouvelle tentative prévue","Retry scheduled","ستُعاد المحاولة"),
    ambiguous:t("Réponse inconnue. Ne pas renvoyer.","Unknown result. Do not resend.","النتيجة غير معروفة. لا تُعد الإرسال."),
    guidance:t("Vérifier la consigne de remplacement","Review replacement instructions","مراجعة تعليمات الاستبدال"),
    rejected:t("Refus de l’API Gmail","Gmail API rejection","رفض واجهة Gmail"),
    configuration:t("Contrôler la configuration","Check configuration","مراجعة الإعدادات")
  };
  const team={visa:t("Visas","Visa team","التأشيرات"),accounts:t("Relations partenaires","Partner relations","علاقات الشركاء"),
    finance:t("Comptabilité","Accounting","المحاسبة"),technical:t("Exploitation","Operations","التشغيل")};
  const kind=(entry:Incident)=>{
    if(entry.kind==="REGISTRATION_RECEIVED")return t("Inscription","Registration","التسجيل");
    if(["ACTIVATION","REGISTRATION_ACTIVATION","ACTIVATION_REMINDER"].includes(entry.kind))return t("Invitation","Invitation","الدعوة");
    if(["PASSWORD_RESET","PASSWORD_CHANGED","ACCOUNT_READY"].includes(entry.kind))return t("Accès","Access","الوصول");
    if(entry.kind.includes("DOCUMENT"))return t("Pièces","Documents","المستندات");
    if(entry.kind.includes("TOPUP")||entry.kind==="REFUND_CREDITED")return t("Portefeuille","Wallet","المحفظة");
    if(entry.kind==="MESSAGE_POSTED")return t("Conversation","Conversation","المحادثة");
    return t("Dossier","Application","الطلب");
  };
  const metric=(name:string,value:number|string,problem=false)=>
    <div className={problem?"mail-attention":undefined}><dt>{name}</dt><dd>{value}</dd></div>;
  return <div className="mail-report" data-mail-report={d.sample?"sample":"live"}>
    {head}
    <div className="mail-status" role="status">
      <strong className={!d.sample&&(!d.active||late||!d.reminders)?"mail-attention":undefined}>{state}</strong>
      <span>{t("Dernier passage","Last run","آخر تشغيل")} · {d.tick?date(d.tick):t("Aucun","None","لا يوجد")}</span>
      <span>{t("En attente de traitement","Due for processing","بانتظار المعالجة")} · <b>{d.backlog}</b></span>
    </div>
    <section aria-labelledby="mail-review">
      <div className="mail-line"><h2 id="mail-review">{t("À traiter","Needs attention","بحاجة إلى متابعة")} <span>({d.issues})</span></h2>
        {owner&&!d.sample?<DeliveryReviewForm locale={locale}/>:null}
      </div>
      {owner&&d.pendingReview?<p><Link prefetch={false} href="/admin/recovery">
        {t("Demandes d’accès à vérifier","Access requests awaiting review","طلبات الوصول للمراجعة")} ({d.pendingReview})</Link></p>:null}
      {d.issues?<><p>{t("Incidents et consignes à vérifier sur 30 jours. Les plus récents apparaissent en premier.",
        "Incidents and instructions to review over 30 days, newest first.","الحالات والتعليمات المطلوب مراجعتها خلال 30 يومًا، بدءًا بالأحدث.")}</p>
        <ul className="mail-incidents">
          {d.incidents.map(item=><li key={item.ref}>
            <div>{date(item.at)}<small dir="ltr">{item.ref.slice(0,8)}</small></div>
            <div><strong>{label[item.category]}</strong><small>{kind(item)} · {team[item.team]}</small></div>
            <div className="mail-links">
              {item.href?<Link prefetch={false} href={item.href}>{item.category==="guidance"?t("Voir les pièces","View documents","عرض المستندات"):t("Examiner","Review","مراجعة")}</Link>:null}
              {owner&&item.correctable&&!d.sample?<DeliveryReviewForm locale={locale} dispatch={item.ref}/>:null}
            </div>
          </li>)}
        </ul>
        {d.issues>d.incidents.length?<p>{t("Affichage limité aux 40 derniers cas.","Showing the latest 40 entries.","تظهر آخر 40 حالة.")}</p>:null}</>:
        <p>{t("Aucun incident en attente sur les 30 derniers jours.","No open incidents in the last 30 days.","لا توجد حالات معلقة خلال آخر 30 يومًا.")}</p>}
    </section>
    <section aria-labelledby="mail-volume">
      <h2 id="mail-volume">{t("Envois sur 24 heures","Email in the last 24 hours","الإرسال خلال 24 ساعة")}</h2>
      <p>{t("Une acceptation par Gmail ne garantit pas la réception. Les retours définitifs sont confirmés par l’équipe.",
        "Acceptance by Gmail does not guarantee delivery. The team verifies permanent bounces.",
        "قبول Gmail للرسالة لا يضمن وصولها. يتحقّق الفريق من حالات الرفض النهائي.")}</p>
      <div className="mail-columns">
        <dl>
          {metric(t("Acceptés par Gmail","Accepted by Gmail","قبِلها Gmail"),d.accepted)}
          {metric(t("Rejets après acceptation","Bounces after acceptance","رفض بعد القبول"),d.rejections,d.rejections>0)}
          {metric(t("Échecs d’envoi","Failed submissions","تعذّر الإرسال"),d.failed,d.failed>0)}
          {metric(t("Résultats incertains","Uncertain outcomes","نتائج غير مؤكّدة"),d.uncertain,d.uncertain>0)}
        </dl>
        <dl>
          {metric(t("Relances acceptées","Reminders accepted","تذكيرات مقبولة"),d.reminded)}
          {metric(t("Relances écartées","Reminders suppressed","تذكيرات مستبعدة"),d.retired)}
          {metric(t("Envois évités par regroupement","Sends avoided by grouping","رسائل جُمعت مع غيرها"),d.grouped+d.covered)}
          {metric(t("Doublons d’un même événement","Duplicate sends for one event","تكرار إرسال الحدث نفسه"),d.duplicates,d.duplicates>0)}
        </dl>
      </div>
      <label className="mail-budget"><span>{t("Réservations sur 24 h glissantes","Rolling 24-hour reservations","الحجوزات في آخر 24 ساعة")}</span>
        <bdi dir="ltr">{d.reserved} / 1 500</bdi>
        <progress max="1500" value={d.reserved}>{d.reserved}</progress>
      </label>
    </section>
    <section aria-labelledby="mail-follow">
      <h2 id="mail-follow">{t("Suivi des demandes","Request follow-up","متابعة الطلبات")}</h2>
      <p>{t("Délais médians des demandes résolues parmi les envois acceptés sur 24 h. Chaque relance est vérifiée à son échéance.",
        "Median time to completion for resolved requests associated with emails accepted in the last 24 hours. Each reminder is checked again when due.",
        "المدة الوسيطة لإنجاز الطلبات المكتملة المرتبطة برسائل قُبلت خلال 24 ساعة. يُراجع كل تذكير عند موعده.")}</p>
      <div className="mail-columns">
        <dl>{metric(t("Remplacement d’une pièce","Document replacement","استبدال مستند"),duration(d.docs))}
          {metric(t("Activation du compte","Account activation","تفعيل الحساب"),duration(d.activation))}</dl>
        <dl>{metric(t("Relances à venir","Upcoming reminders","التذكيرات القادمة"),d.scheduled)}
          {metric(t("Reprises techniques prévues","Scheduled retries","محاولات مجدولة"),d.retries)}</dl>
      </div>
    </section>
  </div>;
}
