import { ZodError } from "zod";
import { AppError } from "@/lib/types";

type Category = "input" | "session" | "permission" | "limit" | "storage" | "conflict" | "server";
type Failure = { code: string; status: number; category: Category };

// No message, stack, form fields or validation payloads cross this boundary.
// Unknown errors are inconclusive: the operation might already have committed.
export function agencyFailure(error: unknown): Failure {
  const code = error instanceof AppError ? error.code : error instanceof ZodError ? "VALIDATION" : "INTERNAL";
  switch (code) {
    case "AUTH_REQUIRED": case "UNAUTHENTICATED": return { code, status: 401, category: "session" };
    case "SESSION_CHANGED": return { code, status: 409, category: "session" };
    case "FORBIDDEN": case "PASSWORD_CHANGE_REQUIRED": return { code, status: 403, category: "permission" };
    case "NOT_FOUND": return { code, status: 404, category: "input" };
    case "RATE_LIMITED": case "BOT_RATE_LIMITED": return { code, status: 429, category: "limit" };
    case "FILE_TOO_LARGE": case "UPLOAD_TOO_LARGE": return { code, status: 413, category: "input" };
    case "VAULT_CAPACITY": case "STORAGE_CHANGED": return { code, status: 409, category: "storage" };
    case "STORAGE_READ_FAILED": case "STORAGE_WRITE_FAILED": case "STORAGE_MISCONFIGURED":
    case "STORAGE_DELETE_PENDING": return { code, status: 503, category: "storage" };
    case "ATTEMPT_CHANGED": case "CATALOGUE_CHANGED": case "IDEMPOTENCY_CONFLICT": case "RACE":
    case "TRAVELLER_CHANGED": case "STALE": case "TOPUP_PENDING": case "VISA_TYPE_INVALID":
      return { code, status: 409, category: "conflict" };
    case "SERVICE_UNAVAILABLE": case "UNAVAILABLE": case "BOT_UNAVAILABLE": case "TOPUP_STATUS_UNVERIFIED":
      return { code, status: 503, category: "server" };
    case "INTERNAL": case "GENERIC": case "CONFIG_ERROR": case "AUDIT_FAILED": case "REFERENCE_COLLISION":
      return { code, status: 500, category: "server" };
    default: return { code, status: 400, category: "input" };
  }
}
