import type { Pool } from 'pg';

export type AccessKind = 'ACTIVATION' | 'PASSWORD_RESET' | 'REGISTRATION_ACTIVATION';
export type Locale = 'fr' | 'ar' | 'en';
type At = { at: Date };
type Invitation = { name: string; agency: string; first?: string };
type Access = { path: string; expiresAt: Date };
type Case = { applicationId: string; reference: string; destination: string; visa: string };
type Receipt = Case & { formula?: string; travellers: number; group?:{position:number;total:number} } &
  ({ next: 'review' | 'processing'; requestId?:never } | { next: 'documents'; requestId:string });
type Amount = { reference: string; amount: string; currency: string };
type Refund = At & {amount:string;currency:string;ledgerReference:string};
type Requirement = { traveller: string; document: string };
type AgencyEvent =
  | {type:'REGISTRATION_RECEIVED';facts: At & Invitation & {reference:string; city?:string; phone?:string}}
  | ({type:'REGISTRATION_ACTIVATION'|'ACTIVATION';facts:Invitation} & Access)
  | ({type:'PASSWORD_RESET'; facts:Record<string,never>} & Access)
  | {type:'ACCOUNT_READY'; facts:At & {agency:string}}
  | {type:'PASSWORD_CHANGED'; facts:At}
  | {type:'APPLICATION_SUBMITTED'|'FIRST_SUBMISSION'; facts:At & Receipt}
  | {type:'MESSAGE_POSTED'; facts:At & Case & {count:number}}
  | {type:'APPLICATION_DECISION'; facts:At & Case & {outcome:'APPROVED'|'REJECTED'; traveller?:string}}
  | {type:'DOCUMENT_REQUESTED'; facts:Case & Requirement & {requestId:string;reason:string;expected:string;rules?:string}}
  | {type:'CANCELLATION_APPROVED'; facts:At & Case & {scope:string; refund?:Refund}}
  | {type:'CANCELLATION_REFUSED'; facts:At & Case & {reason:string;status:string}}
  | {type:'WALLET_TOPUP_DECIDED'; facts:At & Amount & {outcome:'CREDITED'|'REJECTED'; requested?:string; reason?:string}}
  | {type:'VISA_READY'; facts:At & Case & {traveller:string; group?:{ready:number;total:number}}}
  | {type:'MISSING_DOCUMENTS'; facts:Case & {requestId:string;items:Requirement[]}}
  | {type:'REFUND_CREDITED'; facts:Refund & {reference:string;destination:string}}
  | ({type:'ACTIVATION_REMINDER'; facts:Invitation & {renew?:false}} & Access)
  | {type:'ACTIVATION_REMINDER'; facts:Invitation & {renew:true}};
type StaffEvent = {type:'TOPUP_REQUESTED'; facts:At & Amount & {mode:string;agency:string;topupId:string}};
export type PortalMail = {eventId:string; to:string; locale?:string} & (
  | ({audience:'agency'} & AgencyEvent)
  | ({audience:'staff'} & StaffEvent)
  | {type:'INTERNAL_TEST'; audience?:never}
);
export type UpdateKind = Exclude<PortalMail['type'], AccessKind|'INTERNAL_TEST'>;
export type EventKind = UpdateKind|AccessKind;
export type MailResult = 'accepted' | 'disabled' | 'blocked' | 'invalid' | 'reservation_failed'
  | 'duplicate' | 'quota' | 'auth_failed' | 'expired' | 'rejected' | 'throttled' | 'unknown';
export type Claim = {
  lease: string;
  // Last server re-read immediately before crossing the submission boundary.
  confirm: () => Promise<PortalMail | null>;
};
export declare function gmailReadiness(env?: Partial<NodeJS.ProcessEnv>): {ready:boolean;provider:string;missing:string[]};
export declare function mailAllowed(kind:string,audience:string,env?:Partial<NodeJS.ProcessEnv>):boolean;
export declare function sendGmail(pool: Pool, input: PortalMail, claim?:Claim): Promise<MailResult>;
export declare function internalSample(): {raw:string};
