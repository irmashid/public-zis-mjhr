-- Migrasi Tahap 7: Tambahkan CHECK constraint di level database sebagai jaring pengaman terakhir
-- untuk nilai enum (role, zakat_type, action) dan nominal/kuantitas non-negatif.
-- SQLite tidak mendukung ALTER TABLE ... ADD CONSTRAINT CHECK, dan D1 mengaktifkan foreign_keys=ON.
-- Tabel dibangun ulang dari child ke parent agar tidak ada DROP TABLE yang melanggar FK
-- atau memicu ON DELETE CASCADE / ON DELETE SET NULL.

CREATE TABLE `_bak_transaction_muzakkis` (
	`id` integer PRIMARY KEY NOT NULL,
	`transaction_id` integer NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
INSERT INTO `_bak_transaction_muzakkis` (`id`, `transaction_id`, `name`)
SELECT `id`, `transaction_id`, `name` FROM `transaction_muzakkis`;
--> statement-breakpoint
DROP TABLE `transaction_muzakkis`;
--> statement-breakpoint

CREATE TABLE `_bak_transaction_audits` (
	`id` integer PRIMARY KEY NOT NULL,
	`transaction_id` integer NOT NULL,
	`receipt_number` text NOT NULL,
	`action` text NOT NULL,
	`changed_by` integer,
	`changed_by_name` text NOT NULL,
	`before_json` text NOT NULL,
	`after_json` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
INSERT INTO `_bak_transaction_audits` (
	`id`, `transaction_id`, `receipt_number`, `action`, `changed_by`,
	`changed_by_name`, `before_json`, `after_json`, `created_at`
)
SELECT
	`id`, `transaction_id`, `receipt_number`, `action`, `changed_by`,
	`changed_by_name`, `before_json`, `after_json`, `created_at`
FROM `transaction_audits`;
--> statement-breakpoint
DROP TABLE `transaction_audits`;
--> statement-breakpoint

CREATE TABLE `_bak_transactions` (
	`id` integer PRIMARY KEY NOT NULL,
	`receipt_number` text NOT NULL,
	`hijri_year` text NOT NULL,
	`zakat_type` text NOT NULL,
	`muzakki_count` integer NOT NULL,
	`zakat_money_amount` integer NOT NULL,
	`zakat_rice_amount` real NOT NULL,
	`infaq_amount` integer NOT NULL,
	`total_money_due` integer NOT NULL,
	`amount_paid` integer NOT NULL,
	`change_amount` integer NOT NULL,
	`officer_id` integer,
	`officer_name` text NOT NULL,
	`created_at` text NOT NULL,
	`deleted_at` text,
	`deleted_by` integer,
	`idempotency_key` text
);
--> statement-breakpoint
INSERT INTO `_bak_transactions` (
	`id`, `receipt_number`, `hijri_year`, `zakat_type`, `muzakki_count`,
	`zakat_money_amount`, `zakat_rice_amount`, `infaq_amount`, `total_money_due`,
	`amount_paid`, `change_amount`, `officer_id`, `officer_name`, `created_at`,
	`deleted_at`, `deleted_by`, `idempotency_key`
)
SELECT
	`id`, `receipt_number`, `hijri_year`, `zakat_type`, `muzakki_count`,
	`zakat_money_amount`, `zakat_rice_amount`, `infaq_amount`, `total_money_due`,
	`amount_paid`, `change_amount`, `officer_id`, `officer_name`, `created_at`,
	`deleted_at`, `deleted_by`, `idempotency_key`
FROM `transactions`;
--> statement-breakpoint
DROP TABLE `transactions`;
--> statement-breakpoint

CREATE TABLE `users_new` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`username` text NOT NULL,
	`password_hash` text NOT NULL,
	`full_name` text NOT NULL,
	`role` text DEFAULT 'petugas' NOT NULL,
	`token_version` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	CONSTRAINT `chk_users_role` CHECK (`role` IN ('superadmin', 'petugas', 'demo')),
	CONSTRAINT `chk_users_token_version` CHECK (`token_version` >= 0)
);
--> statement-breakpoint
INSERT INTO `users_new` (`id`, `username`, `password_hash`, `full_name`, `role`, `token_version`, `created_at`)
SELECT `id`, `username`, `password_hash`, `full_name`, `role`, `token_version`, `created_at`
FROM `users`;
--> statement-breakpoint
DROP TABLE `users`;
--> statement-breakpoint
ALTER TABLE `users_new` RENAME TO `users`;
--> statement-breakpoint
CREATE UNIQUE INDEX `users_username_unique` ON `users` (`username`);
--> statement-breakpoint

CREATE TABLE `zakat_settings_new` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`hijri_year` text NOT NULL,
	`money_per_muzakki` integer NOT NULL,
	`rice_per_muzakki` real NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	CONSTRAINT `chk_zakat_settings_money` CHECK (`money_per_muzakki` >= 0),
	CONSTRAINT `chk_zakat_settings_rice` CHECK (`rice_per_muzakki` >= 0)
);
--> statement-breakpoint
INSERT INTO `zakat_settings_new` (`id`, `hijri_year`, `money_per_muzakki`, `rice_per_muzakki`, `updated_at`)
SELECT `id`, `hijri_year`, `money_per_muzakki`, `rice_per_muzakki`, `updated_at`
FROM `zakat_settings`;
--> statement-breakpoint
DROP TABLE `zakat_settings`;
--> statement-breakpoint
ALTER TABLE `zakat_settings_new` RENAME TO `zakat_settings`;
--> statement-breakpoint
CREATE UNIQUE INDEX `zakat_settings_hijri_year_unique` ON `zakat_settings` (`hijri_year`);
--> statement-breakpoint

CREATE TABLE `transactions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`receipt_number` text NOT NULL,
	`hijri_year` text NOT NULL,
	`zakat_type` text NOT NULL,
	`muzakki_count` integer NOT NULL,
	`zakat_money_amount` integer DEFAULT 0 NOT NULL,
	`zakat_rice_amount` real DEFAULT 0 NOT NULL,
	`infaq_amount` integer DEFAULT 0 NOT NULL,
	`total_money_due` integer DEFAULT 0 NOT NULL,
	`amount_paid` integer DEFAULT 0 NOT NULL,
	`change_amount` integer DEFAULT 0 NOT NULL,
	`officer_id` integer,
	`officer_name` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`deleted_at` text,
	`deleted_by` integer,
	`idempotency_key` text,
	FOREIGN KEY (`officer_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`deleted_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT `chk_transactions_zakat_type` CHECK (`zakat_type` IN ('uang', 'beras', 'mal')),
	CONSTRAINT `chk_transactions_muzakki_count` CHECK (`muzakki_count` > 0),
	CONSTRAINT `chk_transactions_zakat_money` CHECK (`zakat_money_amount` >= 0),
	CONSTRAINT `chk_transactions_zakat_rice` CHECK (`zakat_rice_amount` >= 0),
	CONSTRAINT `chk_transactions_infaq` CHECK (`infaq_amount` >= 0),
	CONSTRAINT `chk_transactions_total_due` CHECK (`total_money_due` >= 0),
	CONSTRAINT `chk_transactions_amount_paid` CHECK (`amount_paid` >= 0),
	CONSTRAINT `chk_transactions_change` CHECK (`change_amount` >= 0)
);
--> statement-breakpoint
INSERT INTO `transactions` (
	`id`, `receipt_number`, `hijri_year`, `zakat_type`, `muzakki_count`,
	`zakat_money_amount`, `zakat_rice_amount`, `infaq_amount`, `total_money_due`,
	`amount_paid`, `change_amount`, `officer_id`, `officer_name`, `created_at`,
	`deleted_at`, `deleted_by`, `idempotency_key`
)
SELECT
	`id`, `receipt_number`, `hijri_year`, `zakat_type`, `muzakki_count`,
	`zakat_money_amount`, `zakat_rice_amount`, `infaq_amount`, `total_money_due`,
	`amount_paid`, `change_amount`, `officer_id`, `officer_name`, `created_at`,
	`deleted_at`, `deleted_by`, `idempotency_key`
FROM `_bak_transactions`;
--> statement-breakpoint
DROP TABLE `_bak_transactions`;
--> statement-breakpoint
CREATE UNIQUE INDEX `transactions_receipt_number_unique` ON `transactions` (`receipt_number`);
--> statement-breakpoint
CREATE UNIQUE INDEX `transactions_idempotency_key_unique` ON `transactions` (`idempotency_key`);
--> statement-breakpoint
CREATE INDEX `idx_transactions_hijri_year_created_at` ON `transactions` (`hijri_year`, `created_at`);
--> statement-breakpoint
CREATE INDEX `idx_transactions_zakat_type` ON `transactions` (`zakat_type`);
--> statement-breakpoint

CREATE TABLE `transaction_audits` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`transaction_id` integer NOT NULL,
	`receipt_number` text NOT NULL,
	`action` text NOT NULL,
	`changed_by` integer,
	`changed_by_name` text NOT NULL,
	`before_json` text NOT NULL,
	`after_json` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`changed_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT `chk_transaction_audits_action` CHECK (`action` IN ('update', 'delete'))
);
--> statement-breakpoint
INSERT INTO `transaction_audits` (
	`id`, `transaction_id`, `receipt_number`, `action`, `changed_by`,
	`changed_by_name`, `before_json`, `after_json`, `created_at`
)
SELECT
	`id`, `transaction_id`, `receipt_number`, `action`, `changed_by`,
	`changed_by_name`, `before_json`, `after_json`, `created_at`
FROM `_bak_transaction_audits`;
--> statement-breakpoint
DROP TABLE `_bak_transaction_audits`;
--> statement-breakpoint
CREATE INDEX `idx_transaction_audits_transaction_id` ON `transaction_audits` (`transaction_id`);
--> statement-breakpoint

CREATE TABLE `transaction_muzakkis` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`transaction_id` integer NOT NULL,
	`name` text NOT NULL,
	FOREIGN KEY (`transaction_id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `transaction_muzakkis` (`id`, `transaction_id`, `name`)
SELECT `id`, `transaction_id`, `name` FROM `_bak_transaction_muzakkis`;
--> statement-breakpoint
DROP TABLE `_bak_transaction_muzakkis`;
--> statement-breakpoint
CREATE INDEX `idx_transaction_muzakkis_transaction_id` ON `transaction_muzakkis` (`transaction_id`);
