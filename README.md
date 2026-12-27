<div align="center">

<img src="./docs/assets/hero-banner.svg" alt="Sistem Manajemen ZIS Masjid Jami' Hidayaturrahmah" width="100%" />

<br />
<br />

<img src="./public/logo-dkm.png" alt="Logo DKM Masjid Jami' Hidayaturrahmah" width="88" />

<br />

**Aplikasi operasional penerimaan Zakat Fitrah (Uang & Beras), Zakat Mal, dan Infaq**  
*Cepat di meja panitia • Akurat untuk audit • Gratis dalam kuota Cloudflare Free Tier*

<br />

<p>
  <img src="https://img.shields.io/badge/React-19-0F5132?style=flat-square&logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-0F5132?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript Strict" />
  <img src="https://img.shields.io/badge/Vite-8-0B3D26?style=flat-square&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-0B3D26?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Hono-v5-9A7428?style=flat-square&logo=hono&logoColor=white" alt="Hono" />
  <img src="https://img.shields.io/badge/Cloudflare_Pages_%26_D1-Free_Tier-F38020?style=flat-square&logo=cloudflare&logoColor=white" alt="Cloudflare Pages and D1" />
  <img src="https://img.shields.io/badge/Drizzle_ORM-SQLite-141A17?style=flat-square&logo=drizzle&logoColor=white" alt="Drizzle ORM" />
  <img src="https://img.shields.io/badge/Zod-Validated-141A17?style=flat-square&logo=zod&logoColor=white" alt="Zod" />
  <a href="https://github.com/irmashid/zis-mjhr/actions/workflows/ci.yml"><img src="https://github.com/irmashid/zis-mjhr/actions/workflows/ci.yml/badge.svg?style=flat-square" alt="CI Status" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-9A7428?style=flat-square" alt="MIT License" /></a>
</p>

<p>
  <a href="#-tampilan-aplikasi">Tampilan</a> •
  <a href="#-fitur-utama">Fitur</a> •
  <a href="#-peran-pengguna--hak-akses">Peran &amp; RBAC</a> •
  <a href="#-arsitektur-sistem">Arsitektur</a> •
  <a href="#-setup-lokal">Setup Lokal</a> •
  <a href="#-panduan-deploy-cloudflare-pages">Deploy</a> •
  <a href="#-catatan-operasional">Operasional</a> •
  <a href="#-alur-kerja-perubahan">Alur Kerja</a>
</p>

</div>

<img src="./docs/assets/divider.svg" alt="" width="100%" />

## 📸 Tampilan Aplikasi

> Seluruh tangkapan layar berikut diambil menggunakan **Mode Demo** dengan data simulasi terpisah. Klik gambar untuk melihat tampilan resolusi penuh.

<table width="100%">
  <tr>
    <td>
      <h3>01. Halaman Login &nbsp;<img src="https://img.shields.io/badge/AUTH-0F5132?style=flat-square" alt="Auth" align="absmiddle" /></h3>
      <p align="center">
        <a href="./docs/assets/screenshots/login-page.png">
          <img src="./docs/assets/screenshots/login-page.png" alt="Halaman Login Sistem Manajemen ZIS MJHR" width="100%" />
        </a>
      </p>
      <ul>
        <li>Desain terpusat di atas latar wallpaper dengan overlay gelap dan identitas resmi Masjid Jami' Hidayaturrahmah.</li>
        <li>Input Username dan Password lengkap dengan toggle lihat/sembunyikan password, validasi form, serta keterangan menghubungi <strong>Administrator</strong> untuk pembuatan akun baru.</li>
        <li>Footer hak cipta panitia pengelola ZIS dan pengembang IRMASHID.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td>
      <h3>02. Konfirmasi Login &amp; Peran Pengguna &nbsp;<img src="https://img.shields.io/badge/ROLE_POPUP-0F5132?style=flat-square" alt="Role Popup" align="absmiddle" /></h3>
      <p align="center">
        <a href="./docs/assets/screenshots/login-successful.png">
          <img src="./docs/assets/screenshots/login-successful.png" alt="Modal Konfirmasi Login Berhasil dan Peran Pengguna" width="100%" />
        </a>
      </p>
      <ul>
        <li>Pop-up konfirmasi otomatis setelah autentikasi berhasil yang menampilkan peran aktif (<code>Administrator</code>, <code>Petugas</code>, atau <code>Demo</code>), nama lengkap, dan username akun.</li>
        <li>Pada akun <code>Demo</code>, ditampilkan pemberitahuan isolasi bahwa seluruh menu hanya mensimulasikan tampilan menggunakan data terpisah di perangkat pengguna tanpa mengakses atau mengubah data asli masjid.</li>
        <li>Tombol <code>Lanjut ke Dashboard</code> untuk langsung masuk ke ruang kerja sesuai hak akses.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td>
      <h3>03. Dashboard Pelayanan ZIS — KPI, Grafik &amp; Transaksi Terbaru &nbsp;<img src="https://img.shields.io/badge/MONITORING-0B3D26?style=flat-square" alt="Monitoring" align="absmiddle" /></h3>
      <p align="center">
        <a href="./docs/assets/screenshots/dashboard-page.png">
          <img src="./docs/assets/screenshots/dashboard-page.png" alt="Dashboard Pelayanan ZIS — KPI, Grafik 7 Hari, Komposisi Rasio, dan Transaksi Terbaru" width="100%" />
        </a>
      </p>
      <ul>
        <li>Sidebar navigasi (<code>Operasional ZIS</code>, <code>Tata Kelola &amp; Master</code>, <code>Transparansi Publik</code>) lengkap dengan ringkasan <strong>Parameter Sistem</strong>, header periode aktif, tanggal ganda Masehi/Hijriah, hitung mundur jadwal sholat WIB, profil akun, serta banner peringatan kuning saat Mode Demo aktif.</li>
        <li>Lima kartu KPI per periode: <strong>Total Saldo Masuk</strong> (dilengkapi tombol ikon <strong>Info (<code>i</code>)</strong> untuk rincian komposisi rupiah Zakat Fitrah Uang, Zakat Mal, dan Infaq serta persentase perbandingan terhadap periode lalu), <code>Zakat Fitrah Uang</code>, <code>Zakat Fitrah Beras</code>, <code>Zakat Mal</code>, dan <code>Total Infaq</code>, beserta filter periode, tombol <code>Bagikan Ringkasan</code>, dan <code>+ Catat Zakat Baru</code>.</li>
        <li>Grafik batang <strong>Tren Penerimaan 7 Hari Terakhir</strong> (legenda <code>Zakat Uang</code>, <code>Zakat Mal</code>, <code>Infaq</code>), panel <strong>Komposisi &amp; Rasio Periode</strong> (alokasi saldo rupiah &amp; indikator operasional), serta tabel <strong>Transaksi Terbaru</strong> (6 baris per halaman dengan paginasi server dan tautan <code>Lihat Semua</code>).</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td>
      <h3>04. Menu Pintasan / Command Palette &nbsp;<img src="https://img.shields.io/badge/PRODUCTIVITY-0F5132?style=flat-square" alt="Productivity" align="absmiddle" /></h3>
      <p align="center">
        <a href="./docs/assets/screenshots/shortcut-menu.png">
          <img src="./docs/assets/screenshots/shortcut-menu.png" alt="Menu Pintasan Command Palette dengan Pintasan Keyboard Ctrl+K" width="100%" />
        </a>
      </p>
      <ul>
        <li>Akses cepat melalui tombol pencarian di header atau pintasan keyboard <code>Ctrl+K</code> / <code>/</code> untuk navigasi instan antar halaman tanpa mengklik sidebar.</li>
        <li>Menyediakan <strong>Aksi Cepat</strong> untuk langsung membuka formulir catat zakat (<code>Catat Zakat Fitrah Uang</code>, <code>Catat Zakat Fitrah Beras</code>, dan lainnya) serta pencarian langsung nomor kwitansi maupun nama muzakki.</li>
        <li>Mendukung navigasi penuh lewat keyboard (tombol panah, <code>Enter</code>, dan <code>Esc</code>).</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td>
      <h3>05. Catat Transaksi Zakat &nbsp;<img src="https://img.shields.io/badge/TRANSAKSI-0F5132?style=flat-square" alt="Transaksi" align="absmiddle" /></h3>
      <p align="center">
        <a href="./docs/assets/screenshots/transaction-recording-page.png">
          <img src="./docs/assets/screenshots/transaction-recording-page.png" alt="Formulir Catat Transaksi Zakat dan Panel Ringkasan Pembayaran" width="100%" />
        </a>
      </p>
      <ul>
        <li><strong>Header dokumen &amp; jenis zakat:</strong> menampilkan periode operasional aktif, jenis dokumen (<code>Kwitansi ZIS (Baru)</code>), penomoran kwitansi otomatis (<code>ZKT-XXXX-XXXX</code>), nama petugas penerima otomatis, serta tab pilihan 3 jenis zakat (<code>Zakat Fitrah Uang</code>, <code>Zakat Fitrah Beras</code>, <code>Zakat Mal</code>).</li>
        <li><strong>Kalkulasi otomatis &amp; tombol cepat:</strong> input <code>Jumlah Muzakki (Jiwa)</code> (1–15) yang langsung menghitung <code>Nominal Zakat</code> beserta rincian pengaliannya (mis. <code>3 &times; Rp 50.000</code>), input <code>Infaq / Shodaqoh (Rp)</code> dengan tombol pintas (<code>+10rb</code>, <code>+20rb</code>, <code>+50rb</code>, <code>+100rb</code>), serta tombol bersihkan (<code>&times;</code>) pada kolom input.</li>
        <li><strong>Panel pembayaran &amp; kembalian real-time:</strong> menampilkan <code>Total Zakat &amp; Infaq</code>, input <code>Uang Yang Dibayarkan (Rp)</code> lengkap dengan tombol pintas (<code>Uang Pas</code>, <code>+50rb</code>, <code>+100rb</code>, <code>+200rb</code>), serta kalkulasi <code>Kembalian</code> secara instan.</li>
        <li><strong>Tabel dinamis <code>Daftar Nama Muzakki</code>:</strong> pengingat penulisan nama lengkap tanpa &ldquo;bin/binti&rdquo;, baris input nama otomatis sesuai jumlah jiwa dengan dukungan tombol <code>Enter</code> untuk pindah ke baris berikutnya, tombol hapus isian (<code>&times;</code>), dan indikator validasi <code>Lengkap</code> di setiap baris.</li>
        <li><strong>Indikator kesiapan cetak:</strong> bilah footer form menampilkan ringkasan total dan status kesiapan (<code>Siap disimpan &amp; dicetak</code>) yang otomatis mengaktifkan tombol <code>Simpan &amp; Cetak Kwitansi</code> setelah seluruh kolom valid.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td>
      <h3>06. Cetak Kwitansi Resmi (A5 Landscape) &nbsp;<img src="https://img.shields.io/badge/A5_LANDSCAPE-9A7428?style=flat-square" alt="A5 Landscape" align="absmiddle" /></h3>
      <p align="center">
        <a href="./docs/assets/screenshots/receipt.png">
          <img src="./docs/assets/screenshots/receipt.png" alt="Contoh Kwitansi Resmi A5 Landscape" width="100%" />
        </a>
      </p>
      <ul>
        <li>Format cetak <strong>A5 Landscape (210 &times; 148,5 mm)</strong> monokrom hemat tinta dengan kop resmi, logo monokrom, garis pembatas tegas, dan nomor kwitansi unik.</li>
        <li>Menampilkan tanggal transaksi, Tahun Hijriah, jenis zakat, jumlah muzakki, serta daftar nama muzakki (mendukung hingga 15 nama dalam tata letak 3 kolom tanpa pemotongan <code>truncate</code>).</li>
        <li>Rincian lengkap nominal zakat, infaq/sedekah, total dibayar, uang diterima, dan kembalian, ditutup dengan doa, akun Instagram resmi masjid &amp; IRMASHID, serta kolom tanda tangan otomatis nama petugas penerima.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td>
      <h3>07. Riwayat &amp; Mutasi Transaksi &nbsp;<img src="https://img.shields.io/badge/ARSIP-9A7428?style=flat-square" alt="Arsip" align="absmiddle" /></h3>
      <p align="center">
        <a href="./docs/assets/screenshots/transaction-history-page.png">
          <img src="./docs/assets/screenshots/transaction-history-page.png" alt="Halaman Riwayat Transaksi dengan Pencarian, Filter, dan Ekspor Data" width="100%" />
        </a>
      </p>
      <ul>
        <li>Kolom <code>Pencarian</code> (nomor kwitansi atau nama muzakki), dropdown filter <code>Tahun Hijriah</code> dan <code>Jenis Zakat</code>, tombol <code>Reset Filter</code>, serta tombol pintas <code>+ Catat Zakat Baru</code>.</li>
        <li>Tombol <code>Ekspor Excel (.xlsx)</code> (dengan sanitasi <em>formula injection</em>) dan <code>Rekap PDF (A4)</code> yang otomatis mengikuti hasil filter aktif.</li>
        <li>Tabel arsip menampilkan nomor kwitansi, badge jenis zakat berwarna, periode, jumlah jiwa, nominal zakat, infaq, petugas, waktu pencatatan, ringkasan total per halaman (10 baris/halaman), dan aksi <code>Detail &amp; Cetak</code>.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td>
      <h3>08. Ekspor Laporan PDF (A4 Portrait) &nbsp;<img src="https://img.shields.io/badge/LAPORAN_PDF-9A7428?style=flat-square" alt="Laporan PDF" align="absmiddle" /></h3>
      <p align="center">
        <a href="./docs/assets/screenshots/download-report-pdf.png">
          <img src="./docs/assets/screenshots/download-report-pdf.png" alt="Modal Data Penandatangan Laporan PDF pada Riwayat Transaksi" width="100%" />
        </a>
      </p>
      <ul>
        <li>Modal <strong>Data Penandatangan Laporan PDF</strong> untuk menyiapkan cetak <strong>Rekap PDF A4 Portrait</strong> berdasarkan filter aktif (dibatasi 5.000 baris dengan peringatan otomatis jika melebihi batas).</li>
        <li>Dilengkapi pengingat penulisan huruf besar/kecil dan gelar, kolom nama Ketua Panitia Zakat, Ketua IRMASHID, Ketua DKM, serta opsi tambahan kategori penerimaan lain.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td>
      <h3>09. Detail &amp; Edit Transaksi &nbsp;<img src="https://img.shields.io/badge/AUDIT_%26_EDIT-9A7428?style=flat-square" alt="Audit dan Edit" align="absmiddle" /></h3>
      <p align="center">
        <a href="./docs/assets/screenshots/transaction-edit-page.png">
          <img src="./docs/assets/screenshots/transaction-edit-page.png" alt="Halaman Detail Transaksi dan Modal Edit Transaksi dengan Validasi Real-Time" width="100%" />
        </a>
      </p>
      <ul>
        <li>Halaman detail menampilkan nomor kwitansi, waktu pencatatan, nama petugas, <code>Daftar Muzakki</code>, <code>Rincian Pembayaran</code>, serta tombol <code>Cetak Ulang Kwitansi</code>, <code>Edit</code>, dan <code>Hapus</code> (khusus <strong>Administrator</strong>; dijamin <em>soft delete</em> dan tercatat di audit log).</li>
        <li>Modal <strong>Edit Transaksi</strong> memungkinkan pembaruan infaq, uang dibayarkan, dan nama muzakki dengan kalkulasi tagihan serta validasi kurang bayar <em>real-time</em>.</li>
        <li>Tombol <code>Simpan Perubahan</code> otomatis dinonaktifkan selama nominal yang dibayarkan masih kurang dari total tagihan.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td>
      <h3>10. Ringkasan Publik (<code>/ringkasan</code>) &nbsp;<img src="https://img.shields.io/badge/TRANSPARANSI-0B3D26?style=flat-square" alt="Transparansi" align="absmiddle" /></h3>
      <p align="center">
        <a href="./docs/assets/screenshots/public-report-page.png">
          <img src="./docs/assets/screenshots/public-report-page.png" alt="Halaman Ringkasan Publik Read-Only dengan Sensor Privasi Nomor Kwitansi" width="100%" />
        </a>
      </p>
      <ul>
        <li>Tampilan transparansi publik <em>read-only</em> tanpa perlu login dengan label <code>Laporan Publik &bull; Hanya Baca</code>, responsif untuk layar desktop maupun mobile.</li>
        <li>Dilengkapi tombol <code>Salin Tautan</code> dan <code>Perbarui Data</code> manual, stempel waktu pembaruan, 5 kartu KPI, grafik tren 7 hari, serta panel <code>Komposisi &amp; Rasio Periode</code>.</li>
        <li>Menjaga privasi jamaah dengan menyensor nomor kwitansi (<code>ZKT-XXXX-****</code>) dan tidak menampilkan nama muzakki, nama petugas, maupun jam transaksi.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td>
      <h3>11. Manajemen User &amp; Hak Akses &nbsp;<img src="https://img.shields.io/badge/RBAC-0F5132?style=flat-square" alt="RBAC" align="absmiddle" /></h3>
      <p align="center">
        <a href="./docs/assets/screenshots/user-management-page.png">
          <img src="./docs/assets/screenshots/user-management-page.png" alt="Halaman Manajemen User dengan Pencarian, Filter Role, dan Pengelolaan Akun" width="100%" />
        </a>
      </p>
      <ul>
        <li>Pengelolaan akun panitia dengan tombol <code>+ Tambah Pengguna</code>, pencarian nama/username, filter dropdown berdasarkan <code>Role</code>, dan pengubahan peran langsung lewat dropdown di tabel (<code>Administrator</code>, <code>Petugas</code>, <code>Demo</code>).</li>
        <li>Kolom aksi menyediakan tombol <code>Detail</code>, <code>Edit</code> (wajib konfirmasi password aktor), dan <code>Hapus</code> (dengan dialog konfirmasi sebelum mengubah hak akses atau menghapus akun).</li>
        <li>Bagi peran <strong>Petugas</strong>, menu <strong>Manajemen User</strong> pada navigasi tampil dalam status terkunci dengan penegakan penuh di backend; akun superadmin terlindungi (<code>PROTECTED_USERNAMES</code> di <code>shared/constants.ts</code>, bawaan repo ini: <code>administrator</code> dan <code>irmashid</code>) serta Administrator terakhir turut dilindungi di backend.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td>
      <h3>12. Pengaturan Zakat &amp; Periode &nbsp;<img src="https://img.shields.io/badge/CONFIG-9A7428?style=flat-square" alt="Config" align="absmiddle" /></h3>
      <p align="center">
        <a href="./docs/assets/screenshots/zakat-settings-page.png">
          <img src="./docs/assets/screenshots/zakat-settings-page.png" alt="Halaman Pengaturan Zakat dan Tabel Riwayat Tahun Hijriah" width="100%" />
        </a>
      </p>
      <ul>
        <li>Khusus <strong>Administrator</strong> untuk menambahkan dan mengelola Tahun Hijriah serta nominal zakat fitrah (uang dan beras per jiwa, mendukung input desimal titik <code>.</code> maupun koma <code>,</code>, misal <code>3.5</code> atau <code>3,5</code>).</li>
        <li>Bersifat <strong>prospektif</strong>: perubahan tarif hanya berlaku untuk transaksi baru tanpa mengubah data transaksi yang sudah tersimpan.</li>
        <li>Tabel <strong>Riwayat Tahun Hijriah &amp; Nominal Zakat</strong> menandai periode berjalan dengan badge <code>Aktif</code>, tombol <code>Edit</code>, dan menonaktifkan tombol <code>Hapus</code> pada periode aktif.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td>
      <h3>13. Sesi Berakhir Otomatis &nbsp;<img src="https://img.shields.io/badge/SESSION_TIMEOUT-0F5132?style=flat-square" alt="Session Timeout" align="absmiddle" /></h3>
      <p align="center">
        <a href="./docs/assets/screenshots/login-session-expired.png">
          <img src="./docs/assets/screenshots/login-session-expired.png" alt="Halaman Login dengan Pemberitahuan Sesi Berakhir Otomatis" width="100%" />
        </a>
      </p>
      <ul>
        <li>Pengguna diarahkan kembali ke halaman Login dengan peringatan otomatis: <em>&ldquo;Sesi Anda berakhir otomatis karena tidak ada aktivitas selama 10 menit. Silakan masuk kembali.&rdquo;</em></li>
        <li>Form <code>Username</code>, <code>Password</code> (dengan toggle lihat/sembunyikan), dan tombol <code>Masuk</code> langsung siap digunakan untuk login ulang.</li>
      </ul>
    </td>
  </tr>
</table>

<img src="./docs/assets/divider.svg" alt="" width="100%" />

## ✨ Fitur Utama

<table width="100%">
  <tr>
    <td>
      <h3>🧮 Perhitungan Otomatis &amp; Validasi &nbsp;<img src="https://img.shields.io/badge/KALKULASI-0F5132?style=flat-square" alt="Kalkulasi" align="absmiddle" /></h3>
      <ul>
        <li>Mendukung <strong>Zakat Fitrah Uang</strong>, <strong>Zakat Fitrah Beras</strong> (input bayar otomatis terkunci saat infaq Rp0), dan <strong>Zakat Mal</strong> dengan hitung kembalian instan.</li>
        <li>Seluruh nominal divalidasi dan dihitung ulang di server lewat <code>shared/calculate.ts</code> agar konsisten dan bebas manipulasi klien.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td>
      <h3>🖨️ Kwitansi A5 &amp; Laporan PDF A4 &nbsp;<img src="https://img.shields.io/badge/PRINT_READY-9A7428?style=flat-square" alt="Print Ready" align="absmiddle" /></h3>
      <ul>
        <li>Cetak instan dan cetak ulang kwitansi resmi <strong>A5 Landscape</strong> (margin 8 mm, 3 kolom nama tanpa terpotong <code>truncate</code>).</li>
        <li>Ekspor laporan rekap stakeholder <strong>A4 Portrait</strong> dengan aturan <code>@page</code> terpisah agar ukuran kertas tidak saling menimpa.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td>
      <h3>⚡ Navigasi &amp; Produktivitas &nbsp;<img src="https://img.shields.io/badge/COMMAND_PALETTE-0F5132?style=flat-square" alt="Command Palette" align="absmiddle" /></h3>
      <ul>
        <li><strong>Menu Pintasan / Command Palette (<code>Ctrl+K</code> atau <code>/</code>):</strong> lompat cepat antar halaman, jalankan aksi cepat catat zakat, serta cari nomor kwitansi atau nama muzakki langsung dari keyboard.</li>
        <li><strong>Catatan Periode Operasional:</strong> <strong>Periode</strong> (mis. <code>1447 H</code>) adalah tahun operasional zakat yang diatur secara manual oleh <strong>Administrator</strong> pada menu Pengaturan Zakat (tidak otomatis berubah mengikuti tanggal Hijriah hari ini).</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td>
      <h3>🔐 Keamanan &amp; Integritas Audit &nbsp;<img src="https://img.shields.io/badge/SECURITY-0F5132?style=flat-square" alt="Security" align="absmiddle" /></h3>
      <ul>
        <li>Sesi server-side di D1 (<code>sessions</code>) dengan cookie <code>HttpOnly</code>, idle timeout 10 menit, masa berlaku maks 24 jam, hash <strong>PBKDF2-SHA256</strong> (100.000 iterasi, batas Web Crypto Cloudflare Workers), dan verifikasi constant-time.</li>
        <li>Login dan step-up dilindungi rate limit atomik berbasis D1 (<code>429</code>) sebelum verifikasi PBKDF2, serta audit log <em>append-only</em> (<code>audit_logs</code>).</li>
        <li>Aksi sensitif (manajemen user, pengaturan zakat, edit/hapus transaksi) mewajibkan <strong>step-up re-authentication</strong> (<code>X-Step-Up-Token</code>, berlaku 5 menit di memori) dan proteksi CSRF ketat (<em>fail-closed</em> untuk semua method tidak aman termasuk JSON).</li>
        <li>Header keamanan (CSP <code>script-src 'self'</code>, <code>object-src 'none'</code>, HSTS, <code>Permissions-Policy</code>, <code>COOP</code>, <code>CORP</code>, tanpa origin Google Fonts eksternal — menggunakan font sistem lokal) disinkronkan antara <code>public/_headers</code> dan <code>shared/securityHeaders.ts</code>.</li>
        <li>Nomor kwitansi atomik lewat <code>receipt_counters</code>, dukungan <code>idempotency_key</code> per petugas, <strong>soft delete</strong>, serta log audit <code>transaction_audits</code> (snapshot sebelum/sesudah) secara atomik dalam <code>db.batch()</code>.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td>
      <h3>📊 Dashboard &amp; Ringkasan Publik &nbsp;<img src="https://img.shields.io/badge/TRANSPARANSI-0B3D26?style=flat-square" alt="Transparansi" align="absmiddle" /></h3>
      <ul>
        <li>Kartu <strong>Total Saldo Masuk</strong> dilengkapi tombol ikon <strong>Info (<code>i</code>)</strong> untuk rincian komposisi rupiah (Zakat Fitrah Uang, Zakat Mal, dan Infaq), grafik tren 7 hari terakhir berbasis zona waktu <strong>WIB</strong> dengan agregasi SQL, panel <strong>Komposisi &amp; Rasio Periode</strong>, serta ringkasan 6 transaksi terbaru.</li>
        <li>Halaman publik <code>/ringkasan</code> (<em>read-only</em> dan responsif mobile) dengan kartu OG dinamis (<code>HTMLRewriter</code> + <code>workers-og</code>), cache API <code>s-maxage=30</code> (dan halaman HTML <code>s-maxage=300</code>), nomor kwitansi tersensor (<code>ZKT-XXXX-****</code>) tanpa menampilkan nama muzakki/petugas maupun jam transaksi (hanya tanggal WIB dan <code>rowKey</code> opaque), tombol <strong>Salin Tautan</strong> &amp; <strong>Perbarui Data</strong> manual, serta batas pagination maksimal 20 halaman.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td>
      <h3>📥 Pencarian, Filter &amp; Ekspor Excel &nbsp;<img src="https://img.shields.io/badge/EXCEL_.XLSX-15803D?style=flat-square" alt="Excel" align="absmiddle" /></h3>
      <ul>
        <li>Pencarian nomor kwitansi, nama petugas, atau nama muzakki langsung di SQL dengan <em>debounce</em> 300 ms dan paginasi server.</li>
        <li>Ekspor file <code>.xlsx</code> menggunakan <strong>SheetJS 0.20.3</strong> yang dimuat dinamis hanya saat tombol <code>Ekspor Excel (.xlsx)</code> diklik, menerapkan sanitasi <em>formula injection</em> (<code>sanitizeSpreadsheetCell</code>) pada seluruh kolom bertipe string, dengan batas aman 5.000 baris per ekspor dan peringatan otomatis (<code>truncated</code>) bila data melebihi batas.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td>
      <h3>🕌 Jadwal Sholat &amp; Mode Demo &nbsp;<img src="https://img.shields.io/badge/SANDBOX-9A7428?style=flat-square" alt="Sandbox" align="absmiddle" /></h3>
      <ul>
        <li>Indikator periode Hijriah, tanggal ganda Masehi/Hijriah (pergantian Maghrib), dan hitung mundur jadwal sholat WIB di header.</li>
        <li>Mode <strong>Demo</strong> terisolasi penuh memakai data simulasi lokal dengan banner persisten di header aplikasi (serta banner <code>MODE DEMO AKTIF</code> di <code>/ringkasan?mode=demo</code>), dan backend menolak peran <code>demo</code> (<code>403</code>) di seluruh endpoint data asli.</li>
      </ul>
    </td>
  </tr>
</table>

<img src="./docs/assets/divider.svg" alt="" width="100%" />

## 👥 Peran Pengguna & Hak Akses

Pembatasan hak akses ditegakkan di dua lapis sekaligus: penyembunyian elemen pada antarmuka dan validasi middleware di sisi API.

| Modul / Fitur | 👑 Administrator (Superadmin) | 🧑‍💼 Petugas | 🧪 Demo |
| :--- | :---: | :---: | :---: |
| Login, Logout & `/api/auth/me` | ✅ | ✅ | ✅ |
| Jadwal Sholat WIB di Header | ✅ | ✅ | ✅ |
| Dashboard & Grafik 7 Hari | ✅ Data asli | ✅ Data asli | 🎭 Simulasi lokal |
| Input Transaksi & Cetak Kwitansi A5 | ✅ | ✅ | 🎭 Simulasi lokal |
| Riwayat, Detail & Cetak Ulang Kwitansi | ✅ | ✅ | 🎭 Simulasi lokal |
| Edit & Hapus Transaksi (Soft Delete + Audit Log) | ✅ | ❌ `403` | 🎭 Simulasi lokal |
| Lihat Daftar Pengguna | ✅ | 🔒 Terkunci di UI / ❌ `403` | 🎭 Simulasi lokal |
| Lihat Pengaturan Zakat (Tarif) | ✅ | 👁 Hanya baca | 🎭 Simulasi lokal |
| Kelola Pengguna & Pengaturan Zakat | ✅ | ❌ `403` | 🎭 Simulasi lokal |
| Akses Endpoint Data Asli di API | ✅ | Sesuai RBAC | 🚫 Diblokir `403` |

> **Catatan:** Pencocokan akun terlindungi (`PROTECTED_USERNAMES`, bawaan repo ini: `administrator` dan `irmashid` sebagai contoh instalasi MJHR) bersifat *case-insensitive* dan dapat disesuaikan di `shared/constants.ts` oleh masjid lain. Akun yang terdaftar di dalamnya dilindungi dari hapus, ubah role, dan ubah username. Aksi sensitif (manajemen user, pengaturan zakat, edit/hapus transaksi) memerlukan **step-up re-authentication** (`X-Step-Up-Token`, berlaku 5 menit di memori). Rincian teknisnya ada di [`docs/architecture.md`](./docs/architecture.md), sedangkan pengamanan tambahan di edge (Cloudflare WAF, Rate Limiting, Turnstile) ada di [`docs/security-operations.md`](./docs/security-operations.md).

<img src="./docs/assets/divider.svg" alt="" width="100%" />

## 🏗️ Arsitektur Sistem

```mermaid
flowchart LR
    U["Browser Panitia / Jamaah"] -->|"HTTPS (rute publik)"| CP["Cloudflare Pages"]
    U -->|"HTTPS / Cookie HttpOnly (rute privat)"| CP
    CP -->|"Static SPA (lazy chunks)"| UI["React 19 + Vite + TanStack Query"]
    CP -->|"/ringkasan (HTMLRewriter)"| OG["Meta OG Absolut"]
    CP -->|"/api/og-ringkasan"| IMG["workers-og PNG"]
    IMG -->|"Query agregasi publik"| D1
    CP -->|"/api/public/dashboard (tanpa sesi)"| PUB["Public Route (validasi periode)"]
    PUB -->|"Query ringkasan publik"| D1
    CP -->|"/api/* (Hono v5)"| API["server/app.ts"]
    API --> MW["Middleware:<br/>db · csrf · auth · denyDemo<br/>requireSuperadmin · requireStepUp"]
    MW --> SVC["Services & Routes (Zod + calculate.ts)"]
    SVC -->|"Drizzle ORM + db.batch()"| D1[("Cloudflare D1 (SQLite)")]
    SVC -->|"Timeout 3s + Fallback"| MQ["api.myquran.com"]
```

> Catatan: secara implementasi, `/api/public/dashboard` berbagi entry point [`functions/api/[[route]].ts`](./functions/api/[[route]].ts) bersama `/api/*` (didaftarkan di `server/app.ts` tanpa middleware autentikasi).

<img src="./docs/assets/divider.svg" alt="" width="100%" />

## 📋 Prasyarat

- **Node.js** `>= 22.19.0` (disarankan `22 LTS` atau `24 LTS`) dan **npm**
- **Akun GitHub** (untuk melakukan *fork* repositori jika masjid lain ingin mengelola versinya sendiri)
- **Akun Cloudflare** (untuk database D1 produksi dan deployment Cloudflare Pages)
- **Google Chrome** atau **Microsoft Edge** terbaru (untuk hasil cetak kwitansi A5 Landscape dan laporan PDF A4 Portrait yang konsisten)

<img src="./docs/assets/divider.svg" alt="" width="100%" />

## 🚀 Setup Lokal

### 1️⃣ Instal dependensi
```bash
npm install
```

### 2️⃣ Siapkan konfigurasi & variabel lingkungan lokal
Salin dua file template lokal berikut (keduanya sudah masuk `.gitignore` sehingga aman dan tidak ikut ter-commit):

**Bash / Git Bash (macOS / Linux / Windows):**
```bash
cp .dev.vars.example .dev.vars
cp wrangler.toml.example wrangler.toml
```

**Windows PowerShell:**
```powershell
Copy-Item .dev.vars.example .dev.vars
Copy-Item wrangler.toml.example wrangler.toml
```

Buat nilai acak untuk `JWT_SECRET` (minimal **32 karakter**):
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Pastikan `.dev.vars` memuat tiga variabel berikut:
- `JWT_SECRET` — tempel hasil acak 32+ karakter di atas (signing sesi & token step-up).
- `APP_ENV=development` — menonaktifkan prefix `__Host-` dan flag `Secure` untuk HTTP lokal.
- `APP_ORIGIN=http://localhost:5173` — origin kanonik lokal untuk validasi CSRF dan URL absolut OG.

*(Untuk pengujian lokal saja, nilai `YOUR_D1_DATABASE_ID` di `wrangler.toml` boleh dibiarkan apa adanya.)*

### 3️⃣ Terapkan migrasi dan seed lokal
Jalankan sesuai urutan berikut:
```bash
npm run db:migrate:local
npm run db:seed:local
```
Buat akun admin lokal (`administrator`, password minimal **12 karakter**):

**Bash / Git Bash (macOS / Linux / Windows):**
```bash
LOCAL_ADMIN_PASSWORD="<password-kuat-minimal-12-karakter>" npm run db:seed:local:admin
```

**Windows PowerShell:**
```powershell
$env:LOCAL_ADMIN_PASSWORD="<password-kuat-minimal-12-karakter>"; npm run db:seed:local:admin
```

> ⚠️ `seeds/seed.local.sql` tidak menyimpan password/hash tetap. Akun `administrator` di atas khusus pengembangan lokal. Untuk produksi, buat akun superadmin Anda sendiri (contoh pada instalasi asli repo ini menggunakan username `Irmashid`; lihat bagian **Kustomisasi untuk Masjid Lain** jika memakai nama akun berbeda).

### 4️⃣ Build awal & jalankan 2 terminal

**Terminal 1: Backend Cloudflare Pages Functions (port `8788`)**
```bash
npm run build
npx wrangler pages dev dist --ip 127.0.0.1 --port 8788
```
> Restart perintah `wrangler pages dev` setiap kali mengubah `.dev.vars` atau kode backend (`server/`, `functions/`, `shared/`).

**Terminal 2: Frontend Vite Dev Server (port `5173`)**
```bash
npm run dev
```

### 5️⃣ Buka di browser
- Aplikasi utama: `http://localhost:5173`
- Ringkasan publik: `http://localhost:5173/ringkasan`
- Uji meta OG `HTMLRewriter`: `http://127.0.0.1:8788/ringkasan`

<br />

<details>
<summary><b>📜 Daftar Script npm</b></summary>

<br />

| Script | Fungsi |
| :--- | :--- |
| `npm run dev` | Menjalankan Vite dev server (proxy `/api` ke `127.0.0.1:8788`) |
| `npm run build` | Memeriksa tipe TypeScript (`tsc -b`) lalu mem-build bundle ke `dist/` |
| `npm run preview` | Meninjau hasil build statis `dist/` secara lokal *(tanpa Pages Functions `/api/*`)* |
| `npm run typecheck` | Menjalankan `tsc -b` untuk `tsconfig.app.json` dan `tsconfig.worker.json` |
| `npm test` | Menjalankan seluruh tes unit & integrasi RBAC Vitest (**20 file / 90 test**) |
| `npm run db:generate` | Pengaman agar tidak menimpa migrasi manual `0007+` (file `0007` ke atas dikelola manual di `drizzle/`; keselarasan skema dicek otomatis oleh `tests/schemaMigrations.test.ts`) |
| `npm run db:migrate:local` | Menerapkan migrasi SQL di `drizzle/` (termasuk manual `0007+`) ke D1 lokal |
| `npm run db:migrate:remote` | Menerapkan migrasi SQL di `drizzle/` (termasuk manual `0007+`) ke D1 produksi |
| `npm run db:seed:local` | Menjalankan seed pengaturan awal lokal (`seeds/seed.local.sql`) |
| `npm run db:seed:local:admin` | Membuat/mereset akun admin lokal (`administrator`) via `LOCAL_ADMIN_PASSWORD` / stdin |
| `npm run db:seed:remote` | Menjalankan seed pengaturan awal produksi (`seeds/seed.sql`, tanpa password) |

</details>

<details>
<summary><b>🗂️ Struktur Folder</b></summary>

<br />

```text
zis-mjhr/
├── .github/      # Workflow CI (ci.yml) dan konfigurasi Dependabot (dependabot.yml)
├── src/          # Frontend React 19 + Vite (pages, components, lib, db/schema.ts)
├── shared/       # Utilitas & kontrak bersama frontend/backend (calculate, constants, schemas, securityHeaders, publicOrigin)
├── server/       # Backend Hono v5 modular (app, middleware CSRF/auth/stepUp, routes, lib, services)
├── functions/    # Entry Cloudflare Pages Functions (api/[[route]], api/og-ringkasan, ringkasan)
├── drizzle/      # Migrasi SQL D1 (_journal.json s.d. 0006; 0007–0012 dikelola manual)
├── seeds/        # Seed pengaturan awal (seed.sql produksi & seed.local.sql lokal, tanpa password)
├── scripts/      # Utilitas CLI (create-local-admin.mjs, guard-db-generate.mjs, hash-password.mjs)
├── tests/        # Tes unit & integrasi Vitest (RBAC, CSRF, sesi, step-up, rate limit, audit, kalkulasi)
├── public/       # Aset statis (logo-dkm.png, walpaper-login.png) & _headers keamanan
└── docs/         # Dokumentasi arsitektur, operasi keamanan, dan aset/tangkapan layar README
```

</details>

<img src="./docs/assets/divider.svg" alt="" width="100%" />

## ☁️ Panduan Deploy Cloudflare Pages

> **Catatan untuk masjid/organisasi lain:** *Fork* repositori ini ke akun GitHub Anda terlebih dahulu, lalu *clone* hasil *fork* tersebut ke komputer Anda. Pada setiap perintah di bawah, ganti `<nama-db-anda>` (contoh: `zis-al-ikhlas-db`), `<nama-proyek-anda>` (contoh: `zis-al-ikhlas`), dan `<username-admin>` / `<NAMA_LENGKAP>` dengan nama pilihan Anda sendiri *(pada instalasi MJHR: `zis-mjhr-db`, `zis-mjhr`, `Irmashid`, dan `IRMASHID`)*. Bagi pengurus non-teknis, disarankan didampingi satu relawan IT untuk proses setup awal.

Ikuti urutan langkah berikut agar database, akun awal, dan konfigurasi produksi siap sebelum aplikasi menerima akses:

1. **Login ke Cloudflare & buat database D1:**
   ```bash
   npx wrangler login
   npx wrangler d1 create <nama-db-anda>
   ```
   Catat nilai `database_id` yang tampil di terminal — nilai ini akan dipakai pada langkah berikutnya.

2. **Siapkan `wrangler.toml` lokal dari template (dan sesuaikan nama database bila berbeda):**
   - Jika belum menyalin pada tahap Setup Lokal, salin `wrangler.toml.example` menjadi `wrangler.toml` (sudah terdaftar di `.gitignore`, sehingga tidak akan ikut ter-commit ke repositori):

     **Bash / Git Bash (macOS / Linux / Windows):**
     ```bash
     cp wrangler.toml.example wrangler.toml
     ```

     **Windows PowerShell:**
     ```powershell
     Copy-Item wrangler.toml.example wrangler.toml
     ```
   - Di file lokal `wrangler.toml`, ganti `YOUR_D1_DATABASE_ID` dengan `database_id` hasil perintah di Langkah 1.
   - Jika `<nama-db-anda>` berbeda dari `zis-mjhr-db`, perbarui juga nilai `database_name` di `wrangler.toml` lokal **serta** nama database di script `package.json` (`db:migrate:remote`, `db:seed:remote`, dan script D1 lainnya) sebelum menjalankan Langkah 3.
   - Biarkan `database_id` dan `APP_ORIGIN` di `wrangler.toml.example` tetap berupa placeholder, dan jangan memaksa upload `wrangler.toml` lokal dengan `git add -f`. *(Jika Anda mem-fork repo untuk masjid sendiri, `database_name` di `wrangler.toml.example` boleh ikut disesuaikan agar seragam dengan repo fork Anda.)*
   - Seluruh pengaturan produksi lainnya diatur langsung di dashboard Cloudflare Pages (Langkah 6–7).

3. **Terapkan migrasi dan seed pengaturan awal ke D1 remote:**
   ```bash
   npm run db:migrate:remote
   npm run db:seed:remote
   ```
   > Untuk migrasi pembaruan di masa depan pada database yang sudah berisi data, biasakan melakukan backup/export D1 terlebih dahulu sebelum menjalankan `db:migrate:remote`.

4. **Buat akun superadmin awal:**
   `seeds/seed.sql` tidak memuat password maupun hash default. Buat hash PBKDF2-SHA256 minimal **12 karakter** lewat *stdin* (password diketik langsung saat diminta oleh terminal, bukan ditulis di baris perintah) agar tidak tercatat di riwayat shell:
   ```bash
   node scripts/hash-password.mjs
   ```
   Lalu masukkan akun ke D1 remote (ganti `<nama-db-anda>`, `<username-admin>`, `<NAMA_LENGKAP>`, dan `<PASSWORD_HASH>` dengan output script di atas; contoh instalasi MJHR memakai `zis-mjhr-db`, `Irmashid`, dan `IRMASHID` — sesuaikan pula `PROTECTED_USERNAMES` di `shared/constants.ts` agar akun tersebut ikut terlindungi dari hapus, ubah role, dan ubah username):
   ```bash
   npx wrangler d1 execute <nama-db-anda> --remote --command "INSERT INTO users (username, password_hash, full_name, role) VALUES ('<username-admin>', '<PASSWORD_HASH>', '<NAMA_LENGKAP>', 'superadmin');"
   ```

5. **Buat akun Demo (opsional):**
   Akun `demo` tetap login melalui D1, lalu seluruh datanya terisolasi di simulasi lokal browser (API data asli menolak `demo` dengan `403`).
   - **Melalui aplikasi (disarankan):** login sebagai akun superadmin, buka **Manajemen User**, klik **Tambah Pengguna**, lalu pilih role **Demo**.
   - **Melalui SQL manual:** buat hash lewat *stdin* dengan `node scripts/hash-password.mjs` (jangan menaruh password sebagai argumen CLI), lalu jalankan:
     ```bash
     npx wrangler d1 execute <nama-db-anda> --remote --command "INSERT INTO users (username, password_hash, full_name, role) VALUES ('demo', '<PASSWORD_HASH>', 'Akun Demo', 'demo');"
     ```
     *(Untuk lokal, ganti flag `--remote` menjadi `--local`.)*

6. **Buat & konfigurasi proyek di dashboard Cloudflare Pages:**
   - Hubungkan repositori hasil *fork* Anda di dashboard Cloudflare (umumnya melalui **Workers & Pages → Create → Pages → Connect to Git**, lalu pilih repositori GitHub Anda).
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - **Bindings → D1 database:** nama variabel wajib `DB` → pilih `<nama-db-anda>` *(contoh instalasi MJHR: `zis-mjhr-db`)*
   - **Runtime → Compatibility date:** `2026-12-01`
   - **Runtime → Compatibility flags:** `nodejs_compat`
   - *Karena `wrangler.toml` tidak di-commit ke repositori, seluruh binding dan pengaturan Runtime di atas wajib diatur langsung di tab **Settings** proyek Cloudflare Pages.*

7. **Atur secret & Environment Variables di Cloudflare Pages:**
   - Buat nilai `JWT_SECRET` acak baru khusus produksi (minimal **32 karakter**, jangan disamakan dengan `.dev.vars` lokal):
     ```bash
     node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
     ```
   - Simpan secret tersebut untuk Production (dan Preview bila dipakai):
     ```bash
     npx wrangler pages secret put JWT_SECRET --project-name=<nama-proyek-anda>
     ```
   - Atur Environment Variable berikut di dashboard Cloudflare Pages untuk Production (dan Preview bila dipakai):
     - `APP_ENV=production` *(wajib ditulis jelas; jangan gunakan `development` di produksi)*
     - `APP_ORIGIN=https://<domain-asli>` *(wajib HTTPS, tanpa tanda `/` di akhir, dan bukan placeholder. Jika belum memiliki custom domain, gunakan URL bawaan Pages: `https://<nama-proyek-anda>.pages.dev`)*
   - Setelah menyimpan seluruh **Variables**, **Bindings**, dan **Runtime**, klik **Deploy** (atau **Retry deployment** di tab **Deployments**) agar konfigurasi baru aktif pada deployment berikutnya.

8. **Verifikasi singkat & checklist pasca-deploy:**
   - Buka URL produksi dan login menggunakan akun superadmin dari Langkah 4.
   - Buka menu **Pengaturan Zakat** untuk memastikan tarif awal sudah tampil.
   - Buka `https://<domain-asli>/ringkasan` lewat jendela penyamaran (*Incognito*) untuk memastikan halaman publik tampil tanpa perlu login.
   - *(Opsional, disarankan bila memakai custom domain)* Aktifkan aturan WAF, Rate Limiting login/publik/OG, serta Cache Rules sesuai panduan di [`docs/security-operations.md`](./docs/security-operations.md).

<img src="./docs/assets/divider.svg" alt="" width="100%" />

## ⚙️ Catatan Operasional

### 📉 Kuota Cloudflare D1 Free Tier
- Seluruh agregasi dashboard dan gambar OG dijalankan langsung di SQL (`SUM(CASE WHEN ...)`) dengan indeks pada `(hijri_year, created_at)`, `(zakat_type)`, dan `transaction_muzakkis(transaction_id)`.
- Daftar transaksi di `Dashboard` menampilkan **6** baris per halaman, sedangkan `Riwayat Transaksi` dan default `/api/transactions` menggunakan **10** baris per halaman (maksimal `50`).
- Halaman publik `/ringkasan` melakukan polling setiap **60 detik** dan endpoint `/api/public/dashboard` mengirim header `Cache-Control: public, max-age=30, s-maxage=30`.
- Jika ingin menambah Cloudflare Cache API pada `/api/public/dashboard`, perhatikan bahwa Cache API umumnya baru efektif pada custom domain (bukan subdomain `*.pages.dev`).

### 🧾 Perilaku Nomor Kwitansi
- Nomor kwitansi berformat `ZKT-[TahunHijriah]-[4 digit]` dihasilkan secara atomik lewat tabel `receipt_counters`.
- Nomor tidak akan bentrok saat dua petugas menyimpan bersamaan dan tidak akan dipakai ulang meskipun ada transaksi yang dihapus (*soft delete*).
- Kenaikan nomor dan penyimpanan transaksi dijalankan dalam satu transaksi atomik (`db.batch()`), sehingga jika penyimpanan gagal atau terjadi duplikasi `idempotency_key`, kenaikan nomor ikut dibatalkan dan tidak menimbulkan lompatan.

### 🔒 Perilaku Pencabutan Sesi (`token_version`)
- `token_version` disimpan **per akun** (bukan global) dan divalidasi bersama tabel `sessions` di D1 pada setiap request privat.
- Mengganti password maupun mengubah role (`PATCH /api/users/:id/role`) menaikkan `token_version` dan mencabut sesi aktif milik akun target secara atomik (saat ganti password, perangkat yang melakukan rotasi otomatis menerima cookie baru), tanpa mengganggu akun lain.
- Mengubah nama atau username tanpa mengisi password baru tidak mencabut sesi siapa pun.
- Salah memasukkan password konfirmasi saat ganti/rotasi password mengembalikan `403` (bukan `401`) agar pengguna tetap di layar form. Detail lengkap alur sesi & step-up tersedia di [`docs/architecture.md`](./docs/architecture.md).

### 🖨️ Panduan Cetak
- **Browser disarankan:** Google Chrome atau Microsoft Edge terbaru.
- **Kwitansi (`A5 Landscape`, 210 x 148,5 mm):** aturan `@page` dipasang khusus lewat `RECEIPT_PAGE_STYLE` dengan margin `8mm`. Pastikan opsi *Scale* diatur ke `100%` / `Default` dan *Headers and footers* dimatikan.
- **Laporan Rekap (`A4 Portrait`):** aturan `@page` dipasang terpisah di `TransactionsPage.tsx` dengan margin `20mm`.

### 🧪 Menjalankan Pengujian
```bash
npm run typecheck
npm test
```

<br />

## 🔄 Alur Kerja Perubahan

Panduan singkat bagi developer yang melanjutkan pengembangan atau membuka Pull Request:

- Buat branch baru dari `main` sebelum melakukan perubahan.
- Jalankan `npm run typecheck`, `npm test`, dan `npm run build` hingga seluruhnya lulus sebelum membuka PR.
- Untuk perubahan skema D1, ikuti konvensi migrasi manual `0007+` di [`docs/architecture.md`](./docs/architecture.md) dan jangan mengubah file migrasi lama (`0000`–`0012`).
- Jika mengubah header keamanan/CSP, jaga sinkronisasi identik antara `public/_headers` dan `shared/securityHeaders.ts` (dijaga oleh `tests/securityHeaders.test.ts`).
- Jangan pernah meng-commit `.dev.vars`, `wrangler.toml`, secret, password, atau token nyata ke repositori.

<br />

## 🕌 Kustomisasi untuk Masjid Lain

Jika Anda meng-fork repositori ini untuk digunakan di masjid/organisasi lain, sesuaikan beberapa poin berikut:

- **Identitas, alamat, dan media sosial:** perbarui `index.html`, `shared/constants.ts`, `public/logo-dkm.png` (sebaiknya gunakan PNG berlatar transparan karena pada cetak kwitansi logo dirender hitam pekat dengan filter `brightness-0`), `public/walpaper-login.png`, dan `README.md` (termasuk aset di `docs/assets/` jika ingin mengganti banner/footer).
- **Nama database & proyek Cloudflare:** ganti `zis-mjhr-db` di `package.json` dan `wrangler.toml` lokal (pada repo fork Anda, `database_name` di `wrangler.toml.example` boleh ikut disesuaikan, namun tetap biarkan `database_id` dan `APP_ORIGIN` berupa placeholder), sesuaikan `--project-name` saat menjalankan perintah CLI, dan arahkan ulang URL badge CI `irmashid/zis-mjhr` di bagian atas `README.md`.
- **Username superadmin terlindungi:** sesuaikan `PROTECTED_USERNAMES` di `shared/constants.ts` (serta perintah SQL pembuatan admin awal) bila memakai nama akun berbeda.
- **Lokasi jadwal sholat & zona waktu:** cari kode kota daerah Anda dari layanan daftar kota `api.myquran.com` yang digunakan di `server/routes/prayerTimes.ts`, lalu ganti kode kota `1301` (Jakarta Utara), label lokasi, dan offset WIB. Jika masjid berada di zona WITA/WIT, sesuaikan juga referensi `Asia/Jakarta` / `+7 hours` di `server/services/dashboardService.ts`, `src/components/AppShell.tsx`, `src/components/ReportPrint.tsx`, `src/lib/demoStore.ts`, `src/lib/utils.ts`, dan `src/pages/PublicDashboardPage.tsx`.
- **Catatan jaringan instalasi:** paket `xlsx` (`0.20.3`) diunduh dari CDN eksternal `cdn.sheetjs.com` saat menjalankan `npm install`.

<br />

## 📄 Lisensi

Proyek ini dirilis di bawah lisensi [MIT](./LICENSE) oleh **Ikatan Remaja Masjid Jami' Hidayaturrahmah (IRMASHID)**.

<br />

<div align="center">

<img src="./docs/assets/footer-wave.svg" alt="Jazakumullahu Khairan Katsiran, Panitia Pengelola ZIS MJHR" width="100%" />

<sub>
  📍 Jl. Bhakti Abri No.01, RT.001/RW.04 Kel. Pegangsaan Dua, Kelapa Gading, Jakarta Utara 14250<br />
  📸 Instagram: <b>@masjid_jami_hidayaturrahmah</b> &amp; <b>@irmashid</b>
</sub>

</div>