// Trusted facts are loaded after commit. Never interpolate the saved notification text or URL.
const agencyCases = new Set(['APPLICATION_SUBMITTED','STATUS_CHANGED','DOCUMENTS_REQUIRED','DOCUMENT_REQUESTED',
  'DOCUMENT_REJECTED','RESUBMISSION_REQUIRED','DOCUMENT_ACCEPTED','APPLICATION_COMPLETED','APPLICATION_DECISION',
  'APPLICATION_CREATED','MESSAGE_POSTED','CANCELLATION_APPROVED','CANCELLATION_REFUSED']);
const staffCases = new Set(['APPLICATION_SUBMITTED','STATUS_CHANGED','APPLICATION_ASSIGNED','MESSAGE_POSTED',
  'DOCUMENT_REQUEST_FULFILLED','CANCELLATION_REQUESTED']);
const agencyEvents = new Set(['WALLET_ADJUSTED','REGISTRATION_APPROVED','AGENCY_ONBOARDED','WALLET_TOPUP_DECIDED']);
const staffRoles = ['SUPER_ADMIN','ADMIN','VISA_AGENT','ACCOUNTING'];
export function notificationAudience(r) {
  if (r.status !== 'ACTIVE' || !r.userId || !r.to) return null;
  const staff = r.owner === null && staffRoles.includes(r.role);
  const agency = r.owner && r.owner === r.agencyId && ['AGENCY_ADMIN','AGENCY_USER'].includes(r.role);
  if (!staff && !agency) return null;
  if (r.pending && r.type !== 'REGISTRATION_APPROVED') return null;
  if (r.link && !(staff ? /^\/admin(?:[/?#]|$)/ : /^\/portal(?:[/?#]|$)/).test(r.link)) return null;
  if (r.type === 'REGISTRATION_SUBMITTED') return staff && !r.agencyId && !r.applicationId ? 'staff' : null;
  if (!r.agencyId || r.agencyStatus !== 'ACTIVE') return null;
  if (!r.applicationId) {
    if (staff) return r.type === 'TOPUP_REQUESTED' ? 'staff' : null;
    if (['REGISTRATION_APPROVED','AGENCY_ONBOARDED'].includes(r.type) && r.role !== 'AGENCY_ADMIN') return null;
    return agencyEvents.has(r.type) ? 'agency' : null;
  }
  if (r.caseOwner !== r.agencyId || !(staff ? staffCases : agencyCases).has(r.type)) return null;
  if (r.type === 'APPLICATION_ASSIGNED' && r.assigned !== r.userId) return null;
  if (r.type === 'DOCUMENT_REQUESTED' && (r.requestStatus !== 'OPEN' || r.decidedAt)) return null;
  if (r.type === 'DOCUMENT_REQUEST_FULFILLED' && r.requestStatus !== 'FULFILLED') return null;
  if (r.type === 'APPLICATION_DECISION' && !r.decidedAt) return null;
  return staff ? 'staff' : 'agency';
}
