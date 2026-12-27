import "server-only";
import { createHash } from "node:crypto";
import type { AuthUser } from "./types";

type Identity = Pick<AuthUser, "id" | "agencyId" | "sessionId"> & {role?:string;credentialVersion?:number};

// This marker can only reject a stale tab. It never grants access, and does
// not replace the origin, session, role, ownership or version checks.
export function sessionScope(user: Identity) {
  return createHash("sha256").update(JSON.stringify([user.id, user.agencyId, user.sessionId, user.role, user.credentialVersion])).digest("hex");
}

// Portal APIs also have other clients that don't send a Panorama marker.
export function staleWorkspace(request: Request, user: Identity) {
  const expected = request.headers.get("x-panorama-scope");
  return expected !== null && expected !== sessionScope(user);
}
