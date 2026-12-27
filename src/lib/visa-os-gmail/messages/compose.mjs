// Texte brut uniquement. Le transport gère les en-têtes et l'encodage MIME.
// Ne pas enregistrer le champ text des messages d'accès dans les journaux.
const ORIGIN = 'https://visa.essafariavoyages.com';
const PORTAL = ORIGIN + '/portal';
const HOUR_MS = 3_600_000;
const BRAND = 'ESSAFARIA VISA OS';
const PATH_PATTERN = /^\/reset-access\/[a-zA-Z0-9_-]{20,90}$/;
const REGISTRATION_PATH_PATTERN = /^\/activate\/[a-zA-Z0-9_-]{20,90}$/;
const ACCESS_HOURS = { ACTIVATION: 24, REGISTRATION_ACTIVATION: 72, PASSWORD_RESET: 2 };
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
    ACTIVATION: ['Activez votre compte', 'Pour activer votre compte et choisir votre mot de passe, ouvrez ce lien.'],
    PASSWORD_RESET: ['Réinitialisez votre mot de passe', 'Pour choisir un nouveau mot de passe, ouvrez ce lien.'],
    DOCUMENT_REQUESTED: ['Une pièce est demandée', 'Consultez la demande dans votre espace agence et déposez la pièce directement dans le portail.'],
    APPLICATION_DECISION: ['Une décision est disponible', 'Connectez-vous à votre espace agence pour consulter la décision.'],
    INTERNAL_TEST: ['Test interne de messagerie', 'Ceci est un message de test. Aucune action n’est nécessaire.'],
    expiry: (date, time) => `Ce lien à usage unique expire le ${date} à ${time}, heure d’Alger. Ne le partagez pas.`,
    warning: 'Si vous n’avez pas demandé ce lien, ne l’ouvrez pas et prévenez notre équipe en répondant à ce message.',
    support: 'Besoin d’aide ? Répondez à ce message sans joindre de document ni communiquer de données personnelles.',
  },
  ar: {
    locale: 'ar-DZ-u-nu-latn',
    hello: 'مرحبًا،',
    ACTIVATION: ['تفعيل حسابك', 'لتفعيل حسابك واختيار كلمة المرور، افتح الرابط التالي.'],
    PASSWORD_RESET: ['إعادة تعيين كلمة المرور', 'لاختيار كلمة مرور جديدة، افتح الرابط التالي.'],
    DOCUMENT_REQUESTED: ['مطلوب مستند', 'اطّلع على الطلب في مساحة الوكالة وأرفق المستند المطلوب مباشرة عبر البوابة.'],
    APPLICATION_DECISION: ['القرار متاح الآن', 'سجّل الدخول إلى مساحة الوكالة للاطلاع على القرار.'],
    INTERNAL_TEST: ['اختبار داخلي للبريد الإلكتروني', 'هذه رسالة اختبار. لا يلزم اتخاذ أي إجراء.'],
    expiry: (date, time) => `هذا الرابط صالح لمرة واحدة وينتهي يوم ${date} على الساعة ${time} بتوقيت الجزائر. لا تشاركه مع أي شخص.`,
    warning: 'إذا لم تطلب هذا الرابط، فلا تفتحه وأبلغ فريقنا بالرد على هذه الرسالة.',
    support: 'هل تحتاج إلى مساعدة؟ يمكنك الرد على هذه الرسالة من دون إرفاق مستندات أو إرسال بيانات شخصية.',
  },
  en: {
    locale: 'en-GB',
    hello: 'Hello,',
    ACTIVATION: ['Activate your account', 'Use the link below to activate your account and choose a password.'],
    PASSWORD_RESET: ['Reset your password', 'Use the link below to choose a new password.'],
    DOCUMENT_REQUESTED: ['A document is required', 'Sign in to your agency workspace to review the request and upload the document directly to the portal.'],
    APPLICATION_DECISION: ['A decision is available', 'Sign in to your agency workspace to view the decision.'],
    INTERNAL_TEST: ['Internal email test', 'This is a test message. No action is required.'],
    expiry: (date, time) => `This single-use link expires on ${date} at ${time} (Algiers time). Do not share it.`,
    warning: 'If you did not request this link, leave it unopened and reply to this email to let our team know.',
    support: 'Need help? Reply to this email without attaching documents or sharing personal information.',
  },
};

/**
 * @param {{type: string, locale?: string, expiresAt?: Date|string, path?: string, now?: Date|string}} input
 * @returns {{subject: string, text: string}}
 */
export function composePortalMessage({ type, locale, expiresAt, path, now = new Date() }) {
  const lang = typeof locale === 'string' ? /^(fr|ar|en)(?:-[a-z]{2})?$/i.exec(locale)?.[1]?.toLowerCase() : undefined;
  const copy = copies[lang ?? 'fr'];
  const registration = type === 'REGISTRATION_ACTIVATION';
  const template = registration ? 'ACTIVATION' : type;
  const body = [copy.hello];
  switch (type) {
    case 'REGISTRATION_ACTIVATION':
    case 'ACTIVATION':
    case 'PASSWORD_RESET': {
      const pattern = registration ? REGISTRATION_PATH_PATTERN : PATH_PATTERN;
      if (typeof path !== 'string' || !pattern.test(path)) throw new TypeError('INVALID_ACCESS_PATH');
      const expiry = timestamp(expiresAt);
      const remaining = expiry - timestamp(now);
      const max = ACCESS_HOURS[type] * HOUR_MS;
      if (remaining <= 0 || remaining > max) throw new RangeError('INVALID_ACCESS_LIFETIME');
      body.push(copy[template][1], ORIGIN + path, copy.expiry(...formatExpiry(expiry, copy.locale)), copy.warning);
      break;
    }
    case 'DOCUMENT_REQUESTED':
    case 'APPLICATION_DECISION':
      body.push(copy[template][1], PORTAL, copy.support);
      break;
    case 'INTERNAL_TEST':
      body.push(copy[template][1]);
      break;
    default:
      throw new TypeError('UNSUPPORTED_PORTAL_MESSAGE');
  }
  body.push(BRAND);
  return { subject: copy[template][0] + ' — ' + BRAND, text: body.join('\n\n') };
}
