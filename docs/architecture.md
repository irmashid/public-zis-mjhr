# Arsitektur Sistem

Catatan teknis untuk pengembangan dan pemeliharaan aplikasi. Untuk pengurus masjid non-teknis maupun panduan setup lokal dan deploy, cukup ikuti [README.md](../README.md). Untuk konfigurasi tambahan di luar repo (WAF, rate limit edge, Turnstile, dan rencana lanjutan), cek [docs/security-operations.md](./security-operations.md).

> **Catatan:** dokumen ini ditujukan bagi developer atau relawan IT yang memelihara kode, skema database, dan perilaku keamanan aplikasi.

## 1. Autentikasi, Sesi, dan Step-Up

Auth memakai cookie `HttpOnly` yang dipasangkan dengan tabel `sessions` di D1.

```mermaid
sequenceDiagram
    participant C as Browser / SPA
    participant API as Hono API (/api/*)
    participant D1 as Cloudflare D1

    C->>API: POST /api/auth/login (Origin + Sec-Fetch-Site)
    API->>D1: Reservasi login_attempts (IP+user, IP, global user)
    API->>API: Verifikasi PBKDF2-SHA256 (100k iterasi, constant-time)
    API->>D1: Release key sukses & insert sessions
    API-->>C: Set-Cookie (__Host-zis_session / zis_session)
    C->>API: Request privat (cookie)
    API->>D1: Cek sessions (revoked_at, expires_at, idle 10 mnt) & users.token_version
    C->>API: Aksi sensitif (tanpa/expired X-Step-Up-Token)
    API-->>C: 403 { code: "STEP_UP_REQUIRED" }
    C->>API: POST /api/auth/step-up (password)
    API-->>C: { stepUpToken, expiresIn: 300 } (memori saja)
    C->>API: Ulangi request dengan X-Step-Up-Token
```

Beberapa hal yang perlu dijaga:

- Nama cookie: `__Host-zis_session` di produksi (`Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`), dan `zis_session` di lokal HTTP (`APP_ENV=development`).
- Umur sesi: `SESSION_MAX_AGE_SECONDS = 86400` (24 jam) dengan idle timeout `SESSION_IDLE_TIMEOUT_SECONDS = 600` (10 menit). Update `last_seen_at` di-throttle minimal tiap 60 detik supaya tidak boros write D1.
- Pencabutan sesi (`token_version`): disimpan per baris di tabel `users`. Ganti password maupun perubahan role (`PATCH /api/users/:id/role`) menaikkan `token_version` akun target dan mencabut semua baris `sessions` aktif miliknya di dalam satu `db.batch()` atomik (saat ganti password, perangkat yang sedang melakukan rotasi langsung diterbitkan cookie baru). Akun lain tidak kena. Salah memasukkan password konfirmasi saat ganti/rotasi password mengembalikan `403` (bukan `401`) agar pengguna tetap di layar form.
- Step-up auth: manajemen user, ubah pengaturan zakat, dan edit/hapus transaksi butuh header `X-Step-Up-Token` (JWT HS256 berumur 300 detik dengan `purpose: "step_up"`, terikat ke `sub`, `sid`, dan `tv`). Token cuma disimpan di memori (`src/lib/api.ts`), tidak masuk `localStorage` atau `sessionStorage`. Endpoint step-up juga dilindungi rate limit atomik 5 kegagalan per 15 menit per akun.
- Rate limit & password: reservasi di `login_attempts` (per `IP + username`, per `IP`, dan global per `username`) sengaja dijalankan sebelum query user dan verifikasi PBKDF2 supaya banjir request paralel tidak bikin lonjakan CPU di Workers. Saat username tidak ditemukan, `server/routes/auth.ts` tetap menjalankan `verifyPassword` terhadap `DUMMY_PASSWORD_HASH` untuk membantu mencegah *user enumeration* lewat waktu respons. IP klien hanya membaca header `CF-Connecting-IP` (mengabaikan `X-Forwarded-For` dari klien). Password minimal 12 karakter (`LIMITS.passwordMinLength`), di-hash dengan PBKDF2-SHA256 tepat `100.000` iterasi (batas Web Crypto Workers).
- CSRF: `server/middleware/csrf.ts` memeriksa semua method mutasi (`POST`, `PUT`, `PATCH`, `DELETE`), termasuk `application/json`. Kalau `Origin` dan `Sec-Fetch-Site` sama-sama kosong, request langsung ditolak (*fail-closed*).
- Audit log: tabel `audit_logs` *append-only* (`GET /api/audit-logs`, khusus `superadmin`). Key sensitif seperti `password`, `token`, `cookie`, dan `secret` disaring sebelum diserialisasi ke JSON.

## 2. RBAC dan Mode Demo

Cek hak akses jalan di dua lapis, UI dan middleware backend:

- `superadmin` (`authMiddleware`, `denyDemo`, `requireSuperadmin`, plus `requireStepUp` untuk mutasi sensitif): akses penuh.
- `petugas` (`authMiddleware`, `denyDemo`): bisa baca dashboard, riwayat, settings, dan bikin transaksi baru. Ditolak (`403`) untuk `GET /api/users`, edit/hapus transaksi, mutasi user, mutasi settings, dan audit logs.
- `demo` (`authMiddleware`, `denyDemo`): ditolak `403` di seluruh endpoint data asli. Cuma boleh akses `/api/auth/*` dan `/api/prayer-times`.

Soal mode demo dan akun terlindungi:

- Akun `demo` tetap login lewat D1 untuk cek kredensial. Setelah masuk, `src/lib/api.ts` membelokkan semua request data ke `src/lib/demoStore.ts` (di-lazy load biar tidak membebani bundle awal) pakai data simulasi di memori browser.
- `AppShell` dan `/ringkasan?mode=demo` memasang banner persisten supaya kelihatan jelas bedanya data simulasi dan data asli.
- Akun di `PROTECTED_USERNAMES` (bawaan repo instalasi MJHR: `administrator` dan `irmashid`) tidak bisa dihapus, diubah role-nya, atau diubah username-nya lewat backend. Ganti password cuma boleh dilakukan pemilik akun sendiri lewat verifikasi password lama. Masjid atau organisasi lain dapat menyesuaikan daftar ini di `shared/constants.ts`.

## 3. Migrasi Drizzle dan D1

Catatan: `drizzle/meta/_journal.json` berhenti di `0006_add_idempotency_key`. File `0007_*` ke atas dikelola manual sebagai file SQL langsung di `drizzle/` (perintah `npm run db:generate` diberi pengaman agar tidak menimpa nomor migrasi `0007+`). Keselarasan migrasi dengan `src/db/schema.ts` dan ketiadaan duplikasi nomor dicek otomatis oleh `tests/schemaMigrations.test.ts`.

Daftar migrasi saat ini:

- `0000` - `0006` (terdaftar di `_journal.json`): skema awal, `login_attempts`, `receipt_counters`, indeks, `token_version`, `transaction_audits`, dan `idempotency_key`.
- `0007_add_check_constraints.sql` (manual): CHECK constraint domain (role, tipe zakat, nilai non-negatif).
- `0008_add_username_lower_unique_index.sql` (manual): unique index `users_username_lower_unique` (case-insensitive).
- `0009_add_sessions.sql` (manual): tabel `sessions` untuk validasi server-side dan idle timeout.
- `0010_add_audit_logs.sql` (manual): tabel `audit_logs` *append-only*.
- `0011_scope_idempotency.sql` (manual): unique index parsial `idempotency_key` per `officer_id` khusus transaksi aktif (`deleted_at IS NULL`).
- `0012_audit_logs_append_only.sql` (manual): trigger SQLite `trg_audit_logs_no_update` dan `trg_audit_logs_no_delete` yang menolak DELETE dan UPDATE kecuali pengecualian sempit `actor_id` -> `NULL` akibat `ON DELETE SET NULL`.

Kalau mau tambah migrasi baru:

1. Perbarui `src/db/schema.ts` dulu biar tipe TypeScript tetap sinkron.
2. Jangan utak-atik migrasi lama (`0000` - `0012`). Tambah file SQL baru berurutan di `drizzle/`, misalnya `0013_<deskripsi>.sql`.
3. Jalankan `npm test` (memverifikasi urutan & skema SQLite nyata di `tests/schemaMigrations.test.ts`) dan uji lokal lewat `npm run db:migrate:local` sebelum menjalankan `npm run db:migrate:remote`. Pada database produksi yang sudah berisi data, biasakan melakukan backup/export D1 terlebih dahulu.
4. Wrangler membaca `migrations_dir = "drizzle"` dari `wrangler.toml` lokal (hasil salinan dari template `wrangler.toml.example` yang diabaikan lewat `.gitignore` dan tidak di-commit ke repositori). Karena itu, konfigurasi produksi — binding D1 `DB`, **Compatibility date** (`2026-12-01`), flag `nodejs_compat`, `APP_ENV`, `APP_ORIGIN`, dan secret `JWT_SECRET` — wajib diatur langsung di dashboard Cloudflare Pages.

## 4. Aturan Domain Zakat

Konstanta dan kalkulasi dibagi bareng:

- `shared/constants.ts`: data organisasi, default tarif, dan `LIMITS` (`maxMuzakkiCount: 15`, `maxMoneyAmount: 1_000_000_000`, `minRicePerMuzakki: 0.5`, `maxRicePerMuzakki: 10`, `passwordMinLength: 12`, `usernameMinLength: 3`, `usernameMaxLength: 32`, `maxNameLength: 100`).
- `shared/calculate.ts`: fungsi murni `calculateTransaction` yang dipakai frontend, backend, dan `demoStore`. Server selalu hitung ulang nominal dan tidak percaya hasil hitungan klien.

Perhitungan per jenis zakat:

- `uang`: `muzakkiCount * moneyPerMuzakki + infaqAmount`.
- `beras`: `muzakkiCount * ricePerMuzakki` (liter, dibulatkan 2 desimal). Kalau `infaqAmount === 0`, `amountPaid` dipaksa `0`.
- `mal`: nominal zakat manual (`> 0`) + `infaqAmount`.

Aturan transaksi, ekspor, cetak, dan header keamanan:

- Tarif prospektif & stale rate: perubahan pengaturan zakat cuma berlaku buat transaksi baru. `POST /api/transactions` menerima field opsional `hijriYear`, `expectedMoneyPerMuzakki`, dan `expectedRicePerMuzakki`, lalu mengembalikan `409` kalau tarif keburu berubah saat form masih dibuka. Pada `PUT /api/transactions/:id`, perhitungan memakai tarif sesuai `hijri_year` transaksi tersebut.
- Nomor kwitansi & idempotensi: nomor `ZKT-<tahun4digit>-<4digit>` dialokasikan lewat `INSERT ... ON CONFLICT(prefix) DO UPDATE` di `receipt_counters` di dalam `db.batch()` yang sama dengan insert `transactions` dan `transaction_muzakkis`, sehingga bentrok `idempotency_key` atau kegagalan insert ikut me-rollback kenaikan counter (tanpa gap). Cek `idempotency_key` (per `officer_id`, transaksi aktif saja) tetap dijalankan sebelum batch sebagai *fast path*.
- Soft delete & audit: `DELETE /api/transactions/:id` cuma mengisi `deleted_at` dan `deleted_by`, sekaligus menulis snapshot `before_json` ke `transaction_audits` dalam satu `db.batch()`.
- Pagination & ekspor: ringkasan transaksi terbaru di `Dashboard` menampilkan 6 baris/halaman, sedangkan `Riwayat Transaksi` dan default `/api/transactions` memakai 10 baris/halaman (maks 50). Ekspor Excel (`.xlsx`, SheetJS di-dynamic import) menerapkan sanitasi *formula injection* (`sanitizeSpreadsheetCell`) pada seluruh kolom bertipe string, dan bersama ekspor PDF A4 Portrait dibatasi 5.000 baris (`truncated: true` kalau lewat batas supaya tidak kepotong diam-diam). Dashboard publik `/ringkasan` dan `GET /api/public/dashboard` dibatasi maks 20 halaman, tanpa `id` internal, nama petugas, atau jam transaksi (cuma tanggal WIB dan `rowKey` opaque), dengan nomor kwitansi disensor (`ZKT-1448-****`).
- Ukuran cetak: kwitansi pakai A5 Landscape (210mm x 148.5mm, margin 8mm, daftar muzakki 3 kolom tanpa truncate). Laporan rekap pakai A4 Portrait (margin 20mm).
- Security headers: `public/_headers` (aset statis) dan `shared/securityHeaders.ts` (respons Functions/API/SSR) wajib identik, dicek oleh `tests/securityHeaders.test.ts`. Pengecualian khusus diterapkan di `functions/api/og-ringkasan.ts` (lihat Bagian 5) agar gambar pratinjau dapat dimuat lintas origin oleh WhatsApp dan media sosial.

## 5. Gambar OG Dinamis (`/api/og-ringkasan`)

Endpoint `functions/api/og-ringkasan.ts` mengambil angka ringkasan langsung dari D1 (`getDashboardSummary`) dan merender kartu PNG `1200x630` menggunakan `workers-og` (`^0.0.27`). Beberapa batasan runtime yang wajib dijaga saat mengubah desain atau kodenya:

- Aturan `display: flex`: seluruh tag `<div>` pada template HTML `workers-og` wajib menyertakan `display: flex` (atau `display: none`) secara eksplisit. Tag `<div>` tanpa properti tersebut yang dianggap memiliki lebih dari satu child node akan memicu error `Expected <div> to have explicit "display: flex" or "display: none" if it has more than one child node`.
- Buffering respons (`arrayBuffer()`): `new ImageResponse(...)` merender PNG secara *streaming*. Body wajib di-buffer terlebih dahulu menggunakan `await response.arrayBuffer()` di dalam blok `try/catch` lengkap dengan pengecekan `!response.ok` dan `pngBuffer.byteLength === 0`, lalu mengisi header `Content-Length` dari `pngBuffer.byteLength`. Tanpa langkah ini, kegagalan render dapat lolos sebagai `HTTP 200 OK` kosong (`0 bytes`) dan fallback redirect `302` ke `ORGANIZATION.logoPath` tidak pernah terpanggil.
- Sanitasi teks tanpa entity HTML: `workers-og` menampilkan entity HTML (seperti `&#39;` dan `&amp;`) secara literal. Gunakan `sanitizeOgText` (membuang delimiter `<` dan `>`) alih-alih `escapeHtml` supaya tanda kutip dan `&` tampil normal.
- Pengecualian header CORP: setelah memanggil `applySecurityHeaders(headers)`, timpa `Cross-Origin-Resource-Policy` menjadi `cross-origin` (baik pada cabang `GET` maupun `HEAD`) agar pratinjau tautan tidak terblokir di klien lintas domain.
- Perilaku cache: respons mengirim `Cache-Control: public, max-age=600, s-maxage=600` (10 menit) dan menggunakan Cloudflare Cache API bila tersedia (selain `*.pages.dev`). Pratinjau WhatsApp menyimpan *cache* per URL persis — untuk memaksa pengambilan gambar terbaru tanpa menunggu lama, tambahkan query ringan seperti `&v=2` pada tautan `/ringkasan` (karena `functions/ringkasan.ts` hanya membaca parameter `periode`).