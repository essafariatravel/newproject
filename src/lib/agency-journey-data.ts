import "server-only";
import { pool } from "@/lib/db";
import { qualifiedTable as table } from "@/lib/database-schema";
import { sessionPolicy } from "@/lib/identity-policy";
import { AppError, type AuthUser } from "@/lib/types";
import { currentJourneyChoice, type JourneyChoice, type JourneyCommand } from "@/lib/agency-journey";

// Serialize a single agency's choices and signals. A revoked choice, old browser
// tab or retransmission can never silently authorize new events after a withdrawal.
export async function executeJourneyCommand(user: AuthUser & { agencyId: string }, command: JourneyCommand) {
  const db = await pool.connect();
  let discard = false;
  try {
    await db.query("BEGIN; SET LOCAL lock_timeout='900ms'; SET LOCAL statement_timeout='1800ms'");
    if (command.action !== "status") {
      await db.query("select pg_advisory_xact_lock(701901, hashtext($1))", [user.agencyId]);
    }
    // Recheck the active membership and credential generation at this boundary.
    const member = await db.query(`select 1 from ${table("users")} u
       join ${table("agencies")} a on a.id=u.agency_id
       join ${table("sessions")} s on s.user_id=u.id
       where u.id=$1 and a.id=$2 and u.role='AGENCY_ADMIN' and u.status='ACTIVE' and a.status='ACTIVE'
        and not u.must_change_password and not u.activation_pending and s.id=$3
        and s.credential_version=u.credential_version and u.credential_version=$4
        and s.expires_at > statement_timestamp()
        and s.last_activity_at > statement_timestamp() - $5 * interval '1 millisecond'
       for share of s,u,a`, [user.id, user.agencyId, user.sessionId, user.credentialVersion, sessionPolicy(user.agencyId).idleMs]);
    if (!member.rowCount) throw new AppError("UNAUTHENTICATED", "Unavailable");

    const latest = await db.query<JourneyChoice>(`select id,actor_id,metadata from ${table("audit_logs")}
       where agency_id=$1 and entity='agency_journey' and action='AGENCY_JOURNEY_CHOICE'
         and actor_role='AGENCY_ADMIN' order by created_at desc,id desc limit 1`, [user.agencyId]);
    const state = currentJourneyChoice(latest.rows[0], user.id);
    const finish = async (value: typeof state | null) => {
      await db.query("COMMIT");
      return value;
    };
    if (command.action === "status") return await finish(state);
    if (state.revision !== command.revision) return await finish(null);

    // Keep the business audit free of names, e-mail addresses, IPs, application
    // references, fee values, traveller attributes and attachment identifiers.
    const write = async (action: string, metadata: object) => {
      const inserted = await db.query<{ id: string }>(`insert into ${table("audit_logs")}
        (actor_id,actor_role,agency_id,entity,entity_id,action,metadata,created_at)
        values ($1,'AGENCY_ADMIN',$2,'agency_journey',$3,$4,$5::jsonb,clock_timestamp()) returning id`,
        [user.id, user.agencyId, user.agencyId, action, JSON.stringify(metadata)]);
      return inserted.rows[0]!.id;
    };
    if (command.action === "choice") {
      if (command.enabled === state.enabled) return await finish(state);
      if (command.enabled) {
        const changes = await db.query(`select 1 from ${table("audit_logs")}
          where agency_id=$1 and entity='agency_journey' and action='AGENCY_JOURNEY_CHOICE'
          and created_at > statement_timestamp() - interval '1 minute' offset 9 limit 1`, [user.agencyId]);
        if (changes.rowCount) throw new AppError("RATE_LIMITED", "Please try later");
      }
      // Never rate-limit a withdrawal.
      const revision = await write("AGENCY_JOURNEY_CHOICE", { version: "v1", enabled: command.enabled });
      return await finish({ revision, enabled: command.enabled });
    }

    if (!state.enabled) return await finish(null);
    const { countryId, visaTypeId } = command.signal;
    // Mirror activeVisaOptions. Reject invalid pairs and retired catalogue items.
    const valid = await db.query(`select 1 from ${table("visa_types")} v
      join ${table("countries")} c on c.id=v.country_id
      join ${table("visa_categories")} k on k.id=v.category_id
      where c.id=$1 and ($2::uuid is null or v.id=$2) and v.active and c.active and k.active and v.currency='DZD'
      limit 1`, [countryId, visaTypeId ?? null]);
    if (!valid.rowCount) return await finish(null);
    const data = { version: "v1", ...command.signal };
    const limits = await db.query<{ skip: boolean }>(`select count(*) >= 120
       or count(*) filter (where created_at > statement_timestamp()-interval '1 minute') >= 30
       or count(*) filter (where created_at > statement_timestamp()-interval '1 minute'
         and metadata=$2::jsonb and created_at > (select created_at from ${table("audit_logs")} where id=$3)) > 0 as skip
       from ${table("audit_logs")} where agency_id=$1 and entity='agency_journey' and action='AGENCY_JOURNEY'
       and created_at > statement_timestamp()-interval '1 hour'`,
       [user.agencyId, JSON.stringify(data), state.revision]);
    if (!limits.rows[0]?.skip) await write("AGENCY_JOURNEY", data);
    return await finish(state);
  } catch (error) {
    try { await db.query("ROLLBACK"); } catch { discard = true; }
    throw error;
  } finally {
    db.release(discard);
  }
}
