-- KHUSUS PENGEMBANGAN LOKAL — JANGAN JALANKAN KE DATABASE PRODUKSI!
-- File ini tidak lagi menyimpan kredensial/hash password tetap.
-- Untuk membuat akun admin lokal secara aman, jalankan:
--   npm run db:seed:local:admin

INSERT OR IGNORE INTO zakat_settings (id, hijri_year, money_per_muzakki, rice_per_muzakki)
VALUES (1, '1447 H', 50000, 3.5);
