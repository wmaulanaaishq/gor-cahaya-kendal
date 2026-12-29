<div align="center">
  <img src="public/images/logo-gor.png" alt="Logo GOR Cahaya Kendal" width="96" />
  <h1>Sistem Informasi Manajemen &amp; Reservasi GOR Cahaya Kendal</h1>
  <p>Aplikasi web reservasi real-time <strong>4 lapangan badminton indoor</strong>, pembayaran QRIS otomatis dengan <em>Countdown Timer</em> 10 menit, mekanisme <em>Hold &amp; Override</em> slot tanpa DP, POS Kasir satu pintu, serta laporan keuangan Laba/Rugi &amp; analitik okupansi.</p>
  <p>
    <strong>Live Demo:</strong> <a href="https://gor-cahaya-kendal.vercel.app">https://gor-cahaya-kendal.vercel.app</a>
  </p>
</div>

---

## Identitas Proyek Capstone

- **Mata Kuliah:** Manajemen Proyek — Program Studi S1 Teknik Informatika, Fakultas Sains, Rekayasa, dan Teknologi, **Universitas Alma Ata**
- **Dosen Pengampu:** Dita Danianti, S.Kom., M.Kom.
- **Mitra Proyek:** Pengelola GOR Badminton (**Ridan Hari Prakoso**)
- **Spesifikasi Acuan:** [PRD Versi 2.0](PRD%20-%20Web%20Sistem%20Manajemen%20Lapangan%20Badminton%20(Versi%202.0).pdf) (`FR-01` s.d. `FR-09`, `NFR-01` s.d. `NFR-04`)

---

## Dokumentasi Tampilan Sistem

### 1. Halaman Booking Utama Pelanggan (Desktop — 4 Lapangan & 4 Status Warna)
Tampilan *booking-first* minimalis dengan foto asli suasana GOR Cahaya Kendal, logo resmi, bar tanggal 7 hari, legenda 4 warna status (**Hijau** Tersedia, **Kuning** Tanpa DP/Hold, **Merah** Terkunci, **Abu-abu** Selesai/Perbaikan), serta toggle **Per Lapangan** dan **Matriks 4 Lapangan**.

![Halaman Booking Utama GOR Cahaya Kendal — Desktop](docs/screenshots/01-home-booking-desktop.png)

### 2. Pembayaran QRIS Otomatis (Countdown Timer 10 Menit) & Nota Digital
Pelanggan dapat membayar DP 50% atau Lunas via QRIS dengan batas waktu 10 menit (`expired_at`), serta menerima **Nota Digital** instan setelah pembayaran terverifikasi via webhook otomatis (sekaligus meng-*override* pesanan tanpa DP jika terjadi bentrok slot).

| Pembayaran QRIS & Countdown Timer 10 Menit | Nota Digital Booking Terkunci |
| :---: | :---: |
| ![QRIS Countdown Timer](docs/screenshots/02-qris-countdown-timer.png) | ![Nota Digital Booking Terkunci](docs/screenshots/03-digital-receipt-locked.png) |

### 3. Panel Operasional Admin / Kasir (Matriks 4 Lapangan & Input Walk-In 1 Klik)
Admin/Kasir memiliki 3 menu ringkas (**Jadwal & Walk-In**, **Kasir POS & Stok**, **Kas & Pengeluaran**) untuk mencatat pesanan *walk-in*/WhatsApp langsung dari sel matriks, melunasi sisa DP + sewa raket/jual *shuttlecock* dalam satu nota, dan melacak pengembalian raket.

![Panel Admin Matriks 4 Lapangan dan Input Cepat Walk-In](docs/screenshots/04-admin-matrix-walkin.png)

### 4. Dashboard Owner — Laporan Laba/Rugi & Analitik Okupansi
Menampilkan ringkasan **Total Pemasukan (Tunai vs QRIS)**, **Pendapatan DP Hangus**, **Pengeluaran Operasional**, **Laba Bersih (*Net Profit*)**, grafik **Occupancy Rate (%)** per jam operasional & per 4 lapangan, serta ekspor langsung ke **Excel (`.xlsx`), CSV, dan PDF**.

![Dashboard Owner Laba Rugi dan Analitik Okupansi](docs/screenshots/05-owner-finance-occupancy.png)

### 5. Pengaturan GOR — 4 Lapangan, Dynamic Pricing, Member Rutin & Promo
Owner dapat mengelola aturan DP, durasi timer QRIS, batas *reschedule* H-1, tarif dinamis (*Weekday/Weekend* × *Pagi–Sore/Peak Malam*), database pelanggan + paket **Member Rutin Mingguan**, voucher promo jam sepi, dan log notifikasi WhatsApp.

![Pengaturan GOR 4 Lapangan dan Dynamic Pricing](docs/screenshots/06-owner-dynamic-pricing.png)

### 6. Tampilan Responsif Mobile (`390×844`)
Nyaman diakses melalui *smartphone* oleh pelanggan tanpa *horizontal overflow* (`NFR-01`).

<p align="center">
  <img src="docs/screenshots/07-home-booking-mobile.png" alt="Tampilan Mobile GOR Cahaya Kendal" width="320" />
</p>

---

## Ringkasan Fitur & Modul (PRD Versi 2.0)

1. **Modul 1 — Katalog 4 Lapangan, Kalender Real-Time & Dynamic Pricing (`FR-01`)**
   - 4 lapangan indoor (2 Karpet Vinyl BWF, 1 Karpet Vinyl Standar, 1 Kayu Parket) dengan pembedaan tarif siang/malam & *weekday/weekend* serta indikator 4 warna status.
2. **Modul 2 — Booking Engine, QRIS 10 Menit & Override Engine (`FR-02`, `FR-03`, `FR-04`, `NFR-02`)**
   - Transaksi database konkuren dengan *unique lock* (`activeLockKey`) untuk menjamin **0% Double Booking**.
   - Pembayaran QRIS + *Countdown Timer* 10 menit, mekanisme **Override** otomatis untuk slot Tanpa DP (Kuning) disertai log notifikasi WhatsApp, serta input manual 1 klik untuk Admin.
3. **Modul 3 — Reschedule Mandiri & Kebijakan Pembatalan (`FR-05`)**
   - Pelanggan dapat pindah jadwal mandiri maksimal 1x dan H-1 ke slot Hijau setara dengan penyesuaian otomatis selisih tarif ke tagihan kasir; pembatalan otomatis mencatat perlakuan **DP Hangus (*Forfeit*)** atau **Refund**.
4. **Modul 4 — Add-Ons & POS Kasir Satu Pintu (`FR-06`)**
   - Pelunasan sisa DP, sewa raket (status *Dipinjam* / *Sudah Dikembalikan* dengan pemulihan stok otomatis), dan penjualan *shuttlecock* (per biji / per slop) dalam satu nota terpadu.
5. **Modul 5 — Laporan Keuangan Laba/Rugi & Analitik Okupansi (`FR-07`, `FR-08`)**
   - Buku Kas otomatis (Tunai vs QRIS), input pengeluaran operasional, grafik *Occupancy Rate*, dan ekspor **`.xlsx` / `.csv` / `.pdf`**.
6. **Modul 6 — Manajemen Pelanggan, Member Rutin & Voucher Promo (`FR-09`)**
   - Database riwayat penyewa, jadwal rutin mingguan (*Recurring Member*), kode voucher jam sepi (`PAGIHEMAT`, `MEMBER15K`), dan log notifikasi WhatsApp (`wa.me`).

---

## Tech Stack & Infrastruktur

- **Framework:** Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS v4
- **Database & ORM:** **Supabase PostgreSQL** (`ap-southeast-1`, *Transaction Pooler* `port 6543`) + Prisma ORM
- **Autentikasi & Keamanan:** `bcryptjs` + JWT pada cookie `HttpOnly` (`jose`) + RBAC Middleware (`CUSTOMER`, `ADMIN`, `OWNER`)
- **Visualisasi & Ekspor:** Recharts, `exceljs` (`.xlsx`), `jspdf` + `jspdf-autotable` (`.pdf`), `qrcode`
- **Hosting:** Vercel (region Singapore `sin1`) — https://gor-cahaya-kendal.vercel.app
- **Testing:** Vitest (`tests/booking-concurrency/`, `tests/pos-finance/`) + dokumentasi [Black Box Testing](docs/04-pengujian-qa/black-box/hasil-black-box.md)

---

## Cara Menjalankan di Lokal (Quick Start)

Prasyarat: **Node.js >= 20** dan **npm**.

```powershell
# 1. Install dependencies
npm install

# 2. Salin konfigurasi environment lalu isi DATABASE_URL PostgreSQL (Supabase / lokal)
Copy-Item .env.example .env

# 3. Generate Prisma Client, sinkronkan skema, dan isi data awal (4 lapangan + akun demo)
npm run db:generate
npm run db:push
npm run db:seed

# 4. Jalankan server lokal
npm run dev
```

Buka **http://localhost:3000**.

### Akun Demo Uji Coba (Password: `password123`)

| Role | Email | Halaman Utama |
| --- | --- | --- |
| **Owner / Pemilik GOR** | `owner@gor.test` | `/owner`, `/owner/pricing`, `/owner/customers`, `/owner/promos` |
| **Admin / Kasir GOR** | `kasir@gor.test` | `/admin`, `/admin/pos`, `/admin/inventory`, `/admin/finance` |
| **Pelanggan** | `pelanggan@gor.test` | `/`, `/my-bookings` |

### Perintah Validasi & Pengujian

```powershell
npm run typecheck   # Validasi TypeScript strict
npm run lint        # ESLint Next.js
npm test            # Vitest (0% Double Booking, QRIS Timer, Override, Reschedule, POS, Export)
npm run build       # Production build Next.js
```

---

## Dokumentasi Teknis & Pembagian Tim

- **ERD Database:** [database/erd/schema-erd.md](database/erd/schema-erd.md)
- **Hasil Black Box Testing:** [docs/04-pengujian-qa/black-box/hasil-black-box.md](docs/04-pengujian-qa/black-box/hasil-black-box.md)

| No | Nama Anggota | NIM | Peran Utama | Modul / Direktori Tanggung Jawab |
| -- | --- | --- | --- | --- |
| 1 | **Wahyu Maulana Ishaq** | `243200317` | Project Lead, DevOps & Core Booking Engine | `src/modules/auth/`, `src/modules/booking-payment/` (Modul 2), `prisma/`, `.github/` |
| 2 | **Joe Alif Andi** | `243200319` | Frontend Lead & Schedule Management | `src/modules/courts-schedule/` (Modul 1), `src/modules/reschedule-cancel/` (Modul 3) |
| 3 | **‘Alwy Ma’shum** | `253200393` | POS Kasir & Inventory Management | `src/modules/pos-inventory/` (Modul 4), `database/seeds/` |
| 4 | **Muhammad Keven Sarkol** | `243200316` | Financial Analytics, Customer Loyalty & QA | `src/modules/finance-analytics/` (Modul 5), `src/modules/customers-promo/` (Modul 6), `tests/`, `docs/04-pengujian-qa/` |
