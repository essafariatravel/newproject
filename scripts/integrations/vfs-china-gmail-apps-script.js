/**
 * ESSAFARIA VISA OS — owner-installed Apps Script for the Gmail alias.
 *
 * Replace the code in the already installed project. Keep its Advanced Drive
 * service (v3), Script Properties, existing scopes and single hourly trigger.
 * The owner must authorize the explicit openid scope. Vercel Trusted Sources
 * must accept the owner's script identity for Preview.
 * Preview remains unchanged without the private pilot properties. The restricted
 * pilot requires a separate HMAC key, authenticated readiness and a pinned PDF.
 * Keep one existing trigger. Never hard-code any credential in this file.
 *
 * The PDF is temporarily converted to a Google Doc and permanently deleted
 * after reading. Gmail messages are never moved, deleted or marked read.
 */
const VFS_CHINA_APPROVED_ORIGIN =
  "https://newproject-git-feature-vfs-c-72c740-essafaria-travel-s-projects.vercel.app";
const VFS_CHINA_MAIL_PATH = "/api/integrations/vfs-china/mail";
const VFS_CHINA_READY_PATH = VFS_CHINA_MAIL_PATH + "/ready";
const VFS_CHINA_IDENTITY_HEADER = "x-vercel-trusted-oidc-idp-token";
const VFS_CHINA_MAX_THREADS_PER_RUN = 25;
const VFS_CHINA_SCAN_PROPERTY = "VFS_CHINA_SCAN_POSITION";
const VFS_CHINA_LEGACY_STATE_EXPIRY = "VFS_CHINA_LEGACY_STATE_EXPIRY";
const VFS_CHINA_STATE_PREFIX = "vfs:";
const VFS_CHINA_MAX_AGE_MS = 30 * 24 * 3600000;
const VFS_CHINA_SCAN_BUDGET_MS = 45000;
const VFS_CHINA_RUN_BUDGET_MS = 60000;
const VFS_CHINA_MAX_PDF_BYTES = 2 * 1024 * 1024;
const VFS_CHINA_COOLDOWNS = {
  offline: 6 * 3600000,
  review: 30 * 60000,
  matchedDryRun: 24 * 3600000,
  error: 30 * 60000,
};

const VFS_CHINA_QUERY =
  'to:visa@essafariavoyages.com from:service@visaforchina.org ' +
  'subject:"Online review completed" has:attachment';
const VFS_CHINA_RECENT_QUERY = VFS_CHINA_QUERY + " newer_than:30d";

const VFS_PILOT_ORIGIN = "https://visa.essafariavoyages.com";
const VFS_PILOT_RECEIPT = "VFS_CHINA_PILOT_RECEIPT";
const VFS_PILOT_TEMP = "VFS_CHINA_PILOT_PENDING_CLEANUP";

function vfsPilotSettings_(settings) {
  const origin = configuredVfsOrigin_(settings);
  const get = key => String(settings.getProperty("VFS_CHINA_PILOT_" + key) || "");
  const mode = get("MODE"), digest = get("APPROVED_SHA256"), id = get("MESSAGE_ID");
  const pdf = get("CERTIFICATE_SHA256"), secret = get("MAIL_HMAC_SECRET");
  if (settings.getProperty(VFS_PILOT_TEMP)) throw new VfsTransportError("CLEANUP_REQUIRED");
  if (origin === VFS_CHINA_APPROVED_ORIGIN && !mode && !digest && !id && !pdf && !secret) return null;
  if (origin !== VFS_PILOT_ORIGIN || !["dry-run", "one-certificate"].includes(mode) ||
      !/^[0-9a-f]{64}$/.test(digest) || !/^[0-9a-f]{64}$/.test(pdf) || !/^[0-9a-f]{12,32}$/.test(id) ||
      !/^[!-~]{40,256}$/.test(secret) || secret === configuredVfsSecret_(settings)) {
    throw new VfsTransportError("UNAPPROVED_ORIGIN");
  }
  return { mode, digest, id, pdf, secret, settings };
}

function requirePreviewDiagnostic_() {
  const settings = PropertiesService.getScriptProperties();
  if (vfsPilotSettings_(settings)) throw new VfsTransportError("PREVIEW_ONLY");
}

function vfsHex_(values) {
  return values.map(b => ("0" + ((b + 256) % 256).toString(16)).slice(-2)).join("");
}

function vfsPilotHash_(input) {
  const bytes = typeof input === "string" ? Utilities.newBlob(input).getBytes() : input;
  return vfsHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes));
}

function vfsPilotHeaders_(pilot, token, method, path, body) {
  const timestamp = String(Date.now());
  const canonical = ["vfs-pilot-v1", pilot.digest, timestamp, method, path,
    body ? Utilities.base64Encode(Utilities.newBlob(body).getBytes()) : ""].join("\n");
  return {
    Authorization: "Bearer " + requireVfsIdentityToken_(token),
    "x-vfs-pilot": pilot.digest, "x-vfs-timestamp": timestamp,
    "x-vfs-signature": vfsHex_(Utilities.computeHmacSha256Signature(canonical, pilot.secret)),
  };
}

// Never search the mailbox in pilot mode. The server confirms the digest of
// the selected ID and PDF before any message, attachment or Drive access.
function vfsSingleMessage_(pilot, counters, deadline) {
  const settings = pilot.settings;
  if (settings.getProperty(VFS_PILOT_RECEIPT) === pilot.digest) {
    counters.transport = "SCOPE_COMPLETE";
    return;
  }
  const token = vfsCheckTransport_(VFS_PILOT_ORIGIN, deadline, pilot);
  counters.transport = "READY";
  counters.transportHttpStatus = 200;
  if (pilot.mailState === "WAITING_FOR_MRZ") {
    counters.transport = "WAITING_FOR_MRZ";
    return;
  }
  if (pilot.mailState === "COMPLETED") {
    settings.setProperty(VFS_PILOT_RECEIPT, pilot.digest);
    counters.transport = "SCOPE_COMPLETE";
    return;
  }
  const message = GmailApp.getMessageById(pilot.id);
  if (!message || message.getId() !== pilot.id) throw new VfsTransportError("MESSAGE_UNAVAILABLE");
  const metadata = vfsMessageMetadata_(message);
  const receivedAt = message.getDate().getTime();
  counters.processed++;
  let state = "review";
  if (metadata && receivedAt <= Date.now() && receivedAt >= Date.now() - VFS_CHINA_MAX_AGE_MS) {
    state = vfsProcessCandidate_({ message, id: pilot.id, metadata }, VFS_PILOT_ORIGIN,
      pilot.secret, token, Math.min(deadline, pilot.until), pilot);
  }
  if (state === "error") throw new VfsTransportError("PILOT_INCOMPLETE");
  counters[state === "done" ? "completed" : state]++;
  if (state === "done" || state === "matchedDryRun" || state === "offline" || state === "review")
    settings.setProperty(VFS_PILOT_RECEIPT, pilot.digest);
}

function vfsMailboxes_(input) {
  const value = String(input || "");
  const parts = value.match(/(?:[^,;"\\\r\n]|"(?:[^"\\\r\n]|\\.)*")+|[,;]/g) || [];
  if (parts.join("") !== value) return [];
  const mailboxes = [];
  for (const part of parts) {
    if (part === "," || part === ";") continue;
    const nameAndAddress = part.trim();
    const address = (nameAndAddress.match(/^[^<>]*<([^<>]+)>$/)?.[1] ?? nameAndAddress).trim();
    if (!/^[^\s<>"@,;]+@[a-z0-9.-]+$/i.test(address)) return [];
    mailboxes.push(address.toLowerCase());
  }
  return mailboxes;
}

function vfsMessageMetadata_(message) {
  const from = vfsMailboxes_(message.getFrom());
  const recipients = vfsMailboxes_(message.getTo());
  const subject = String(message.getSubject() || "").trim();
  if (from.length !== 1 || from[0] !== "service@visaforchina.org" ||
      !recipients.includes("visa@essafariavoyages.com") || recipients.length > 12 ||
      !/^online review completed(?:\s*\/\s*线上审核完成)?$/i.test(subject)) return null;
  return { from: from[0], recipients, subject };
}

function strictVfsHeaders_(message) {
  const raw = String(message.getRawContent() || "").slice(0, 24000);
  const separator = raw.search(/\r?\n\r?\n/);
  if (separator < 0) return false;
  const headers = raw.slice(0, separator).replace(/\r?\n[ \t]+/g, " ").split(/\r?\n/);
  const ingress = headers.findIndex(line =>
    /^Received:\s*from\s.+\sby\s+mx\.google\.com(?=\s|;|$)/i.test(line));
  if (ingress < 0) return false;
  const nextHop = headers.findIndex((line, index) => index > ingress && /^Received:/i.test(line));
  const isGoogleResult = line => /^Authentication-Results:\s*mx\.google\.com\s*;/i.test(line);
  const results = headers.filter(isGoogleResult);
  const index = headers.findIndex(isGoogleResult);
  // Trust only Gmail's receiving-hop result. Reject duplicate claims rather
  // than picking a passing value from an earlier relay or the message body.
  if (results.length !== 1 || index <= ingress || (nextHop >= 0 && index >= nextHop)) return false;

  const cleaned = results[0].replace(/"(?:[^"\\]|\\.)*"|\([^()]*\)/g, " ");
  if (/[()"]/.test(cleaned)) return false;
  const methods = cleaned.split(";").slice(1).map(part => part.trim());
  const dmarc = methods.filter(part => /^dmarc\s*=/i.test(part));
  if (dmarc.length !== 1 || !/^dmarc\s*=\s*pass(?:\s|$)/i.test(dmarc[0])) return false;
  const from = [...dmarc[0].matchAll(/(?:^|\s)header\.from\s*=\s*(\S+)/gi)];
  if (from.length !== 1 || from[0][1].toLowerCase() !== "visaforchina.org") return false;

  // Require explicit aligned transport evidence at the receiving hop.
  // DMARC requires at least one aligned method. Conflicting results go to Staff.
  const transport = methods.filter(part => /^(?:dkim|spf)\s*=/i.test(part));
  if (!transport.length || transport.some(part => !/^(?:dkim|spf)\s*=\s*pass(?:\s|$)/i.test(part))) return false;
  return transport.some(part => {
    if (/^spf\s*=/i.test(part)) {
      const senders = [...part.matchAll(/(?:^|\s)smtp\.mailfrom\s*=\s*(\S+)/gi)];
      return senders.length === 1 && /^[^@\s]+@visaforchina\.org$/i.test(senders[0][1]);
    }
    const signers = [...part.matchAll(/(?:^|\s)header\.(d|i)\s*=\s*(\S+)/gi)];
    return signers.length > 0 && signers.every(([, key, value]) =>
      key.toLowerCase() === "d" ? /^visaforchina\.org$/i.test(value) : /^[^@\s]*@visaforchina\.org$/i.test(value));
  });
}

/** Metadata only. No raw message, attachment, Drive or HTTP access. */
function runVfsChinaPreflight() {
  const startedAt = Date.now();
  const settings = PropertiesService.getScriptProperties();
  const counts = {
    threads: 0, messagesScanned: 0, metadataMatches: 0,
    previewOriginApproved: configuredVfsOrigin_(settings) === VFS_CHINA_APPROVED_ORIGIN,
    mailHmacConfigured: configuredVfsSecret_(settings).length >= 40,
  };
  if (!counts.previewOriginApproved && configuredVfsOrigin_(settings) !== VFS_PILOT_ORIGIN) {
    console.log("VFS China preflight summary " + JSON.stringify(counts));
    return;
  }
  requirePreviewDiagnostic_();
  const threads = GmailApp.search(VFS_CHINA_RECENT_QUERY, 0, 10);
  counts.threads = threads.length;
  for (const thread of threads) {
    if (Date.now() - startedAt >= VFS_CHINA_SCAN_BUDGET_MS) break;
    for (const message of thread.getMessages()) {
      if (Date.now() - startedAt >= VFS_CHINA_SCAN_BUDGET_MS) break;
      counts.messagesScanned++;
      if (vfsMessageMetadata_(message)) counts.metadataMatches++;
    }
  }
  console.log("VFS China preflight summary " + JSON.stringify(counts));
}

class VfsDriveCleanupError extends Error {}

function extractCertificateText_(pdfBlob, deadline = Date.now() + VFS_CHINA_RUN_BUDGET_MS, pilot = null) {
  let tempId = null;
  try {
    if (pilot) pilot.settings.setProperty(VFS_PILOT_TEMP, "CREATING");
    const doc = Drive.Files.create({
      name: "VISA_OS_VFS_TEMP_" + Date.now(),
      mimeType: "application/vnd.google-apps.document",
    }, pdfBlob, { fields: "id" });
    if (!doc?.id) throw new Error("Temporary Google document ID unavailable");
    tempId = String(doc.id);
    if (pilot) pilot.settings.setProperty(VFS_PILOT_TEMP, tempId);
    for (let attempt = 0; attempt < 3 && Date.now() < deadline; attempt++) {
      try {
        const extracted = DocumentApp.openById(tempId).getBody().getText();
        return extracted.length <= 80000 ? extracted : "";
      } catch (_) {
        if (attempt < 2 && Date.now() + 700 < deadline) Utilities.sleep(700);
        else break;
      }
    }
    throw new Error("Temporary certificate text could not be read");
  } finally {
    if (tempId) {
      try {
        Drive.Files.remove(tempId);
        if (pilot) pilot.settings.deleteProperty(VFS_PILOT_TEMP);
      }
      catch (_) { throw new VfsDriveCleanupError("Temporary Google document deletion failed"); }
    }
  }
}

function configuredVfsOrigin_(settings) {
  return String(settings.getProperty("VISA_OS_URL") || "").replace(/\/+$/, "");
}

function configuredVfsSecret_(settings) {
  return String(settings.getProperty("VFS_CHINA_MAIL_HMAC_SECRET") || "");
}

class VfsTransportError extends Error {
  constructor(code, httpStatus = null) {
    super(code === "UNAPPROVED_ORIGIN"
      ? "Preview-only policy: destination is not the approved Preview"
      : "VFS China transport: " + code);
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

function requireVfsPreviewOrigin_(origin) {
  if (origin !== VFS_CHINA_APPROVED_ORIGIN) throw new VfsTransportError("UNAPPROVED_ORIGIN");
}

function requireVfsIdentityToken_(token) {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) {
    throw new VfsTransportError("IDENTITY_UNAVAILABLE");
  }
  return token;
}

function vfsTransportSummary_(error) {
  if (error instanceof VfsTransportError) {
    return { transport: error.code, transportHttpStatus: error.httpStatus };
  }
  return { transport: "REQUEST_FAILED", transportHttpStatus: null };
}

function vfsResponseStatus_(response) {
  const status = response.getResponseCode();
  if (status >= 300 && status < 400) throw new VfsTransportError("REDIRECT", status);
  if (status === 401 || status === 403) throw new VfsTransportError("ACCESS_DENIED", status);
  return status;
}

function vfsReadJson_(response, status) {
  try {
    const result = JSON.parse(response.getContentText());
    if (result && typeof result === "object" && !Array.isArray(result)) return result;
  } catch (_) { /* Ignore provider text and decoder messages. */ }
  throw new VfsTransportError("INVALID_RESPONSE", status);
}

function isVfsApplicationValidationFailure_(response) {
  try {
    const contentType = Object.entries(response.getHeaders())
      .find(([name]) => name.toLowerCase() === "content-type")?.[1];
    if (typeof contentType !== "string" || !/^application\/json(?:\s*;|$)/i.test(contentType.trim())) {
      return false;
    }
    const body = response.getContentText();
    if (body.length > 128) return false;
    const error = JSON.parse(body);
    return error?.code === "VALIDATION" && Object.keys(error).length === 1;
  } catch (_) {
    return false;
  }
}

function vfsCheckTransport_(origin, deadline, pilot = null) {
  if (!pilot) requireVfsPreviewOrigin_(origin);
  else if (origin !== VFS_PILOT_ORIGIN) throw new VfsTransportError("UNAPPROVED_ORIGIN");
  let identityToken;
  try { identityToken = requireVfsIdentityToken_(ScriptApp.getIdentityToken()); }
  catch (_) { throw new VfsTransportError("IDENTITY_UNAVAILABLE"); }
  if (Date.now() >= deadline) throw new VfsTransportError("DEADLINE_EXCEEDED");

  let response;
  let status;
  try {
    response = UrlFetchApp.fetch(origin + VFS_CHINA_READY_PATH, {
      method: "get",
      headers: pilot ? vfsPilotHeaders_(pilot, identityToken, "GET", VFS_CHINA_READY_PATH, "")
        : { [VFS_CHINA_IDENTITY_HEADER]: identityToken },
      muteHttpExceptions: true,
      followRedirects: false,
    });
    status = vfsResponseStatus_(response);
  } catch (error) {
    if (error instanceof VfsTransportError) throw error;
    throw new VfsTransportError("REQUEST_FAILED");
  }
  if (status !== 200) throw new VfsTransportError("HTTP_ERROR", status);

  const ready = vfsReadJson_(response, status);
  if (pilot) {
    if (ready.status !== "healthy" || ready.environment !== "production" || ready.mode !== pilot.mode ||
        ready.automaticDecision !== (pilot.mode === "one-certificate") || ready.pilotDigest !== pilot.digest ||
        !["READY", "WAITING_FOR_MRZ", "COMPLETED"].includes(ready.mailState) ||
        (ready.mailState === "COMPLETED" && pilot.mode !== "one-certificate") ||
        ready.mailPin !== vfsPilotHash_(vfsPilotHash_(pilot.id) + ":" + pilot.pdf) ||
        !Number.isSafeInteger(ready.expiresAt) || ready.expiresAt * 1000 <= Date.now() ||
        ready.expiresAt * 1000 > Date.now() + 86400000 || Date.now() >= deadline)
      throw new VfsTransportError("PILOT_NOT_READY", status);
    pilot.mailState = ready.mailState;
    pilot.until = ready.expiresAt * 1000;
    return identityToken;
  }
  if (ready.environment !== "preview") throw new VfsTransportError("WRONG_ENVIRONMENT", status);
  if (ready.status !== "healthy" || ready.automaticDecision !== false) {
    throw new VfsTransportError("NOT_READY", status);
  }
  if (Date.now() >= deadline) throw new VfsTransportError("DEADLINE_EXCEEDED", status);
  return identityToken;
}

/** Authenticated readiness only. No Gmail, Drive, certificate or state writes. */
function runVfsChinaTransportCheck() {
  let report;
  try {
    const settings = PropertiesService.getScriptProperties();
    const origin = configuredVfsOrigin_(settings);
    vfsCheckTransport_(origin, Date.now() + VFS_CHINA_RUN_BUDGET_MS, vfsPilotSettings_(settings));
    report = { transport: "READY", transportHttpStatus: 200 };
  } catch (error) {
    report = vfsTransportSummary_(error);
  }
  console.log("VFS China transport check " + JSON.stringify(report));
}

function hmacPost_(path, input, origin, secret, identityToken, deadline = Infinity, pilot = null) {
  if (!pilot) requireVfsPreviewOrigin_(origin);
  else if (origin !== VFS_PILOT_ORIGIN || !pilot.until || Date.now() >= pilot.until ||
           vfsPilotSettings_(pilot.settings)?.digest !== pilot.digest)
    throw new VfsTransportError("PILOT_NOT_READY");
  if (path !== VFS_CHINA_MAIL_PATH) throw new VfsTransportError("UNAPPROVED_PATH");
  requireVfsIdentityToken_(identityToken);

  const body = JSON.stringify(pilot ? { ...input, pilotMode: pilot.mode } : { ...input, previewDryRun: true });
  let headers;
  if (pilot) headers = vfsPilotHeaders_(pilot, identityToken, "POST", path, body);
  else {
    const timestamp = String(Date.now());
    const canonical = timestamp + "\nPOST\n" + path + "\n" + Utilities.base64Encode(Utilities.newBlob(body).getBytes());
    headers = { [VFS_CHINA_IDENTITY_HEADER]: identityToken, "x-vfs-timestamp": timestamp,
      "x-vfs-signature": vfsHex_(Utilities.computeHmacSha256Signature(canonical, secret)) };
  }
  if (Date.now() >= deadline) throw new Error("VFS request budget elapsed");
  let response;
  try {
    response = UrlFetchApp.fetch(origin + path, {
      method: "post",
      contentType: "application/json",
      payload: body,
      headers,
      muteHttpExceptions: true,
      followRedirects: false,
    });
  } catch (_) {
    throw new Error("VFS mail request failed");
  }
  const status = vfsResponseStatus_(response);
  if (status === 400 && isVfsApplicationValidationFailure_(response)) {
    throw new VfsTransportError("APPLICATION_VALIDATION", status);
  }
  if (status !== 200) throw new VfsTransportError("HTTP_ERROR", status);
  return vfsReadJson_(response, status);
}

function vfsScanPosition_(value, now) {
  try {
    const saved = JSON.parse(value || "null");
    if (saved && Number.isSafeInteger(saved.snapshotAt) &&
        now - VFS_CHINA_MAX_AGE_MS < saved.snapshotAt && saved.snapshotAt <= now &&
        Number.isSafeInteger(saved.threadOffset) && saved.threadOffset >= 0 &&
        Number.isSafeInteger(saved.messageOffset) && saved.messageOffset >= 0) return saved;
  } catch (_) { /* Restart from the start of a fresh search window. */ }
  return { snapshotAt: now, threadOffset: 0, messageOffset: 0 };
}

function vfsLoadMessageStates_(settings, properties, now) {
  const states = new Map();
  const legacyExpiry = Number(properties[VFS_CHINA_LEGACY_STATE_EXPIRY]) || now + VFS_CHINA_MAX_AGE_MS;
  let legacyDoneFound = false;
  for (const [key, value] of Object.entries(properties)) {
    if (!key.startsWith(VFS_CHINA_STATE_PREFIX)) continue;
    const cached = value.match(/^(done|offline|review|matchedDryRun|error):(\d+)(?::(\d+))?$/);
    if (value === "done") legacyDoneFound = true;
    const state = value === "done" ? { kind: "done", at: 0, expiresAt: legacyExpiry } : cached && {
      kind: cached[1], at: Number(cached[2]),
      expiresAt: cached[3] ? Number(cached[3]) : Number(cached[2]) + VFS_CHINA_MAX_AGE_MS,
    };
    if (state && Number.isSafeInteger(state.expiresAt) && state.expiresAt > now) {
      states.set(key.slice(VFS_CHINA_STATE_PREFIX.length), state);
    } else {
      settings.deleteProperty(key);
    }
  }
  if (legacyDoneFound && !properties[VFS_CHINA_LEGACY_STATE_EXPIRY]) {
    settings.setProperty(VFS_CHINA_LEGACY_STATE_EXPIRY, String(legacyExpiry));
  } else if (!legacyDoneFound && properties[VFS_CHINA_LEGACY_STATE_EXPIRY]) {
    settings.deleteProperty(VFS_CHINA_LEGACY_STATE_EXPIRY);
  }
  return states;
}

function vfsComesFirst_(candidate, other) {
  if (!other) return true;
  if (Boolean(candidate.state) !== Boolean(other.state)) return !candidate.state;
  const candidateAttempt = candidate.state?.at ?? candidate.threadLastAttempt;
  const otherAttempt = other.state?.at ?? other.threadLastAttempt;
  if (candidateAttempt !== otherAttempt) return candidateAttempt < otherAttempt;
  if (candidate.receivedAt !== other.receivedAt) return candidate.receivedAt < other.receivedAt;
  return candidate.id < other.id;
}

function vfsScanCandidates_(position, states, now) {
  // Freeze the upper and lower query bounds across pages. New arrivals will be
  // visible on the next traversal instead of shifting older pages indefinitely.
  const lower = Math.floor((position.snapshotAt - VFS_CHINA_MAX_AGE_MS) / 1000) - 1;
  const upper = Math.floor(position.snapshotAt / 1000) + 1;
  const threads = GmailApp.search(VFS_CHINA_QUERY + " after:" + lower + " before:" + upper,
    position.threadOffset, VFS_CHINA_MAX_THREADS_PER_RUN);
  const scanDeadline = now + VFS_CHINA_SCAN_BUDGET_MS;
  let candidate = null;
  let threadOffset = 0;
  let messageOffset = position.messageOffset;
  let nextMessageId = position.nextMessageId;
  for (; threadOffset < threads.length && Date.now() < scanDeadline; threadOffset++, messageOffset = 0) {
    const messages = threads[threadOffset].getMessages();
    // The page or conversation may have changed since the previous run.
    if (messageOffset && messages[messageOffset]?.getId() !== nextMessageId) messageOffset = 0;
    let threadCandidate = null;
    let threadLastAttempt = 0;
    for (; messageOffset < messages.length && Date.now() < scanDeadline; messageOffset++) {
      const message = messages[messageOffset];
      const receivedAt = message.getDate().getTime();
      if (!Number.isFinite(receivedAt) || receivedAt <= now - VFS_CHINA_MAX_AGE_MS ||
          receivedAt > position.snapshotAt) continue;
      const id = message.getId();
      const state = states.get(id);
      if (state) {
        threadLastAttempt = Math.max(threadLastAttempt, state.at);
        if (state.kind === "done" || now - state.at < VFS_CHINA_COOLDOWNS[state.kind]) continue;
      }
      const metadata = vfsMessageMetadata_(message);
      if (!metadata) continue;
      const item = { message, receivedAt, id, state, metadata, threadLastAttempt: 0 };
      if (vfsComesFirst_(item, threadCandidate)) threadCandidate = item;
    }
    if (threadCandidate) {
      threadCandidate.threadLastAttempt = threadLastAttempt;
      if (vfsComesFirst_(threadCandidate, candidate)) candidate = threadCandidate;
    }
    if (messageOffset < messages.length) {
      nextMessageId = messages[messageOffset].getId();
      break;
    }
    nextMessageId = undefined;
  }
  const hasMore = threadOffset < threads.length || threads.length === VFS_CHINA_MAX_THREADS_PER_RUN;
  return { candidate, next: hasMore ? {
    snapshotAt: position.snapshotAt, threadOffset: position.threadOffset + threadOffset, messageOffset, nextMessageId,
  } : null };
}

function vfsFindPdf_(message) {
  const pdfs = message.getAttachments({ includeInlineImages: false })
    .filter(file => /^application\/pdf$/i.test(file.getContentType()));
  if (pdfs.length !== 1) return null;
  const blob = pdfs[0];
  const filename = blob.getName().trim();
  const reference = filename.toUpperCase().match(/^(ALG[A-Z0-9]{10,26})(?:\s*\(\d+\))?\.PDF$/)?.[1];
  const size = blob.getSize();
  if (!reference || size < 100 || size > VFS_CHINA_MAX_PDF_BYTES) return null;
  const bytes = blob.getBytes();
  if (bytes.length < 100 || bytes.length > VFS_CHINA_MAX_PDF_BYTES ||
      String.fromCharCode(...bytes.slice(0, 5)) !== "%PDF-") return null;
  return { blob, bytes, filename, reference };
}

function vfsProcessCandidate_(candidate, origin, secret, identityToken, deadline, pilot = null) {
  const { message, id, metadata } = candidate;
  if (!strictVfsHeaders_(message)) return "review";
  const body = String(message.getPlainBody() || "");
  if (body.length > 20000) return "review";
  if (!/completed the online review/i.test(body)) return "review";
  const references = new Set((body.toUpperCase().match(/\bALG[A-Z0-9]{10,}\b/g) || []));
  if (references.size !== 1) return "review";

  const pdf = vfsFindPdf_(message);
  if (!pdf || !references.has(pdf.reference) || (pilot && vfsPilotHash_(pdf.bytes) !== pilot.pdf)) return "review";
  if (Date.now() >= deadline) return "error";

  const text = extractCertificateText_(pdf.blob, deadline, pilot);
  if (Date.now() >= deadline) return "error";
  if (!text || text.length < 35) return "review";
  const result = hmacPost_(VFS_CHINA_MAIL_PATH, {
    gmailMessageId: id,
    ...metadata,
    body,
    pdfFilename: pdf.filename,
    pdfBase64: Utilities.base64Encode(pdf.bytes),
    certificateText: text,
    gmailDmarcVerified: true,
  }, origin, secret, identityToken, deadline, pilot);

  switch (result.outcome) {
    case "APPROVED":
      if (pilot?.mode === "one-certificate") return "done";
      throw new VfsTransportError("UNEXPECTED_DECISION", 200);
    case "ALREADY_PROCESSED":
      return "done";
    case "MATCHED_DRY_RUN":
      if (pilot && pilot.mode !== "dry-run") throw new VfsTransportError("UNEXPECTED_OUTCOME", 200);
      return "matchedDryRun";
    case "IGNORED_OFFLINE":
      return "offline";
    case "REVIEW_REQUIRED":
      return "review";
    default:
      return "error";
  }
}

/** Same hourly trigger for either environment. Never run both. */
function runVfsChinaSweep() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return;
  const counters = {
    processed: 0, completed: 0, offline: 0, review: 0, matchedDryRun: 0, error: 0, cleanupError: 0,
    transport: "NOT_CHECKED", transportHttpStatus: null,
  };
  const startedAt = Date.now();

  try {
    const settings = PropertiesService.getScriptProperties();
    const origin = configuredVfsOrigin_(settings);
    const pilot = vfsPilotSettings_(settings);
    if (pilot) return vfsSingleMessage_(pilot, counters, startedAt + VFS_CHINA_RUN_BUDGET_MS);
    requireVfsPreviewOrigin_(origin);
    const secret = configuredVfsSecret_(settings);
    if (secret.length < 40) {
      throw new VfsTransportError("HMAC_UNCONFIGURED");
    }
    const deadline = startedAt + VFS_CHINA_RUN_BUDGET_MS;
    const identityToken = vfsCheckTransport_(origin, startedAt + VFS_CHINA_SCAN_BUDGET_MS);
    counters.transport = "READY";
    counters.transportHttpStatus = 200;

    const properties = settings.getProperties();
    const states = vfsLoadMessageStates_(settings, properties, startedAt);
    const position = vfsScanPosition_(properties[VFS_CHINA_SCAN_PROPERTY], startedAt);
    const { candidate, next } = vfsScanCandidates_(position, states, startedAt);
    if (candidate && Date.now() < deadline) {
      counters.processed++;
      let state;
      try {
        state = vfsProcessCandidate_(candidate, origin, secret, identityToken, deadline);
      } catch (error) {
        if (error instanceof VfsTransportError) {
          if (error.code !== "APPLICATION_VALIDATION") throw error;
          state = "review";
        } else {
          if (error instanceof VfsDriveCleanupError) counters.cleanupError++;
          state = "error";
        }
      }
      settings.setProperty(VFS_CHINA_STATE_PREFIX + candidate.id,
        state + ":" + Date.now() + ":" + (candidate.receivedAt + VFS_CHINA_MAX_AGE_MS));
      counters[state === "done" ? "completed" : state]++;
    }
    // Commit the scan position only after recording the candidate outcome.
    // Interrupted attempts can be revisited on the same window, or on wrap.
    if (next) settings.setProperty(VFS_CHINA_SCAN_PROPERTY, JSON.stringify(next));
    else settings.deleteProperty(VFS_CHINA_SCAN_PROPERTY);
  } catch (error) {
    counters.error++;
    if (error instanceof VfsDriveCleanupError) counters.cleanupError++;
    if (error instanceof VfsTransportError) {
      Object.assign(counters, vfsTransportSummary_(error));
      throw error;
    }
    throw new Error("VFS China sweep could not complete");
  } finally {
    lock.releaseLock();
    console.log("VFS China sweep summary " + JSON.stringify(counters));
  }
}

/** Verify the receiving header and log aggregate counts without opening PDFs. */
function runVfsChinaAuthCheck() {
  requirePreviewDiagnostic_();
  const threads = GmailApp.search(VFS_CHINA_RECENT_QUERY, 0, 2);
  const result = { candidates: 0, verified: 0, review: 0, errors: 0 };
  for (const thread of threads) {
    for (const message of thread.getMessages()) {
      if (!vfsMessageMetadata_(message)) continue;
      result.candidates++;
      try {
        if (strictVfsHeaders_(message)) result.verified++;
        else result.review++;
      } catch (_) { result.errors++; }
    }
  }
  console.log("VFS China auth check " + JSON.stringify(result));
}

/** One real email's PDF text extraction; does not transmit any data. */
function runVfsChinaPdfPreflight() {
  requirePreviewDiagnostic_();
  const threads = GmailApp.search(VFS_CHINA_RECENT_QUERY, 0, 2);
  for (const thread of threads) {
    for (const message of thread.getMessages()) {
      if (!vfsMessageMetadata_(message) || !strictVfsHeaders_(message)) continue;
      const pdf = vfsFindPdf_(message);
      if (!pdf) continue;
      try {
        const text = extractCertificateText_(pdf.blob);
        console.log("VFS PDF TEST : " + JSON.stringify({
          conversion: "OK", textDetected: text.length >= 35,
          characters: text.length,
        }));
      } catch (_error) {
        console.log("VFS PDF TEST : ERROR");
      }
      return;
    }
  }
  console.log("VFS PDF TEST : NO_ELIGIBLE_PDF");
}

/** Checks the presence of certificate/form/passport fields; logs booleans only. */
function runVfsChinaFieldsCheck() {
  requirePreviewDiagnostic_();
  const threads = GmailApp.search(VFS_CHINA_RECENT_QUERY, 0, 2);
  function uniqueField(text, labelAndValue, format) {
    const values = new Set(Array.from(text.matchAll(labelAndValue), match => match[1].toUpperCase()));
    const [value] = values;
    return values.size === 1 && format.test(value);
  }
  for (const thread of threads) {
    for (const message of thread.getMessages()) {
      if (!vfsMessageMetadata_(message) || !strictVfsHeaders_(message)) continue;
      const pdf = vfsFindPdf_(message);
      if (!pdf) continue;

      let text;
      try { text = extractCertificateText_(pdf.blob); }
      catch (_) {
        console.log("VFS FIELDS CHECK : ERROR");
        return;
      }
      const result = {
        certificateNo: uniqueField(text,
          /(?:凭证号码(?:\s*Certificate\s*No\.)?|Certificate\s*No\.(?:\s*凭证号码)?)\s*[:：]?\s*(\S*)/gi,
          /^ALG[A-Z0-9]{10,26}$/),
        applicationFormNo: uniqueField(text,
          /(?:申请表编号(?:\s*Application\s*Form\s*No\.)?|Application\s*Form\s*No\.(?:\s*申请表编号)?)\s*[:：]?\s*(\S*)/gi,
          /^[0-9]{12,24}$/),
        passportNo: uniqueField(text,
          /(?:护照号码(?:\s*Passport\s*No\.)?|Passport\s*No\.(?:\s*护照号码)?)\s*[:：]?\s*(\S*)/gi,
          /^[A-Z0-9]{5,16}$/),
      };
      console.log("VFS FIELDS CHECK : " + JSON.stringify(result));
      return;
    }
  }
  console.log("VFS FIELDS CHECK : NO_ELIGIBLE_PDF");
}

/** Synthetic HMAC test. Never sends a real email or a real PDF. */
function runVfsChinaMailHmacProbe() {
  requirePreviewDiagnostic_();
  const settings = PropertiesService.getScriptProperties();
  const origin = configuredVfsOrigin_(settings);
  const secret = configuredVfsSecret_(settings);
  if (origin !== VFS_CHINA_APPROVED_ORIGIN || secret.length < 40) {
    throw new Error("Preview URL or Gmail HMAC secret not configured");
  }
  const deadline = Date.now() + VFS_CHINA_RUN_BUDGET_MS;
  const identityToken = vfsCheckTransport_(origin, deadline);
  const fakePdf = "NOT_A_REAL_PDF_TEST_ONLY_" + "X".repeat(180);
  const result = hmacPost_(VFS_CHINA_MAIL_PATH, {
    gmailMessageId: "VFS_TEST_ONLY_20261122_01",
    from: "service@visaforchina.org",
    recipients: ["visa@essafariavoyages.com"],
    subject: "Online review completed",
    body: "TEST ONLY - no personal data",
    pdfFilename: "ALGTEST1234567890.pdf",
    pdfBase64: Utilities.base64Encode(Utilities.newBlob(fakePdf).getBytes()),
    certificateText: "TEST ONLY - NO REAL VFS CERTIFICATE OR PASSPORT DATA",
    gmailDmarcVerified: true,
  }, origin, secret, identityToken, deadline);
  if (result.outcome !== "REVIEW_REQUIRED") {
    throw new Error("Unexpected HMAC test outcome");
  }
  console.log('VFS HMAC PROBE: {"outcome":"REVIEW_REQUIRED"}');
}

function vfsSyntheticPdfBytes_(fields) {
  // The fixed synthetic text is ASCII, so string offsets are byte offsets.
  const lines = ["SYNTHETIC TEST ONLY - NOT AN OFFICIAL VFS CERTIFICATE", ...fields];
  const escapedLines = lines.map(line => "(" + line.replace(/[\\()]/g, "\\$&") + ") Tj");
  const stream = "BT\n/F1 11 Tf\n55 740 Td\n" + escapedLines.join("\n0 -24 Td\n") + "\nET\n";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " + stream.length + " >>\nstream\n" + stream + "endstream",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [];
  for (const [index, object] of objects.entries()) {
    offsets.push(pdf.length);
    pdf += (index + 1) + " 0 obj\n" + object + "\nendobj\n";
  }
  const xrefStart = pdf.length;
  const size = objects.length + 1;
  pdf += "xref\n0 " + size + "\n0000000000 65535 f \n";
  for (const offset of offsets) pdf += String(offset).padStart(10, "0") + " 00000 n \n";
  pdf += "trailer\n<< /Size " + size + " /Root 1 0 R >>\nstartxref\n" + xrefStart + "\n%%EOF\n";
  return Utilities.newBlob(pdf).getBytes();
}

function vfsSyntheticAcceptanceFixture_(certificate, form) {
  const fields = [
    "Certificate No. " + certificate,
    "Application Form No. " + form,
    "Passport No. L898902C3", // Fictional ICAO specimen, shared with the repository probe.
  ];
  return {
    gmailMessageId: "PREVIEWDRYRUN_" + Utilities.getUuid(),
    from: "service@visaforchina.org",
    recipients: ["visa@essafariavoyages.com"],
    subject: "Online review completed",
    body: "Application " + certificate + " has completed the online review. PREVIEW SYNTHETIC TEST ONLY.",
    pdfFilename: certificate + ".pdf",
    pdfBase64: Utilities.base64Encode(vfsSyntheticPdfBytes_(fields)),
    certificateText: fields.join("\n"),
    gmailDmarcVerified: true,
  };
}

/** Manual Preview qualification with two fictional fixtures. No Gmail or Drive access. */
function runVfsChinaSyntheticAcceptance() {
  const report = { matched: "NOT_EXECUTED", offline: "NOT_EXECUTED", status: "FAILED" };
  try {
    requirePreviewDiagnostic_();
    const settings = PropertiesService.getScriptProperties();
    const origin = configuredVfsOrigin_(settings);
    const secret = configuredVfsSecret_(settings);
    if (secret.length < 40) throw new VfsTransportError("HMAC_UNCONFIGURED");
    const deadline = Date.now() + VFS_CHINA_RUN_BUDGET_MS;
    const identityToken = vfsCheckTransport_(origin, deadline);
    const fixtures = [
      { label: "matched", certificate: "ALGTEST20261122001", form: "202611220000000001" },
      { label: "offline", certificate: "ALGTEST20261122002", form: "202611220000000002" },
    ];
    for (const { label, certificate, form } of fixtures) {
      report[label] = "NO_RESULT";
      const result = hmacPost_(VFS_CHINA_MAIL_PATH, vfsSyntheticAcceptanceFixture_(certificate, form),
        origin, secret, identityToken, deadline);
      if (result.outcome !== "MATCHED_DRY_RUN" && result.outcome !== "IGNORED_OFFLINE") {
        report[label] = "UNEXPECTED_OUTCOME";
        break;
      }
      report[label] = result.outcome;
    }
    if (report.matched === "MATCHED_DRY_RUN" && report.offline === "IGNORED_OFFLINE") report.status = "PASSED";
  } catch (_) { /* Report only the fixed aggregate, never provider text or credentials. */ }
  console.log("VFS China synthetic acceptance " + JSON.stringify(report));
  if (report.status !== "PASSED") throw new Error("VFS China synthetic acceptance did not pass");
}
