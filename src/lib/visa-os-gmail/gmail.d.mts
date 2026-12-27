import type { Pool } from 'pg';
export type AccessKind = 'ACTIVATION' | 'PASSWORD_RESET' | 'REGISTRATION_ACTIVATION';
export type UpdateKind = 'DOCUMENT_REQUESTED' | 'APPLICATION_DECISION';
export type PortalMail = {eventId: string; to: string; locale?: string} & (
  | {type: AccessKind; path: string; expiresAt: Date}
  | {type: UpdateKind | 'INTERNAL_TEST'; path?: never; expiresAt?: never}
);
export type MailResult = 'accepted' | 'disabled' | 'blocked' | 'invalid' | 'reservation_failed'
  | 'duplicate' | 'quota' | 'auth_failed' | 'expired' | 'rejected' | 'throttled' | 'unknown';
export declare function gmailReadiness(env?: Partial<NodeJS.ProcessEnv>): {ready: boolean; provider: string; missing: string[]};
export declare function sendGmail(pool: Pool, input: PortalMail): Promise<MailResult>;
export declare function internalSample(): {raw: string};
