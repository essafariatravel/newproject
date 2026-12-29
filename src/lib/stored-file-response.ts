import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { qualifiedTable } from "@/lib/database-schema";
import { assertStoredFileIntegrity } from "@/lib/file-integrity";
import { storageProvider } from "@/lib/storage";
import { configuredStorageProvider } from "@/lib/storage-config";
import { AppError, MAX_UPLOAD_BYTES } from "@/lib/types";

type Evidence = { sizeBytes: number; sha256: string | null; mimeType: string };

/** Verify before sending any bytes. Pin each subsequent range to the version
 * we verified, even for a logo that may be replaced during a download. */
export async function storedFileResponse(key: string, evidence?: Evidence) {
  if (configuredStorageProvider() !== "db" || (evidence && evidence.sizeBytes <= MAX_UPLOAD_BYTES)) {
    const { data, mimeType } = await storageProvider().get(key);
    if (evidence) assertStoredFileIntegrity({ data, expectedSizeBytes: evidence.sizeBytes, expectedSha256: evidence.sha256 });
    return { body: new Uint8Array(data), mimeType, size: data.length };
  }
  const blobs = sql.raw(qualifiedTable("document_blobs"));
  const result = await db.execute(sql`select xmin::text as version, mime_type, octet_length(data) as bytes,
    case when ${Boolean(evidence)} then encode(pg_catalog.sha256(data),'hex') end as digest
    from ${blobs} where key=${key} and size_bytes=octet_length(data)`);
  const row = result.rows[0];
  if (!row || typeof row.bytes !== "number" || !row.bytes || typeof row.mime_type !== "string" ||
      (evidence && (row.bytes !== evidence.sizeBytes || row.mime_type !== evidence.mimeType ||
        (evidence.sha256 && row.digest !== evidence.sha256)))) {
    throw new AppError("STORAGE_CHANGED", "The stored file could not be verified.");
  }
  const size = row.bytes;
  let offset = 0;
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const length = Math.min(size - offset, MAX_UPLOAD_BYTES);
      const part = await db.execute(sql`select substring(data from ${offset + 1}::int for ${length}::int) as bytes
        from ${blobs} where key=${key} and xmin::text=${row.version}`);
      const bytes = part.rows[0]?.bytes;
      if (!Buffer.isBuffer(bytes) || bytes.length !== length) throw new Error("Stored file changed during transfer.");
      controller.enqueue(bytes);
      offset += length;
      if (offset === size) controller.close();
    },
  }, { highWaterMark: 0 });
  return { body, mimeType: row.mime_type, size };
}
