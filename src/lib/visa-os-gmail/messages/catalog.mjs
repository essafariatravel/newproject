// One positive list. A template, a notification or an enabled transport alone
// never confers permission to send. Require the exact audience at both gates.
const access = ['ACCESS'], updates = ['UPDATES'];
const policy = new Map([
  ['REGISTRATION_RECEIVED',['UPDATES','REGISTRATIONS']],
  ['REGISTRATION_ACTIVATION',['ACCESS','REGISTRATIONS']],
  ['ACTIVATION',access], ['PASSWORD_RESET',access],
  ['ACCOUNT_READY',updates], ['PASSWORD_CHANGED',updates],
  ['APPLICATION_SUBMITTED',updates], ['FIRST_SUBMISSION',updates],
  ['MESSAGE_POSTED',updates], ['APPLICATION_DECISION',updates],
  ['DOCUMENT_REQUESTED',updates], ['CANCELLATION_APPROVED',updates],
  ['CANCELLATION_REFUSED',updates], ['WALLET_TOPUP_DECIDED',updates],
  ['TOPUP_REQUESTED',['UPDATES','STAFF']],
  ['VISA_READY',updates], ['MISSING_DOCUMENTS',updates],
  ['REFUND_CREDITED',updates], ['ACTIVATION_REMINDER',['ACCESS','UPDATES']],
]);
export const TYPES = Object.freeze([...policy.keys()]);
export function audienceFor(type) {
  return !policy.has(type) ? null : type === 'TOPUP_REQUESTED' ? 'staff' : 'agency';
}
export function permits(env,type,audience) {
  return policy.has(type) && audienceFor(type) === audience &&
    policy.get(type).every(flag => env['VISA_OS_GMAIL_'+flag] === '1');
}

export const variants = [
  ['01','REGISTRATION_RECEIVED','Inscription reçue'],
  ['02','REGISTRATION_ACTIVATION','Bienvenue · inscription'],
  ['02m','ACTIVATION','Bienvenue · création manuelle'],
  ['03','PASSWORD_RESET','Réinitialisation'],
  ['04','ACCOUNT_READY','Espace activé'],
  ['05','PASSWORD_CHANGED','Mot de passe modifié'],
  ['06','APPLICATION_SUBMITTED','Reçu de dépôt'],
  ['07','MESSAGE_POSTED','Nouveau message'],
  ['07g','MESSAGE_POSTED','Messages regroupés'],
  ['08','APPLICATION_DECISION','Décision favorable'],
  ['08r','APPLICATION_DECISION','Décision de refus'],
  ['09','DOCUMENT_REQUESTED','Pièce à remplacer'],
  ['10','CANCELLATION_APPROVED','Annulation acceptée'],
  ['10c','CANCELLATION_APPROVED','Annulation et crédit'],
  ['11','CANCELLATION_REFUSED','Annulation refusée'],
  ['12','WALLET_TOPUP_DECIDED','Recharge créditée'],
  ['12p','WALLET_TOPUP_DECIDED','Crédit partiel'],
  ['12r','WALLET_TOPUP_DECIDED','Recharge refusée'],
  ['13','TOPUP_REQUESTED','Recharge à vérifier'],
  ['14','VISA_READY','Visa disponible'],
  ['15','MISSING_DOCUMENTS','Pièces manquantes'],
  ['16','REFUND_CREDITED','Remboursement crédité'],
  ['17','ACTIVATION_REMINDER','Activation en attente'],
  ['17m','ACTIVATION_REMINDER','Renouvellement à demander'],
  ['18','FIRST_SUBMISSION','Premier dossier'],
];
