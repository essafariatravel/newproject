import "server-only";
import { pool } from "./db";
import { qualifiedTable } from "./database-schema";
import { requireGrowthAccess } from "./agency-growth-access";
import { suspectedTestAccount } from "./agency-growth-v2";
import { CONSENT_VERSION } from "./marketing-preferences";
import { journeyOwner, journeyAgency, type ProfileSummary } from "./agency-journey-profile";
import { AppError, type AuthUser } from "./types";

/** Agency aggregates only. The database does not return addresses, message IDs,
 * audit payloads, tokens, prices, document attributes or applicant information.
 * Restrict the directory to the first submission queue. Details get one agency. */
export async function readJourneyProfiles(user: AuthUser, agency: string | null) {
  requireGrowthAccess(user);
  if (!journeyOwner(user) || (agency !== null && !journeyAgency(agency))) {
    throw new AppError("FORBIDDEN", "Owner access required.");
  }
  const t = qualifiedTable;
  const result = await pool.query<ProfileSummary>(`
    WITH directory AS (
      SELECT a.id, a.legal_name, a.trading_name,
        encode(sha256(convert_to(lower(trim(a.email)), 'UTF8')), 'hex') AS fingerprint,
        count(*) OVER (PARTITION BY lower(trim(a.email))) AS matches
      FROM ${t("agencies")} a
    ), base AS (
      SELECT d.*, r.admin_user_id AS uid, NOT (u.activation_pending OR u.must_change_password) AS ready
      FROM directory d
      JOIN ${t("agencies")} a ON a.id=d.id AND a.status='ACTIVE'
      JOIN LATERAL (
        SELECT r.admin_user_id FROM ${t("agency_registrations")} r
        WHERE r.agency_id=d.id AND r.status='APPROVED'
        ORDER BY r.decided_at DESC NULLS LAST, r.id DESC LIMIT 1
      ) r ON true
      JOIN ${t("users")} u ON u.id=r.admin_user_id AND u.agency_id=d.id
        AND u.role='AGENCY_ADMIN' AND u.status='ACTIVE'
      WHERE ($1::uuid IS NULL OR d.id=$1)
        AND ($1::uuid IS NOT NULL OR NOT EXISTS (
          SELECT 1 FROM ${t("applications")} x WHERE x.agency_id=d.id AND x.submitted_at IS NOT NULL))
    ), operational AS (
      SELECT b.id, max(l.created_at) FILTER (WHERE action='USER_LOGIN') AS login,
        count(*) FILTER (WHERE action='USER_LOGIN' AND l.created_at >= now()-interval '168 hours')::int AS logins,
        count(DISTINCT (l.created_at AT TIME ZONE 'Africa/Algiers')::date)
          FILTER (WHERE action='USER_LOGIN' AND l.created_at >= now()-interval '168 hours')::int AS days,
        count(*) FILTER (WHERE action='UPLOAD_FAILED' AND l.created_at >= now()-interval '168 hours')::int AS uploads
      FROM base b JOIN ${t("audit_logs")} l ON l.actor_id=b.uid AND l.agency_id=b.id
      WHERE l.actor_role='AGENCY_ADMIN' AND l.action IN ('USER_LOGIN','UPLOAD_FAILED') AND l.created_at<=now()
      GROUP BY b.id
    ), choices AS (
      SELECT DISTINCT ON (b.id) b.id, l.actor_id, l.created_at, l.metadata
      FROM base b JOIN ${t("audit_logs")} l ON l.agency_id=b.id
      WHERE l.entity='agency_journey' AND l.action='AGENCY_JOURNEY_CHOICE' AND l.actor_role='AGENCY_ADMIN'
      ORDER BY b.id,l.created_at DESC,l.id DESC
    ), observed AS (
      SELECT b.id,l.id AS event_id,l.created_at, l.metadata->>'stage' AS stage, c.iso2 AS iso
      FROM base b JOIN choices j ON j.id=b.id AND j.actor_id=b.uid
      JOIN ${t("audit_logs")} l ON l.agency_id=b.id AND l.actor_id=b.uid AND l.created_at>j.created_at
      JOIN ${t("countries")} c ON c.id::text=l.metadata->>'countryId'
      WHERE j.metadata @> '{"version":"v1","enabled":true}'::jsonb AND b.ready
        AND l.actor_role='AGENCY_ADMIN' AND l.entity='agency_journey' AND l.action='AGENCY_JOURNEY'
        AND l.created_at BETWEEN now()-interval '720 hours' AND now() AND l.metadata->>'version'='v1'
        AND ((l.metadata->>'stage'='destination' AND NOT (l.metadata ? 'visaTypeId'))
          OR (l.metadata->>'stage' IN ('price','visa','start','documents','review','pause','resume')
           AND EXISTS (SELECT 1 FROM ${t("visa_types")} v WHERE v.country_id=c.id AND v.id::text=l.metadata->>'visaTypeId')))
    ), journey AS (
      SELECT id,max(created_at) AS signal,(array_agg(stage ORDER BY created_at DESC,event_id DESC))[1] AS step,
        (array_agg(iso ORDER BY created_at DESC,event_id DESC))[1] AS latest_iso,
        array_agg(DISTINCT stage) AS stages
      FROM observed GROUP BY id
    ), submissions AS (
      SELECT b.id, x.submitted_at, c.iso2 AS iso FROM base b
      JOIN ${t("applications")} x ON x.agency_id=b.id AND x.submitted_at <= now()
      JOIN ${t("countries")} c ON c.id=x.country_id
    ), stats AS (
      SELECT id,min(submitted_at) AS first_at,max(submitted_at) AS last_at,count(*)::int AS submitted
      FROM submissions GROUP BY id
    ), commercial AS (
      SELECT b.id, bool_or(action='AGENCY_GROWTH_OPT_OUT') AS stop,
        max(l.created_at) FILTER (WHERE action='AGENCY_GROWTH_CONTACT') AS contacted,
        max(l.created_at) FILTER (WHERE action='AGENCY_GROWTH_RESPONSE') AS answered
      FROM base b JOIN ${t("audit_logs")} l ON l.agency_id=b.id
      WHERE l.entity='agency_growth' AND action IN ('AGENCY_GROWTH_OPT_OUT','AGENCY_GROWTH_CONTACT','AGENCY_GROWTH_RESPONSE')
      GROUP BY b.id
    ), pref AS (
      SELECT DISTINCT ON (b.id) b.id, l.metadata AS m
      FROM base b JOIN ${t("audit_logs")} l ON l.agency_id=b.id
      WHERE l.entity='marketing_preferences' AND l.action='MARKETING_PREFERENCE_SAVED'
      ORDER BY b.id,l.created_at DESC,l.id DESC
    ), states AS (
      SELECT b.id,CASE
        WHEN cm.stop OR p.m->>'frequency'='none' OR EXISTS (
          SELECT 1 FROM ${t("audit_logs")} s WHERE s.entity='marketing_preferences'
            AND s.action='MARKETING_EMAIL_SUPPRESSED' AND (s.entity_id=b.fingerprint OR s.agency_id=b.id)
        ) THEN 'blocked'
        WHEN b.matches<>1 THEN 'review'
        WHEN p.m->>'version'=$2 AND p.m->>'emailHash'=b.fingerprint AND p.m->'consent'='true'::jsonb
          AND p.m->>'unsubscribeToken' ~ '^[a-f0-9]{64}$' AND p.m->>'frequency' IN ('daily','weekly','monthly')
          AND jsonb_typeof(p.m->'destinations')='array'
        THEN p.m->>'frequency' ELSE 'unknown' END AS choice
      FROM base b LEFT JOIN pref p ON p.id=b.id LEFT JOIN commercial cm ON cm.id=b.id
    )
    SELECT b.id, b.legal_name AS "legalName", b.trading_name AS "tradingName", b.ready,
      o.login, coalesce(o.logins,0) AS logins, coalesce(o.days,0) AS days, coalesce(o.uploads,0) AS uploads,
      s.first_at AS first,s.last_at AS last,coalesce(s.submitted,0) AS submitted,
      j.signal,j.step,j.latest_iso AS "latestIso",coalesce(j.stages,'{}'::text[]) AS stages,
      coalesce(j.step='pause' AND (s.last_at IS NULL OR j.signal>s.last_at),false) AS paused,
      st.choice,cm.contacted,cm.answered,
      CASE WHEN $1::uuid IS NOT NULL THEN ARRAY(
        SELECT max(l.metadata->>'sentAt') FROM ${t("audit_logs")} l
        WHERE l.agency_id=b.id AND (
          (l.entity='agency_growth' AND l.action='AGENCY_GROWTH_CAMPAIGN_SENT') OR
          (l.entity='marketing_preferences' AND l.action='MARKETING_CAMPAIGN_RECORDED'))
          AND (l.metadata->>'messageId') ~* '^[a-f0-9]{12,64}$'
          AND (l.metadata->>'sentAt') ~ '^[0-9T:.Z-]{20,24}$'
        GROUP BY lower(l.metadata->>'messageId') ORDER BY 1 DESC LIMIT 5
      ) ELSE '{}'::text[] END AS "recentContacts",
      CASE WHEN $1::uuid IS NOT NULL THEN (
        SELECT count(*)::int FROM ${t("notifications")} n
        WHERE n.agency_id=b.id AND n.user_id=b.uid AND n.created_at BETWEEN now()-interval '168 hours' AND now()
         AND n.type IN ('STATUS_CHANGED','DOCUMENTS_REQUIRED','DOCUMENT_REQUESTED','DOCUMENT_REJECTED',
           'RESUBMISSION_REQUIRED','APPLICATION_COMPLETED','APPLICATION_DECISION','REGISTRATION_APPROVED',
           'REGISTRATION_REJECTED','AGENCY_ONBOARDED','WALLET_TOPUP_DECIDED')
      ) ELSE 0 END AS service,
      CASE WHEN st.choice IN ('daily','weekly','monthly') AND $1::uuid IS NOT NULL
        THEN ARRAY(SELECT DISTINCT x FROM jsonb_array_elements_text(p.m->'destinations') x
          WHERE x ~ '^[A-Z]{2}$' ORDER BY 1 LIMIT 60)
        ELSE '{}'::text[] END AS selected,
      coalesce((SELECT json_agg(r) FROM (SELECT iso,count(*)::int AS count FROM observed
        WHERE id=b.id AND stage='destination' AND $1::uuid IS NOT NULL GROUP BY iso ORDER BY count(*) DESC,iso LIMIT 3) r),'[]'::json) AS observed,
      coalesce((SELECT json_agg(r) FROM (SELECT iso,count(*)::int AS count FROM submissions
        WHERE id=b.id GROUP BY iso ORDER BY count(*) DESC,iso LIMIT 3) r),'[]'::json) AS deposits
    FROM base b JOIN states st ON st.id=b.id LEFT JOIN stats s ON s.id=b.id
    LEFT JOIN operational o ON o.id=b.id LEFT JOIN commercial cm ON cm.id=b.id
    LEFT JOIN pref p ON p.id=b.id LEFT JOIN journey j ON j.id=b.id
    ORDER BY (st.choice IN ('blocked','review')), (coalesce(o.uploads,0)>0) DESC,
      (coalesce(o.days,0)>=2) DESC, (coalesce(o.logins,0)>=2) DESC,
      greatest(o.login,j.signal) DESC NULLS LAST, b.id
  `, [agency, CONSENT_VERSION]);
  return result.rows.filter(r => !suspectedTestAccount(r.legalName, r.tradingName)
    && !/(^|[^a-z])(test|démo|demo|fixture)([^a-z]|$)/i.test(r.legalName));
}
