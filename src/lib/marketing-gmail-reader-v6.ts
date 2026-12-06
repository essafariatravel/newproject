import { normalizedMarketingEmail, emailFingerprint } from "./marketing-preferences";

/** Gmail API transport, read-only. Tokens must be supplied by an approved runtime
 * credential provider, never placed in URLs, logs or the repository. This module
 * does NOT attest that an inbox scan covers every opt-out. */
type Json = Record<string, unknown>;
type AccessToken = () => Promise<string>;
const root = "https://gmail.googleapis.com/gmail/v1/users/me";
const expectedAccount = "info@essafariavoyages.com";
const object = (value: unknown): Json => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("GMAIL_INVALID_RESPONSE");
  return value as Json;
};
export class GmailSyncError extends Error {
  constructor(readonly code: string) { super(code); this.name = "GmailSyncError"; }
}
export function createMarketingGmailReader(accessToken: AccessToken, request: typeof fetch = fetch) {
  async function get(path: string, params: Record<string,string> = {}): Promise<Json> {
    const token = await accessToken();
    if (!token || /[\r\n]/.test(token)) throw new GmailSyncError("GMAIL_AUTH_REQUIRED");
    const url = new URL(root + path);
    for (const [key,value] of Object.entries(params)) url.searchParams.set(key,value);
    let response: Response;
    try {
      response = await request(url, { method: "GET", headers: { Authorization: "Bearer " + token, Accept: "application/json" },
        redirect: "error", cache: "no-store", signal: AbortSignal.timeout(15000) });
    } catch { throw new GmailSyncError("GMAIL_NETWORK"); }
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) throw new GmailSyncError("GMAIL_AUTH_REQUIRED");
      if (response.status === 404 && path === "/history") throw new GmailSyncError("GMAIL_HISTORY_GAP");
      if (response.status === 429 || response.status >= 500) throw new GmailSyncError("GMAIL_RETRYABLE");
      throw new GmailSyncError("GMAIL_HTTP_" + response.status);
    }
    try { return object(await response.json()); } catch { throw new GmailSyncError("GMAIL_INVALID_RESPONSE"); }
  }
  async function verifyIdentity() {
    const profile = await get("/profile");
    if (normalizedMarketingEmail(profile.emailAddress) !== expectedAccount) throw new GmailSyncError("GMAIL_WRONG_ACCOUNT");
    if (typeof profile.historyId !== "string" || !/^\d+$/.test(profile.historyId)) throw new GmailSyncError("GMAIL_INVALID_HISTORY_ID");
    return profile.historyId;
  }
  async function readHistory(startHistoryId: string) {
    if (!/^\d+$/.test(startHistoryId)) throw new GmailSyncError("GMAIL_INVALID_HISTORY_ID");
    await verifyIdentity();
    const pages: Json[] = [];
    const seen = new Set<string>();
    let cursor: string | undefined;
    for (let i=0;i<1000;i++) {
      const page = await get("/history",{startHistoryId,maxResults:"500",...(cursor?{pageToken:cursor}:{})});
      if (typeof page.historyId !== "string" || !/^\d+$/.test(page.historyId) || BigInt(page.historyId)<BigInt(startHistoryId) || (page.history!==undefined&&!Array.isArray(page.history))) throw new GmailSyncError("GMAIL_INVALID_RESPONSE");
      pages.push(page);
      if (page.nextPageToken===undefined) return {pages,historyId:page.historyId};
      if (typeof page.nextPageToken!=="string"||!page.nextPageToken.trim()||seen.has(page.nextPageToken)) throw new GmailSyncError("GMAIL_INVALID_CURSOR");
      cursor=page.nextPageToken;seen.add(cursor);
    }
    throw new GmailSyncError("GMAIL_PAGINATION_LIMIT");
  }
  async function readMessage(id:string) {
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id)) throw new GmailSyncError("GMAIL_INVALID_MESSAGE_ID");
    return get("/messages/"+encodeURIComponent(id),{format:"full"});
  }
  return {verifyIdentity,readHistory,readMessage};
}

/** RFC 3464 delivery-status fields only. Caller must first establish trusted
 * DSN provenance; ambiguous or temporary failures require separate review.
 * No body text or raw email is returned or persisted by this classifier. */
export function classifyDeliveryStatus(block: string): {kind:"hard_bounce";hash:string}|{kind:"review"} {
  const fields = new Map<string,string>();
  for (const line of block.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const match = /^([A-Za-z-]+):\s*(.*)$/.exec(line);
    if (!match?.[1] || match[2]===undefined) return {kind:"review"};
    const key=match[1].toLowerCase();
    if (fields.has(key)) return {kind:"review"};
    fields.set(key,match[2].trim());
  }
  const recipient = /^rfc822;\s*([^\s;]+)$/i.exec(fields.get("final-recipient")??"");
  const hash = recipient?.[1]?emailFingerprint(recipient[1]):null;
  // Only permanent bad-destination mailbox/domain codes; other 5.x failures
  // may be policy/content errors rather than an invalid address.
  if (hash&&fields.get("action")?.toLowerCase()==="failed"&&/^5\.1\.[01236]$/.test(fields.get("status")??"")) return {kind:"hard_bounce",hash};
  return {kind:"review"};
}
