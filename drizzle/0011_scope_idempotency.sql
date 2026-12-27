-- Migrasi 0011: Ubah unique constraint idempotency_key menjadi parsial per (officer_id, idempotency_key)
-- hanya untuk transaksi yang belum dihapus (soft delete).
DROP INDEX IF EXISTS transactions_idempotency_key_unique;
CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_officer_idempotency_active
  ON transactions (officer_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL AND deleted_at IS NULL;
