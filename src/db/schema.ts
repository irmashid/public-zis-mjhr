import { sqliteTable, integer, text, real, index, uniqueIndex, check } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

export const users = sqliteTable(
  'users',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    username: text('username').notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    fullName: text('full_name').notNull(),
    role: text('role', { enum: ['superadmin', 'petugas', 'demo'] }).notNull().default('petugas'),
    tokenVersion: integer('token_version').notNull().default(0),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    uniqueIndex('users_username_lower_unique').on(sql`lower(${table.username})`),
    check('chk_users_role', sql`${table.role} IN ('superadmin', 'petugas', 'demo')`),
    check('chk_users_token_version', sql`${table.tokenVersion} >= 0`),
  ]
);

export const zakatSettings = sqliteTable(
  'zakat_settings',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    hijriYear: text('hijri_year').notNull().unique(),
    moneyPerMuzakki: integer('money_per_muzakki').notNull(),
    ricePerMuzakki: real('rice_per_muzakki').notNull(),
    updatedAt: text('updated_at')
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    check('chk_zakat_settings_money', sql`${table.moneyPerMuzakki} >= 0`),
    check('chk_zakat_settings_rice', sql`${table.ricePerMuzakki} >= 0`),
  ]
);

export const transactions = sqliteTable(
  'transactions',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    receiptNumber: text('receipt_number').notNull().unique(),
    hijriYear: text('hijri_year').notNull(),
    zakatType: text('zakat_type', { enum: ['uang', 'beras', 'mal'] }).notNull(),
    muzakkiCount: integer('muzakki_count').notNull(),
    zakatMoneyAmount: integer('zakat_money_amount').notNull().default(0),
    zakatRiceAmount: real('zakat_rice_amount').notNull().default(0),
    infaqAmount: integer('infaq_amount').notNull().default(0),
    totalMoneyDue: integer('total_money_due').notNull().default(0),
    amountPaid: integer('amount_paid').notNull().default(0),
    changeAmount: integer('change_amount').notNull().default(0),
    officerId: integer('officer_id').references(() => users.id, { onDelete: 'set null' }),
    officerName: text('officer_name').notNull(),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
    deletedAt: text('deleted_at'),
    deletedBy: integer('deleted_by').references(() => users.id, { onDelete: 'set null' }),
    // Unique index parsial (officer_id, idempotency_key WHERE idempotency_key IS NOT NULL AND deleted_at IS NULL)
    // didefinisikan pada drizzle/0011_scope_idempotency.sql.
    idempotencyKey: text('idempotency_key'),
  },
  (table) => [
    index('idx_transactions_hijri_year_created_at').on(table.hijriYear, table.createdAt),
    index('idx_transactions_zakat_type').on(table.zakatType),
    check('chk_transactions_zakat_type', sql`${table.zakatType} IN ('uang', 'beras', 'mal')`),
    check('chk_transactions_muzakki_count', sql`${table.muzakkiCount} > 0`),
    check('chk_transactions_zakat_money', sql`${table.zakatMoneyAmount} >= 0`),
    check('chk_transactions_zakat_rice', sql`${table.zakatRiceAmount} >= 0`),
    check('chk_transactions_infaq', sql`${table.infaqAmount} >= 0`),
    check('chk_transactions_total_due', sql`${table.totalMoneyDue} >= 0`),
    check('chk_transactions_amount_paid', sql`${table.amountPaid} >= 0`),
    check('chk_transactions_change', sql`${table.changeAmount} >= 0`),
  ]
);

export const transactionMuzakkis = sqliteTable(
  'transaction_muzakkis',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    transactionId: integer('transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
  },
  (table) => [
    index('idx_transaction_muzakkis_transaction_id').on(table.transactionId),
  ]
);

export const loginAttempts = sqliteTable('login_attempts', {
  attemptKey: text('attempt_key').primaryKey(),
  failedCount: integer('failed_count').notNull().default(0),
  lockedUntil: text('locked_until'),
  updatedAt: text('updated_at')
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const receiptCounters = sqliteTable('receipt_counters', {
  prefix: text('prefix').primaryKey(),
  lastSeq: integer('last_seq').notNull().default(0),
});

export const transactionAudits = sqliteTable(
  'transaction_audits',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    transactionId: integer('transaction_id').notNull(),
    receiptNumber: text('receipt_number').notNull(),
    action: text('action', { enum: ['update', 'delete'] }).notNull(),
    changedBy: integer('changed_by').references(() => users.id, { onDelete: 'set null' }),
    changedByName: text('changed_by_name').notNull(),
    beforeJson: text('before_json').notNull(),
    afterJson: text('after_json'),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    index('idx_transaction_audits_transaction_id').on(table.transactionId),
    check('chk_transaction_audits_action', sql`${table.action} IN ('update', 'delete')`),
  ]
);

export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
    lastSeenAt: text('last_seen_at')
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
    expiresAt: text('expires_at').notNull(),
    revokedAt: text('revoked_at'),
  },
  (table) => [
    index('idx_sessions_user_id').on(table.userId),
    index('idx_sessions_expires_at').on(table.expiresAt),
  ]
);

export const auditLogs = sqliteTable(
  'audit_logs',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    actorId: integer('actor_id').references(() => users.id, { onDelete: 'set null' }),
    actorUsername: text('actor_username').notNull(),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    entityType: text('entity_type'),
    entityId: text('entity_id'),
    beforeJson: text('before_json'),
    afterJson: text('after_json'),
    ip: text('ip'),
    userAgent: text('user_agent'),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
  },
  (table) => [
    index('idx_audit_logs_created_at').on(table.createdAt),
    index('idx_audit_logs_actor_id').on(table.actorId),
    index('idx_audit_logs_entity').on(table.entityType, table.entityId),
  ]
);

export type User = typeof users.$inferSelect;
export type ZakatSetting = typeof zakatSettings.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type TransactionMuzakki = typeof transactionMuzakkis.$inferSelect;
