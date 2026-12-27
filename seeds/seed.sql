-- Seed data awal pengaturan Zakat untuk Sistem Manajemen ZIS MJHR.
--
-- PENTING: File ini TIDAK memuat kredensial superadmin agar tidak ada
-- password atau hash default di dalam repositori.
-- Untuk membuat akun superadmin awal (Irmashid) di produksi:
--   1. Jalankan `node scripts/hash-password.mjs` dan masukkan password kuat (minimal 12 karakter)
--      melalui stdin (sesuai panduan di README.md) agar password tidak tercatat di riwayat shell.
--   2. Jalankan SQL berikut ke D1 remote (ganti <PASSWORD_HASH>):
--      INSERT INTO users (username, password_hash, full_name, role)
--      VALUES ('Irmashid', '<PASSWORD_HASH>', 'IRMASHID', 'superadmin');

INSERT OR IGNORE INTO zakat_settings (id, hijri_year, money_per_muzakki, rice_per_muzakki)
VALUES (1, '1447 H', 50000, 3.5);
