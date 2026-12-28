import type { Pool } from 'pg';
export type AccessKind = 'ACTIVATION' | 'PASSWORD_RESET' | 'REGISTRATION_ACTIVATION';
export type UpdateKind =
  | 'APPLICATION_SUBMITTED'
  | 'STATUS_CHANGED'
  | 'DOCUMENTS_REQUIRED'
  | 'DOCUMENT_REQUESTED'
  | 'DOCUMENT_REJECTED'
  | 'RESUBMISSION_REQUIRED'
  | 'DOCUMENT_ACCEPTED'
  | 'APPLICATION_COMPLETED'
  | 'APPLICATION_DECISION'
  | 'PRICE_ADJUSTED'
  | 'WALLET_ADJUSTED'
  | 'APPLICATION_CREATED'
  | 'APPLICATION_ASSIGNED'
  | 'MESSAGE_POSTED'
  | 'REGISTRATION_SUBMITTED'
  | 'REGISTRATION_APPROVED'
  | 'REGISTRATION_REJECTED'
  | 'AGENCY_ONBOARDED'
  | 'TOPUP_REQUESTED'
  | 'WALLET_TOPUP_DECIDED'
  | 'DOCUMENT_REQUEST_FULFILLED'
  | 'REGISTRATION_RECEIVED'
  | 'REGISTRATION_DECLINED'
  | 'REGISTRATION_INFORMATION'
  | 'PASSWORD_CHANGED'
  | 'CANCELLATION_REQUESTED'
  | 'CANCELLATION_APPROVED'
  | 'CANCELLATION_REFUSED'
  | 'RECOVERY_REQUESTED'
  | 'REGISTRATION_FILES_RECEIVED'
  | 'ACCOUNT_READY';
export type PortalMail = {eventId: string; to: string; locale?: string; audience?: "staff" | "agency"} & (
  | {type: AccessKind | 'REGISTRATION_FOLLOWUP'; path: string; expiresAt: Date}
  | {type: UpdateKind | 'INTERNAL_TEST'; path?: never; expiresAt?: never}
);
export type MailResult = 'accepted' | 'disabled' | 'blocked' | 'invalid' | 'reservation_failed'
  | 'duplicate' | 'quota' | 'auth_failed' | 'expired' | 'rejected' | 'throttled' | 'unknown';
export declare function gmailReadiness(env?: Partial<NodeJS.ProcessEnv>): {ready: boolean; provider: string; missing: string[]};
export declare function sendGmail(pool: Pool, input: PortalMail): Promise<MailResult>;
export declare function internalSample(): {raw: string};
