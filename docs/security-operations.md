# Panduan Operasi Keamanan

Catatan konfigurasi di luar kode sumber (Cloudflare WAF, rate limit edge, cache rules, dan rencana lanjutan) yang perlu diaktifkan dan dicek saat setup produksi. Untuk kontrol keamanan di dalam kode (auth, sesi, step-up, CSRF, RBAC, dan audit log), cek [docs/architecture.md](./architecture.md).

> **Catatan:** dokumen ini ditujukan bagi relawan IT atau pengelola teknis. Pengurus masjid non-teknis tidak wajib mengatur seluruh poin WAF, Cache Rules, atau roadmap di bawah pada hari pertama agar aplikasi dapat berjalan. Langkah dashboard Cloudflare juga berada di luar repo, sehingga status aktifnya tidak bisa diverifikasi langsung dari kode.

## 1. Rate Limiting Login di Edge

Aplikasi sudah punya rate limit atomik di D1 (per `IP + username`, per `IP`, dan global per `username`). Supaya banjir request paralel tidak bikin lonjakan CPU atau write D1 sebelum menyentuh Worker, tambahkan aturan di Cloudflare Dashboard -> Security -> WAF -> Rate limiting rules *(umumnya memerlukan **custom domain** di zona Cloudflare, tidak tersedia penuh pada subdomain bawaan `*.pages.dev`)*:

- Rule batas login per IP:
  - Expression: `(http.request.method eq "POST" and http.request.uri.path eq "/api/auth/login")`
  - Characteristic: `IP`
  - Threshold: misalnya 15 request per 1 menit
  - Action: `Block` (atau `Managed Challenge`) selama 10 menit
- Cloudflare Turnstile (lanjutan): aktifkan challenge Turnstile di form login setelah ambang kegagalan tertentu untuk menahan brute force terdistribusi lintas IP tanpa mengunci user sah.
- Sumber IP tepercaya: pastikan deployment cuma bisa diakses lewat edge Cloudflare supaya header `CF-Connecting-IP` selalu di-overwrite oleh Cloudflare. Jangan teruskan atau mengandalkan `X-Forwarded-For` dari klien.

## 2. Rate Limiting dan Cache Endpoint Publik / OG

Aktifkan aturan berikut di Cloudflare Dashboard supaya kuota D1 dan CPU Worker tetap aman *(aturan WAF, Rate Limiting, dan Cache Rules di zona umumnya memerlukan **custom domain**)*:

- `GET /api/public/dashboard`:
  - Rate limit: misalnya 60 request per menit per IP (aksi `Block` atau `Managed Challenge`).
  - Cache rule: ikuti header `Cache-Control: public, max-age=30, s-maxage=30` dan normalisasi query string (izinkan cuma `periode`/`hijriYear`, `page`, dan `pageSize`).
- `GET /api/og-ringkasan`:
  - Rate limit: misalnya 10 request per menit per IP (render PNG lewat Satori/workers-og lumayan berat).
  - Cache rule: TTL 600 detik, dan cache cuma query `periode` yang valid.
- `GET /ringkasan`:
  - Cache rule: normalisasi query supaya parameter acak tidak membentuk varian cache tanpa batas.
- Variabel `APP_ORIGIN` dan konfigurasi produksi:
  - Biarkan `database_id` dan `APP_ORIGIN` di `wrangler.toml.example` tetap berisi placeholder; file `wrangler.toml` lokal (hasil salinan dari template) sudah diabaikan lewat `.gitignore` dan hanya dipakai untuk perintah CLI lokal/remote.
  - Atur `APP_ENV=production`, `APP_ORIGIN=https://<domain-asli>` (wajib HTTPS, tanpa tanda `/` di akhir; atau `https://<nama-proyek>.pages.dev` jika belum memakai custom domain), secret `JWT_SECRET`, binding D1 `DB`, **Compatibility date** (`2026-12-01`), serta flag `nodejs_compat` langsung di dashboard Cloudflare Pages untuk Production (dan Preview bila dipakai).
  - Jangan pernah mengatur `APP_ENV=development` di produksi.

## 3. Rencana MFA untuk Superadmin

Saat ini aksi berisiko tinggi (manajemen user, perubahan pengaturan zakat, dan edit/hapus transaksi) sudah dilindungi step-up re-authentication berbasis password (`POST /api/auth/step-up`, JWT `X-Step-Up-Token` berumur 5 menit di memori) dengan rate limit atomik 5 kegagalan per 15 menit per akun.

Rencana pengembangan lanjutan (belum diimplementasikan di kode):

- Enrollment dan verifikasi TOTP (RFC 6238) atau WebAuthn / Passkey khusus akun `superadmin`.
- Simpan secret TOTP terenkripsi di database memakai key terpisah dari secret Worker (jangan pakai `JWT_SECRET`).
- Recovery codes sekali pakai disimpan dalam bentuk hash.
- Terapkan MFA pada alur login dan/atau step-up untuk akun `superadmin`.

## 4. Privasi Font dan Rantai Pasok

- Font sistem & CSP: `index.html` kini memakai font sistem lokal tanpa request pihak ketiga ke Google Fonts, dan izin `https://fonts.googleapis.com` serta `https://fonts.gstatic.com` telah dihapus dari CSP di `shared/securityHeaders.ts` dan `public/_headers`.
- Paket `xlsx` dari CDN vendor: `package.json` menarik `xlsx@0.20.3` dari `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`. Integritas tarball sudah dicek lewat SHA-512 di `package-lock.json`; kalau nanti mau menghilangkan ketergantungan pada CDN eksternal, pertimbangkan mirror atau internal registry.
- GitHub Actions pinning: `.github/workflows/ci.yml` sudah membatasi `permissions: contents: read`, menjalankan `npm audit --omit=dev --audit-level=high`, dan dilengkapi `.github/dependabot.yml`. Saat update CI berikutnya, pin `actions/checkout` dan `actions/setup-node` ke commit SHA penuh resmi.