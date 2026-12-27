// Serveur uniquement. Ce processus n’a jamais besoin de connaître le destinataire.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIMIT = 1500;

// Même clé transactionnelle sur toutes les instances et pour tous les alias.
// La lecture du compteur doit être une requête distincte, APRÈS la prise du verrou.
const LOCK = 'SELECT pg_catalog.pg_advisory_xact_lock(1447646017, 20261228)';
const SNAPSHOT = `
  SELECT EXISTS (
    SELECT 1 FROM visa_os_mail_preview.portal_send_reservations
    WHERE event_id = $1::uuid
  ) AS duplicate,
  (SELECT count(*)::integer FROM (
    SELECT 1 FROM visa_os_mail_preview.portal_send_reservations
    WHERE reserved_at > statement_timestamp() - INTERVAL '24 hours'
    LIMIT $2::integer
  ) AS recent) AS used
`;
const INSERT = `
  INSERT INTO visa_os_mail_preview.portal_send_reservations (event_id)
  VALUES ($1::uuid)
  ON CONFLICT (event_id) DO NOTHING
  RETURNING 1
`;

/**
 * Une émission pour un destinataire = un UUID opaque, stable pour tous les essais.
 * Ne jamais utiliser de jeton d’accès, d’identifiant personnel ou de valeur publique.
 * Appeler sur un Pool indépendant de la transaction métier, juste avant l’envoi.
 * @param {import("pg").Pool} pool
 * @param {string} eventId
 * @returns {Promise<{allowed:true,reason:'reserved'}|{allowed:false,reason:'duplicate'|'quota'}>}
 */
export async function reservePreviewSend(pool, eventId) {
  if (process.env.VERCEL_ENV !== 'preview' ||
      process.env.VERCEL_GIT_COMMIT_REF !== 'codex/isolated-clean-preview-gmail-20261227' ||
      process.env.DATABASE_SCHEMA !== 'visa_os_preview') {
    throw new Error('PREVIEW_MAIL_BOUNDARY');
  }
  if (typeof eventId !== 'string' || !UUID.test(eventId) ||
      eventId === '00000000-0000-0000-0000-000000000000') {
    throw new TypeError('PREVIEW_MAIL_EVENT_ID_INVALID');
  }
  let client;
  let discard = false;
  try {
    client = await pool.connect();
    await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
    await client.query("SET LOCAL statement_timeout = '3s'");
    await client.query("SET LOCAL lock_timeout = '1500ms'");
    const lock = await client.query(LOCK);
    if (lock.rowCount !== 1) throw new Error('LOCK_NOT_CONFIRMED');

    const { rows } = await client.query(SNAPSHOT, [eventId, LIMIT]);
    const state = rows[0];
    if (rows.length !== 1 || typeof state?.duplicate !== 'boolean' ||
        !Number.isSafeInteger(state.used) || state.used < 0) {
      throw new Error('INVALID_SNAPSHOT');
    }

    let reason;
    if (state.duplicate) {
      reason = 'duplicate';
    } else if (state.used >= LIMIT) {
      reason = 'quota';
    } else {
      const inserted = await client.query(INSERT, [eventId]);
      if (inserted.rowCount !== 0 && inserted.rowCount !== 1) {
        throw new Error('INSERT_NOT_CONFIRMED');
      }
      reason = inserted.rowCount === 1 ? 'reserved' : 'duplicate';
    }
    const commit = await client.query('COMMIT');
    if (commit.command !== 'COMMIT') throw new Error('COMMIT_NOT_CONFIRMED');
    return reason === 'reserved' ? { allowed: true, reason } : { allowed: false, reason };
  } catch {
    // Un COMMIT peut avoir abouti même si la connexion a été interrompue.
    // Ne pas libérer de crédit et ne pas tenter d’envoyer en cas de doute.
    discard = true;
    if (client) {
      try { await client.query('ROLLBACK'); } catch { /* connexion abandonnée */ }
    }
    throw new Error('PREVIEW_MAIL_RESERVATION_UNAVAILABLE');
  } finally {
    if (client) client.release(discard);
  }
}
