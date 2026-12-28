"use client";

import { useActionState } from "react";
import type { UiLocale } from "@/lib/ui-i18n";
import { reviewDelivery } from "./review";

export function DeliveryReviewForm({locale,dispatch}:{locale:UiLocale;dispatch?:string}){
  const [result,send,pending]=useActionState(reviewDelivery,"");
  const t=(fr:string,en:string,ar:string)=>locale==="ar"?ar:locale==="en"?en:fr;
  const success=result==="permanent"||result==="corrected";
  return <details className="mail-review">
    <summary>{dispatch?t("Clore après vérification","Close after verification","إغلاق بعد التحقق"):
      t("Signaler un rejet définitif","Record a permanent bounce","تسجيل رفض نهائي")}</summary>
    <form action={send}>
      <input name="mode" type="hidden" value={dispatch?"corrected":"permanent"} />
      {dispatch?<input name="dispatch" type="hidden" value={dispatch}/>:<>
        <p>{t("Rapprochez l’avis de non-distribution de l’original envoyé. Copiez uniquement le code de l’en-tête ",
          "Match the delivery report with the original sent message. Only copy the value of ",
          "طابق إشعار عدم التسليم مع الرسالة الأصلية. انسخ فقط قيمة الترويسة ")}<bdi dir="ltr">X-ESSAFARIA-Dispatch</bdi>.</p>
        <label>{t("Identifiant de l’envoi","Dispatch ID","معرّف الإرسال")}
          <input type="text" name="dispatch" className="input" dir="ltr" required minLength={36} maxLength={36} autoComplete="off"
            spellCheck={false} pattern="[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}" />
        </label>
      </>}
      <label className="mail-ack"><input type="checkbox" name="checked" value="yes" required/>
        {dispatch?t("J’ai vérifié l’adresse corrigée. Les anciens envois ne seront pas rejoués.",
          "I verified the corrected address. Old messages will not be resent.","تحقّقت من العنوان المصحح. لن تُعاد الرسائل السابقة."):
          t("J’ai confirmé le rejet définitif. Les relances de ce destinataire à cette adresse seront arrêtées.",
          "I confirmed a permanent bounce. Reminders for this recipient at this address will stop.",
          "تأكّدت من الرفض النهائي. ستتوقف تذكيرات هذا المستلم على هذا العنوان.")}
      </label>
      <button type="submit" className="btn-secondary btn-sm" disabled={pending}>{pending?t("Enregistrement…","Saving…","جارٍ الحفظ…"):
        dispatch?t("Clore l’incident","Close incident","إغلاق الحالة"):t("Enregistrer le rejet","Record bounce","تسجيل الرفض")}</button>
      {result&&!pending?<p role={success?"status":"alert"}>{success?t("Mise à jour enregistrée.","Update saved.","حُفظ التحديث."):
        result==="unchanged"?t("Vérifiez le code et l’état de l’envoi. Aucun changement enregistré.","Check the dispatch ID and status. No change was recorded.","تحقّق من معرّف الإرسال وحالته. لم يُسجّل أي تغيير."):
        t("Vérification impossible. Actualisez la page et contrôlez le statut.","Could not verify. Refresh this page and check the status.","تعذّر التحقّق. حدّث الصفحة وراجع الحالة.")}</p>:null}
    </form>
  </details>;
}
