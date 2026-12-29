import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { qualifiedTable } from "@/lib/database-schema";
import { fileNameProblem } from "@/lib/filename";
import { currentOperationActor } from "@/lib/operation-identity";
import { requirePermission } from "@/lib/rbac";
import { configuredStorageProvider } from "@/lib/storage-config";
import { ALLOWED_MIME_TYPES, AppError, isStaffRole, MAX_UPLOAD_BYTES, type AuthUser } from "@/lib/types";
import { validateDocumentFormat } from "@/lib/upload-validation";

export type StaffUpload = { uploadId: string; name: string; type: string; size: number };
export type DocumentFile = StaffUpload | { name: string; type: string; size: number; data: Buffer };
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
const permissions = {
  decision: "applications.review", document: "documents.review",
  brand: "cms.manage", "agency-logo": "agencies.manage",
} as const;
type Purpose = keyof typeof permissions;
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const invalid = () => new AppError("INVALID_FILE", "The upload is incomplete or expired. Select the file again.");
const blobs = () => sql.raw(qualifiedTable("document_blobs"));

export function isStaffUploader(actor: AuthUser): boolean {
  return actor.agencyId === null && isStaffRole(actor.role) && !actor.mustChangePassword &&
    !actor.mfaPending && actor.userStatus === "ACTIVE";
}

// Never accept a role, storage key, session or uploader id from a form.
function scope(actor: AuthUser, purpose: Purpose, targetId: string, uploadId: string) {
  if (!isStaffUploader(actor)) throw new AppError("FORBIDDEN", "Staff access required.");
  if (!Object.hasOwn(permissions, purpose) || !uuid.test(uploadId) ||
      (purpose === "brand" ? targetId !== "platform" : !uuid.test(targetId))) throw invalid();
  requirePermission(actor, permissions[purpose]);
  if (configuredStorageProvider() !== "db") throw invalid();
  const binding = createHash("sha256").update(JSON.stringify([
    actor.id, actor.sessionId, actor.role, purpose, targetId, uploadId,
  ])).digest("hex");
  return `pending-request/staff/${binding}/`;
}

export function staffUploadFromForm(form: FormData): StaffUpload {
  return {
    uploadId: String(form.get("uploadId") ?? ""), name: String(form.get("fileName") ?? ""),
    type: String(form.get("fileType") ?? ""), size: Number(form.get("fileSize")),
  };
}

function metadata(file: StaffUpload, purpose: Purpose) {
  const types = purpose === "document" ? ALLOWED_MIME_TYPES : purpose === "decision"
    ? ["application/pdf", "image/jpeg", "image/png"] : ["image/png", "image/jpeg", "image/webp"];
  if (!Number.isSafeInteger(file.size) || file.size <= MAX_UPLOAD_BYTES || fileNameProblem(file.name) ||
      !types.includes(file.type)) throw invalid();
  return createHash("sha256").update(JSON.stringify([file.name, file.type, file.size])).digest("hex");
}

function formScope(form: FormData) {
  return { purpose: String(form.get("purpose")) as Purpose, targetId: String(form.get("targetId")) };
}

export async function cancelStaffUpload(actor: AuthUser, form: FormData) {
  const { purpose, targetId } = formScope(form);
  const prefix = scope(actor, purpose, targetId, String(form.get("uploadId")));
  await db.execute(sql`delete from ${blobs()} where starts_with(key,${prefix})`);
}

export async function stageStaffChunk(actor: AuthUser, form: FormData) {
  const { purpose, targetId } = formScope(form);
  const file = staffUploadFromForm(form);
  const prefix = scope(actor, purpose, targetId, file.uploadId);
  const fingerprint = metadata(file, purpose);
  const part = form.get("chunk");
  const index = Number(form.get("index"));
  const expected = Math.min(MAX_UPLOAD_BYTES, file.size - index * MAX_UPLOAD_BYTES);
  if (!form.has("index") || !Number.isSafeInteger(index) || index < 0 ||
      !(part instanceof Blob) || !part.size || part.size !== expected) throw invalid();
  const data = Buffer.from(await part.arrayBuffer());
  const key = prefix + fingerprint + "/" + String(index).padStart(12, "0");
  await db.transaction(async tx => {
    const current = await currentOperationActor(tx, actor, "read");
    scope(current, purpose, targetId, file.uploadId);
    if (index === 0) {
      await tx.execute(sql`delete from ${blobs()} where starts_with(key,'pending-request/staff/')
        and created_at < now() - interval '1 hour'`);
    }
    // Immutable parts. The final transaction only accepts one complete sequence.
    await tx.execute(sql`insert into ${blobs()} (key,mime_type,size_bytes,data)
      values (${key},${file.type},${part.size},${data})`);
  });
}

/** Assemble inside PostgreSQL so large uploads never pass through one HTTP
 * request or load the entire file into the application process. Any validation
 * failure rolls back both consumption of the parts and the new file. */
export async function storeStaffUpload(tx: Transaction, actor: AuthUser, file: StaffUpload,
  purpose: Purpose, targetId: string, storageKey: string) {
  const prefix = scope(actor, purpose, targetId, file.uploadId) + metadata(file, purpose) + "/";
  const count = Math.ceil(file.size / MAX_UPLOAD_BYTES);
  const logo = purpose === "brand" || purpose === "agency-logo";
  const replace = logo ? sql`on conflict (key) do update set data=excluded.data,
    size_bytes=excluded.size_bytes,mime_type=excluded.mime_type` : sql``;
  const result = await tx.execute(sql`
    with parts as (
      delete from ${blobs()} where starts_with(key,${prefix}) and mime_type=${file.type}
        and created_at >= now() - interval '1 hour' returning key,data
    ), assembled as (
      select string_agg(data, ''::bytea order by key) as bytes from parts
      having count(*)=${count} and sum(octet_length(data))=${file.size}
    )
    insert into ${blobs()} (key,mime_type,size_bytes,data)
    select ${storageKey},${file.type},${file.size},bytes from assembled
    ${replace}
    returning substring(data from 1 for 12) as header, encode(pg_catalog.sha256(data),'hex') as digest,
      case when mime_type='application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        then position('word/document.xml'::bytea in data)>0 else false end as word_document`);
  const row = result.rows[0];
  if (!row || !Buffer.isBuffer(row.header) || typeof row.digest !== "string") throw invalid();
  if (!logo) validateDocumentFormat({ name: file.name, type: file.type, data: row.header }, row.word_document === true);
  return { header: row.header, sha256: row.digest };
}
