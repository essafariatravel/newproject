import type { UiLocale } from "@/lib/ui-locale-values";

const copy = {
  en: {
    updated: "A newer version is available.",
    reload: "Reload page",
    login: "The page was updated. Enter your password again to sign in.",
    registrations: "The page was updated. Check the registration status before sending your changes again.",
    uncertain: "The sign-in result could not be confirmed. Reload to check your session before trying again.",
  },
  fr: {
    updated: "Une nouvelle version est disponible.",
    reload: "Recharger la page",
    login: "La page a été mise à jour. Saisissez à nouveau votre mot de passe pour vous connecter.",
    registrations: "La page a été mise à jour. Vérifiez l’état de la demande avant de renvoyer vos modifications.",
    uncertain: "Le résultat de la connexion n’a pas pu être confirmé. Rechargez la page pour vérifier votre session avant de réessayer.",
  },
  ar: {
    updated: "يتوفر إصدار أحدث.",
    reload: "إعادة تحميل الصفحة",
    login: "تم تحديث الصفحة. أدخل كلمة المرور مجددًا لتسجيل الدخول.",
    registrations: "تم تحديث الصفحة. تحقق من حالة الطلب قبل إعادة إرسال التغييرات.",
    uncertain: "تعذّر تأكيد نتيجة تسجيل الدخول. أعد تحميل الصفحة للتحقق من جلستك قبل إعادة المحاولة.",
  },
} satisfies Record<UiLocale, Record<string, string>>;

export function releaseRecoveryCopy(locale: UiLocale) {
  return copy[locale];
}
