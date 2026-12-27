import { describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { getTableConfig } from 'drizzle-orm/sqlite-core';
import {
  auditLogs,
  loginAttempts,
  receiptCounters,
  sessions,
  transactionAudits,
  transactionMuzakkis,
  transactions,
  users,
  zakatSettings,
} from '../src/db/schema';
import { applyAllMigrations, listMigrationFiles } from './helpers/sqliteD1';

describe('tata kelola migrasi SQL & keselarasan skema SQLite', () => {
  it('file migrasi memiliki nomor urut 4 digit unik dan berurutan tanpa lompatan', () => {
    const files = listMigrationFiles();
    expect(files.length).toBeGreaterThanOrEqual(13);

    const seenNumbers = new Set<number>();
    const numbers: number[] = [];
    for (const file of files) {
      const match = file.match(/^(\d{4})_[a-z0-9_]+\.sql$/);
      expect(match, `Nama file migrasi tidak valid: ${file}`).not.toBeNull();
      const num = Number(match![1]);
      expect(seenNumbers.has(num), `Nomor migrasi duplikat: ${match![1]}`).toBe(false);
      seenNumbers.add(num);
      numbers.push(num);
    }

    for (let i = 0; i < numbers.length; i++) {
      expect(numbers[i], `Urutan migrasi ke-${i}`).toBe(i);
    }
  });

  it('menerapkan seluruh migrasi drizzle/*.sql dan selaras dengan src/db/schema.ts', () => {
    const sqlite = new DatabaseSync(':memory:');
    try {
      applyAllMigrations(sqlite);

      const schemaTables = [
        users,
        zakatSettings,
        transactions,
        transactionMuzakkis,
        loginAttempts,
        receiptCounters,
        transactionAudits,
        sessions,
        auditLogs,
      ];

      const existingTables = new Set(
        (
          sqlite
            .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
            .all() as Array<{ name: string }>
        ).map((r) => r.name)
      );

      for (const table of schemaTables) {
        const cfg = getTableConfig(table);
        expect(existingTables.has(cfg.name), `Tabel tidak ada: ${cfg.name}`).toBe(true);

        const actualCols = new Set(
          (sqlite.prepare(`PRAGMA table_info(${cfg.name})`).all() as Array<{ name: string }>).map(
            (c) => c.name
          )
        );
        for (const col of cfg.columns) {
          expect(
            actualCols.has(col.name),
            `Kolom ${cfg.name}.${col.name} tidak ditemukan di hasil migrasi`
          ).toBe(true);
        }
      }

      const existingIndexes = new Set(
        (
          sqlite
            .prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name NOT LIKE 'sqlite_%'")
            .all() as Array<{ name: string }>
        ).map((r) => r.name)
      );
      expect(existingIndexes.has('users_username_lower_unique')).toBe(true);
      expect(existingIndexes.has('idx_transactions_officer_idempotency_active')).toBe(true);
      expect(existingIndexes.has('idx_audit_logs_created_at')).toBe(true);
      expect(existingIndexes.has('idx_audit_logs_actor_id')).toBe(true);
      expect(existingIndexes.has('idx_audit_logs_entity')).toBe(true);
      expect(existingIndexes.has('idx_sessions_user_id')).toBe(true);
      expect(existingIndexes.has('idx_sessions_expires_at')).toBe(true);

      const existingTriggers = new Set(
        (
          sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger'").all() as Array<{
            name: string;
          }>
        ).map((r) => r.name)
      );
      expect(existingTriggers.has('trg_audit_logs_no_update')).toBe(true);
      expect(existingTriggers.has('trg_audit_logs_no_delete')).toBe(true);
    } finally {
      sqlite.close();
    }
  });
});
