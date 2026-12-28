// Texte brut uniquement. Le transport gère les en-têtes et l'encodage MIME.
// Ne pas enregistrer le champ text des messages d'accès dans les journaux.
import { agencyReset } from './reset.mjs';
import { updateCopy } from './catalog.mjs';

const ORIGIN = 'https://visa.essafariavoyages.com';
const PORTAL = ORIGIN + '/portal';
const STAFF = ORIGIN + '/admin';
const HOUR_MS = 3_600_000;
const BRAND = 'ESSAFARIA VISA OS';
const PATH_PATTERN = /^\/reset-access\/[a-zA-Z0-9_-]{20,90}$/;
const REGISTRATION_PATH_PATTERN = /^\/activate\/[a-zA-Z0-9_-]{20,90}$/;
const ACCESS = {
  ACTIVATION: { hours: 24, pattern: PATH_PATTERN },
  REGISTRATION_ACTIVATION: { hours: 72, pattern: REGISTRATION_PATH_PATTERN },
  REGISTRATION_FOLLOWUP: { hours: 72, pattern: /^\/agency\/verification\/[a-zA-Z0-9_-]{43}$/ },
  PASSWORD_RESET: { hours: 2, agencyHours: 24, pattern: PATH_PATTERN },
};
const TIMESTAMP_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;

function timestamp(value) {
  let ms = NaN;
  if (value instanceof Date) {
    ms = Date.prototype.getTime.call(value);
  } else if (typeof value === 'string' && value.length <= 29) {
    const match = TIMESTAMP_PATTERN.exec(value);
    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);
      // Date.parse normalise certains jours inexistants au mois suivant.
      if (year >= 1000 && day <= new Date(Date.UTC(year, month, 0)).getUTCDate()) {
        ms = Date.parse(value);
      }
    }
  }
  if (!Number.isFinite(ms)) throw new RangeError('INVALID_ACCESS_TIMESTAMP');
  return ms;
}

function formatExpiry(expiry, locale) {
  const options = { timeZone: 'Africa/Algiers' };
  const date = new Intl.DateTimeFormat(locale, { ...options, dateStyle: 'long' }).format(expiry);
  const time = new Intl.DateTimeFormat(locale, { ...options, timeStyle: 'medium', hourCycle: 'h23' }).format(expiry);
  return [date, time];
}

const copies = {
  fr: {
    locale: 'fr-FR',
    hello: 'Bonjour,',
    ACTIVATION: ['Activez votre compte', 'Votre accès au portail a été approuvé. Ouvrez ce lien pour activer votre compte et choisir votre mot de passe.'],
    REGISTRATION_FOLLOWUP: ['Complétez votre inscription', 'Pour poursuivre l’examen de votre inscription, nous avons besoin de pièces complémentaires. Utilisez ce lien pour consulter la demande et déposer les pièces.'],
    followupExpiry: (date, time) => `Ce lien temporaire expire le ${date} à ${time}, heure d’Alger. Ne le partagez pas.`,
    PASSWORD_RESET: ['Réinitialisez votre mot de passe', 'Pour choisir un nouveau mot de passe, ouvrez ce lien.'],
    INTERNAL_TEST: ['Test interne de messagerie', 'Ceci est un message de test. Aucune action n’est nécessaire.'],
    expiry: (date, time) => `Ce lien à usage unique expire le ${date} à ${time}, heure d’Alger. Ne le partagez pas.`,
    warning: 'Si vous n’avez pas demandé ce lien, ne l’ouvrez pas et prévenez notre équipe en répondant à ce message.',
    support: 'Besoin d’aide ? Répondez à ce message sans joindre de document ni communiquer de données personnelles.',
  },
  ar: {
    locale: 'ar-DZ-u-nu-latn',
    hello: 'مرحبًا،',
    ACTIVATION: ['تفعيل حسابك', 'تمت الموافقة على طلبك للدخول إلى البوابة. افتح الرابط التالي لتفعيل حسابك واختيار كلمة المرور.'],
    REGISTRATION_FOLLOWUP: ['استكمال تسجيل وكالتك', 'نحتاج إلى مستندات إضافية لمتابعة دراسة طلب التسجيل. استخدم الرابط التالي للاطّلاع على الطلب وإيداع المستندات.'],
    followupExpiry: (date, time) => `تنتهي صلاحية هذا الرابط المؤقت يوم ${date} على الساعة ${time} بتوقيت الجزائر. لا تشاركه مع أي شخص.`,
    PASSWORD_RESET: ['إعادة تعيين كلمة المرور', 'لاختيار كلمة مرور جديدة، افتح الرابط التالي.'],
    INTERNAL_TEST: ['اختبار داخلي للبريد الإلكتروني', 'هذه رسالة اختبار. لا يلزم اتخاذ أي إجراء.'],
    expiry: (date, time) => `هذا الرابط صالح لمرة واحدة وينتهي يوم ${date} على الساعة ${time} بتوقيت الجزائر. لا تشاركه مع أي شخص.`,
    warning: 'إذا لم تطلب هذا الرابط، فلا تفتحه وأبلغ فريقنا بالرد على هذه الرسالة.',
    support: 'هل تحتاج إلى مساعدة؟ يمكنك الرد على هذه الرسالة من دون إرفاق مستندات أو إرسال بيانات شخصية.',
  },
  en: {
    locale: 'en-GB',
    hello: 'Hello,',
    ACTIVATION: ['Activate your account', 'Your portal access has been approved. Use the link below to activate your account and choose a password.'],
    REGISTRATION_FOLLOWUP: ['Complete your registration', 'We need additional documents to continue reviewing your registration. Use this link to check the request and upload the documents.'],
    followupExpiry: (date, time) => `This temporary link expires on ${date} at ${time} (Algiers time). Do not share it.`,
    PASSWORD_RESET: ['Reset your password', 'Use the link below to choose a new password.'],
    INTERNAL_TEST: ['Internal email test', 'This is a test message. No action is required.'],
    expiry: (date, time) => `This single-use link expires on ${date} at ${time} (Algiers time). Do not share it.`,
    warning: 'If you did not request this link, leave it unopened and reply to this email to let our team know.',
    support: 'Need help? Reply to this email without attaching documents or sharing personal information.',
  },
};

/**
 * @param {{type: string, locale?: string, audience?: 'staff'|'agency', expiresAt?: Date|string, path?: string, now?: Date|string}} input
 * @returns {{subject: string, text: string}}
 */
export function composePortalMessage({ type, locale, audience, expiresAt, path, now = new Date() }) {
  const lang = typeof locale === 'string' ? /^(fr|ar|en)(?:-[a-z]{2})?$/i.exec(locale)?.[1]?.toLowerCase() : undefined;
  const language = lang ?? 'fr';
  const copy = copies[language];
  const registration = type === 'REGISTRATION_ACTIVATION';
  const template = registration ? 'ACTIVATION' : type;
  const body = [copy.hello];
  let subject;
  switch (type) {
    case 'REGISTRATION_FOLLOWUP':
    case 'REGISTRATION_ACTIVATION':
    case 'ACTIVATION':
    case 'PASSWORD_RESET': {
      const { pattern, hours, agencyHours } = ACCESS[type];
      if (typeof path !== 'string' || !pattern.test(path)) throw new TypeError('INVALID_ACCESS_PATH');
      const expiry = timestamp(expiresAt);
      const remaining = expiry - timestamp(now);
      const max = (audience === 'agency' ? agencyHours ?? hours : hours) * HOUR_MS;
      if (remaining <= 0 || remaining > max) throw new RangeError('INVALID_ACCESS_LIFETIME');
      subject = copy[template][0];
      if (type === 'PASSWORD_RESET' && audience === 'agency') {
        const reset = agencyReset[language];
        body.push(reset.intro, ORIGIN + path, reset.privacy, reset.note);
        break;
      }
      const followup = type === 'REGISTRATION_FOLLOWUP';
      const describeExpiry = followup ? copy.followupExpiry : copy.expiry;
      body.push(copy[template][1], ORIGIN + path, describeExpiry(...formatExpiry(expiry, copy.locale)),
        followup ? copy.support : copy.warning);
      break;
    }
    case 'INTERNAL_TEST':
      subject = copy.INTERNAL_TEST[0];
      body.push(copy.INTERNAL_TEST[1]);
      break;
    default: {
      if ((type === 'RECOVERY_REQUESTED' || type === 'REGISTRATION_FILES_RECEIVED') && audience !== 'staff') {
        throw new TypeError('INVALID_MAIL_AUDIENCE');
      }
      const update = updateCopy(type, language);
      subject = update.subject;
      body.push(update.message);
      if (update.showPortal) body.push(audience === 'staff' ? STAFF : PORTAL);
      body.push(copy.support);
    }
  }
  body.push(BRAND);
  return { subject: subject + ' — ' + BRAND, text: body.join('\n\n') };
}
