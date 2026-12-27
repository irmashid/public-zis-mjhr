-- Migrasi 0012: Trigger SQLite append-only untuk tabel audit_logs
-- Menolak seluruh DELETE dan seluruh UPDATE kecuali pengecualian sempit
-- untuk foreign key actor_id ON DELETE SET NULL saat akun pengguna dihapus.

CREATE TRIGGER IF NOT EXISTS trg_audit_logs_no_update
BEFORE UPDATE ON audit_logs
WHEN NOT (
  OLD.actor_id IS NOT NULL
  AND NEW.actor_id IS NULL
  AND NEW.id IS OLD.id
  AND NEW.actor_username IS OLD.actor_username
  AND NEW.actor_role IS OLD.actor_role
  AND NEW.action IS OLD.action
  AND NEW.entity_type IS OLD.entity_type
  AND NEW.entity_id IS OLD.entity_id
  AND NEW.before_json IS OLD.before_json
  AND NEW.after_json IS OLD.after_json
  AND NEW.ip IS OLD.ip
  AND NEW.user_agent IS OLD.user_agent
  AND NEW.created_at IS OLD.created_at
)
BEGIN
  SELECT RAISE(ABORT, 'audit_logs is append-only');
END;

CREATE TRIGGER IF NOT EXISTS trg_audit_logs_no_delete
BEFORE DELETE ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'audit_logs is append-only');
END;
