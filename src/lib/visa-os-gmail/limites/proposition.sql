-- Proposition PostgreSQL non appliquée. Ne pas inclure dans une migration automatique.
-- Une seule boîte Workspace. Tous ses alias consomment le même budget.
-- Utiliser un schéma privé hors API publique, un propriétaire de confiance et
-- un rôle serveur distinct des rôles des navigateurs et des agences.
BEGIN;
CREATE SCHEMA visa_os_mail;
REVOKE ALL ON SCHEMA visa_os_mail FROM PUBLIC;
CREATE TABLE visa_os_mail.portal_send_reservations (
  event_id uuid PRIMARY KEY CHECK (event_id <> '00000000-0000-0000-0000-000000000000'::uuid),
  reserved_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE INDEX portal_send_reservations_time_idx
  ON visa_os_mail.portal_send_reservations (reserved_at);
REVOKE ALL ON TABLE visa_os_mail.portal_send_reservations FROM PUBLIC;
COMMIT;

-- Après revue des rôles et des privilèges par défaut du projet, remplacer
-- role_serveur_ci_dessous par le rôle applicatif réel. Exemples inactifs.
-- GRANT USAGE ON SCHEMA visa_os_mail TO role_serveur_ci_dessous;
-- GRANT SELECT, INSERT (event_id) ON visa_os_mail.portal_send_reservations TO role_serveur_ci_dessous;
-- Ne pas autoriser UPDATE, DELETE, TRUNCATE ni l’écriture de reserved_at.
