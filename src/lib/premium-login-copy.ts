import type { UiLocale } from "./ui-locale-values";

export const premiumLoginCopy = {
  fr: {
    title: ["Bienvenue", "à bord."],
    introduction: "Utilisez l’adresse e-mail associée à votre compte.",
    back: "Retour au site",
    email: "Adresse e-mail",
    emailExample: "vous@exemple.com",
    caps: "Verr. maj. activé",
    alternative: "Utiliser plutôt",
    newPartner: "Pas encore partenaire ?",
  },
  en: {
    title: ["Welcome", "aboard."],
    introduction: "Use the email address linked to your account.",
    back: "Back to website",
    email: "Email address",
    emailExample: "you@example.com",
    caps: "Caps Lock is on",
    alternative: "Did you mean",
    newPartner: "New to Essafaria?",
  },
  ar: {
    title: ["مرحباً", "بعودتكم."],
    introduction: "استخدموا البريد الإلكتروني المسجّل لحسابكم.",
    back: "العودة إلى الموقع",
    email: "البريد الإلكتروني",
    emailExample: "you@example.com",
    caps: "مفتاح الأحرف الكبيرة مفعّل",
    alternative: "هل تقصدون",
    newPartner: "لستم شركاء بعد؟",
  },
} satisfies Record<UiLocale, {
  title: [string, string];
  introduction: string;
  back: string;
  email: string;
  emailExample: string;
  caps: string;
  alternative: string;
  newPartner: string;
}>;
