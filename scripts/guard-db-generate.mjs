/**
 * Pengaman lintas platform agar `drizzle-kit generate` tidak dijalankan
 * langsung dan menimpa nomor migrasi manual 0007+.
 */
console.error(
  [
    'PERINGATAN: Perintah `npm run db:generate` dinonaktifkan sementara.',
    'Migrasi 0007 ke atas (drizzle/0007..0012+) dikelola secara manual di luar drizzle-kit',
    'karena drizzle/meta/_journal.json hanya mencatat 0000..0006.',
    '',
    'Untuk menambah migrasi baru:',
    '1. Buat file SQL baru dengan nomor urut berikutnya, misalnya: drizzle/0013_deskripsi.sql',
    '2. Perbarui src/db/schema.ts agar tetap selaras.',
    '3. Jalankan `npm test` untuk memverifikasi keselarasan skema dan urutan migrasi.',
    '4. Terapkan ke D1 lokal: `npm run db:migrate:local`.',
    '',
    'Jika benar-benar ingin menjalankan drizzle-kit secara sadar, panggil `npx drizzle-kit generate`',
    'dan tinjau file output secara manual agar tidak menimpa migrasi 0007+.',
  ].join('\n')
);
process.exit(1);
