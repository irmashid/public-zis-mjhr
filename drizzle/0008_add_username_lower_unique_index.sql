-- Migrasi Tahap 8: Pastikan keunikan username bersifat case-insensitive di level database
-- agar konsisten dengan pencarian login dan normalisasi kunci rate-limit.
CREATE UNIQUE INDEX `users_username_lower_unique` ON `users` (lower(`username`));
