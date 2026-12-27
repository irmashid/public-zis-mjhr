-- Migrasi Tahap 2: Integritas data keuangan
-- 1. Tabel counter nomor kwitansi atomik agar nomor tidak bentrok atau terpakai ulang.
-- 2. Backfill receipt_counters dari nomor kwitansi terbesar yang sudah ada per prefix.
-- 3. Kolom soft delete (deleted_at, deleted_by) pada transactions.
-- 4. Indeks unik hijri_year pada zakat_settings.
--    CATATAN: Jika terdapat baris duplikat hijri_year pada database lama, migrasi ini
--    akan berhenti otomatis dengan error UNIQUE constraint (tidak menghapus data apa pun).
--    Bersihkan duplikat secara manual terlebih dahulu sebelum menjalankan ulang migrasi.

CREATE TABLE `receipt_counters` (
	`prefix` text PRIMARY KEY NOT NULL,
	`last_seq` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
INSERT OR IGNORE INTO `receipt_counters` (`prefix`, `last_seq`)
SELECT
	substr(`receipt_number`, 1, 9) AS `prefix`,
	MAX(CAST(substr(`receipt_number`, 10) AS integer)) AS `last_seq`
FROM `transactions`
WHERE `receipt_number` GLOB 'ZKT-[0-9][0-9][0-9][0-9]-[0-9]*'
GROUP BY substr(`receipt_number`, 1, 9);
--> statement-breakpoint
ALTER TABLE `transactions` ADD `deleted_at` text;--> statement-breakpoint
ALTER TABLE `transactions` ADD `deleted_by` integer REFERENCES users(id);--> statement-breakpoint
CREATE UNIQUE INDEX `zakat_settings_hijri_year_unique` ON `zakat_settings` (`hijri_year`);
