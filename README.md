# Sistem Informasi Manajemen dan Reservasi GOR Badminton Berbasis Web (GOR Cahaya Kendal)

Proyek Capstone — **Mata Kuliah Manajemen Proyek** (Program Studi S1 Teknik Informatika, Fakultas Sains, Rekayasa, dan Teknologi, **Universitas Alma Ata**).  
- **Dosen Pengampu:** Dita Danianti, S.Kom., M.Kom.  
- **Mitra Proyek:** Pengelola GOR Badminton (Narasumber Mitra: **Ridan Hari Prakoso**)  
- **Jumlah Lapangan:** 4 Lapangan Indoor (2 Karpet Vinyl BWF, 1 Karpet Vinyl Standar, 1 Kayu Parket)

---

## Fitur Utama (PRD Versi 2.0 — Modul 1 s.d. Modul 6)

1. **Modul 1 — Katalog 4 Lapangan, Kalender Real-Time & Dynamic Pricing (`FR-01`)**
   - Antarmuka minimalis terinspirasi AYO Indonesia (tampilan *Per Lapangan* + toggle *Matriks 4 Lapangan*).
   - Tarif dinamis otomatis (*Weekday/Weekend* × *Pagi–Sore/Peak Hour Malam*) dan 4 status warna (**Hijau** Tersedia, **Kuning** Menunggu DP/Hold, **Merah** Terkunci DP/Lunas, **Abu-abu** Selesai/Perbaikan).
2. **Modul 2 — Mesin Booking, QRIS 10 Menit & Override Engine (`FR-02`, `FR-03`, `FR-04`, `NFR-02`)**
   - Penguncian transaksi konkuren (`activeLockKey` unique constraint) untuk **0% Double Booking**.
   - Pembayaran DP 50% / Lunas via QRIS (QR Code nyata + **Countdown Timer 10 menit** + Webhook Simulator & dukungan Midtrans Sandbox).
   - Mekanisme **Hold & Override**: Pesanan Tanpa DP (Kuning) dapat diambil alih otomatis saat pelanggan lain menyelesaikan pembayaran DP QRIS, lengkap dengan log notifikasi WhatsApp otomatis.
   - Input reservasi manual 1 klik (*Walk-In* / *WhatsApp*) pada matriks dashboard Admin.
3. **Modul 3 — Reschedule Mandiri & Kebijakan Pembatalan (`FR-05`)**
   - Pindah jadwal mandiri (maks 1x, H-1 ke slot Hijau setara) dengan penyesuaian otomatis selisih tarif ke sisa tagihan kasir.
   - Pembatalan otomatis melepas slot dan mencatat perlakuan dana DP (**DP Hangus/Forfeit** vs **Refund**).
4. **Modul 4 — Add-Ons & POS Kasir Satu Pintu (`/admin/pos`, `/admin/inventory`) (`FR-06`)**
   - Pelunasan sisa DP lapangan + tambah sewa raket & penjualan *shuttlecock* dalam satu nota terpadu, plus penjualan langsung *walk-in*.
   - Pelacakan peminjaman raket (*Dipinjam* vs *Sudah Dikembalikan*) dengan pemulihan stok otomatis.
5. **Modul 5 — Laporan Keuangan Laba/Rugi & Analitik Okupansi (`/owner`, `/admin/finance`) (`FR-07`, `FR-08`)**
   - Buku Kas otomatis (pemisahan **Tunai vs QRIS**, pendapatan DP hangus, sewa raket, *shuttlecock*) + pencatatan pengeluaran operasional.
   - Grafik **Occupancy Rate (%)** per jam operasional dan per 4 lapangan + ekspor langsung **Excel (`.xlsx`)**, **CSV (`.csv`)**, dan **PDF (`.pdf`)**.
6. **Modul 6 — Manajemen Pelanggan, Member Rutin & Voucher Promo (`/owner/customers`, `/owner/promos`) (`FR-09`)**
   - Database riwayat penyewa otomatis, jadwal berulang (**Recurring Member** mingguan), voucher promo khusus jam sepi (`PAGIHEMAT`, `MEMBER15K`), dan log notifikasi WhatsApp (`wa.me`).

---

## Cara Menjalankan di Lokal (Quick Start)

Prasyarat: **Node.js >= 20** (teruji di Node `v24.15.0`) dan **npm**.

```powershell
# 1. Install dependencies
npm install

# 2. Salin environment (atau gunakan .env yang sudah disiapkan)
Copy-Item .env.example .env

# 3. Generate Prisma Client, sinkronkan database, dan isi data awal (4 lapangan + akun demo)
npm run db:generate
npm run db:push
npm run db:seed

# 4. Jalankan aplikasi
npm run dev
```

Buka **http://localhost:3000**.

### Akun Demo (Password semua akun: `password123`)
| Role | Email | Halaman Utama |
| --- | --- | --- |
| **Owner / Pemilik GOR** | `owner@gor.test` | `/owner`, `/owner/pricing`, `/owner/customers`, `/owner/promos` |
| **Admin / Kasir GOR** | `kasir@gor.test` | `/admin`, `/admin/pos`, `/admin/inventory`, `/admin/finance` |
| **Pelanggan** | `pelanggan@gor.test` | `/`, `/my-bookings` |

---

## Migrasi ke PostgreSQL (Supabase / Docker)

Secara default di lokal, proyek berjalan tanpa setup server database menggunakan SQLite WAL mode (`DATABASE_URL="file:./dev.db"`). Untuk menghubungkan ke **Supabase PostgreSQL**:
1. Di [prisma/schema.prisma](prisma/schema.prisma), ubah `provider = "sqlite"` menjadi `provider = "postgresql"`.
2. Isi `DATABASE_URL` di `.env` dengan connection string PostgreSQL Supabase Anda (`postgresql://postgres.<ref>:<DB_PASSWORD>@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres?pgbouncer=true`).
3. Jalankan `npm run db:push` dan `npm run db:seed`.

> **Keamanan:** Jangan pernah *commit* file `.env` (sudah terdaftar di `.gitignore`) karena berisi kredensial rahasia Supabase dan `AUTH_SECRET`.

---

## Pengujian & Verifikasi

```powershell
npm run typecheck   # Validasi TypeScript strict
npm run lint        # ESLint Next.js Core Web Vitals
npm test            # Vitest (Concurrency 0% Double Booking, QRIS Timer, Override, Reschedule, POS, Export)
npm run build       # Next.js Production Build
```

Dokumentasi lengkap hasil pengujian tersedia di [hasil-black-box.md](docs/04-pengujian-qa/black-box/hasil-black-box.md) dan ERD di [schema-erd.md](database/erd/schema-erd.md).

---

## Pembagian Peran & Struktur Modul Tim (4 Mahasiswa)

| No | Nama Anggota | NIM | Peran Utama | Folder / Modul Tanggung Jawab |
| -- | --- | --- | --- | --- |
| 1 | **Wahyu Maulana Ishaq** | `243200317` | Project Lead, DevOps & Core Booking Engine | `src/modules/auth/`, `src/modules/booking-payment/` (Modul 2), `prisma/`, `.github/` |
| 2 | **Joe Alif Andi** | `243200319` | Frontend Lead & Schedule Management | `src/modules/courts-schedule/` (Modul 1), `src/modules/reschedule-cancel/` (Modul 3) |
| 3 | **‘Alwy Ma’shum** | `253200393` | POS Kasir & Inventory Management | `src/modules/pos-inventory/` (Modul 4), `database/seeds/` |
| 4 | **Muhammad Keven Sarkol** | `243200316` | Financial Analytics, Customer Loyalty & QA | `src/modules/finance-analytics/` (Modul 5), `src/modules/customers-promo/` (Modul 6), `tests/`, `docs/04-pengujian-qa/` |
