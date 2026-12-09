# Sistem Informasi Manajemen dan Reservasi GOR Badminton Berbasis Web

Proyek Capstone — **Mata Kuliah Manajemen Proyek** (Program Studi S1 Teknik Informatika, Fakultas Sains, Rekayasa, dan Teknologi, **Universitas Alma Ata**).  
- **Dosen Pengampu:** Dita Danianti, S.Kom., M.Kom.  
- **Mitra Proyek:** Pengelola GOR Badminton (Narasumber Mitra: **Ridan Hari Prakoso**)  
- **Status Repositori:** Kerangka folder proyek (*pre-development*), dokumentasi awal, dan pembagian modul tim.

> **Catatan:** Repositori ini disiapkan sebagai kerangka kerja (*folder skeleton*) untuk kolaborasi tim sebelum inisialisasi *tech stack* dan penulisan kode aplikasi dimulai.

---

## Ringkasan & Tujuan Proyek

Sistem ini bertujuan mendigitalisasi proses bisnis GOR Badminton yang sebelumnya berjalan manual (pemesanan via WhatsApp, pencatatan jadwal rawan bentrok, verifikasi QRIS manual, dan pembukuan manual) menjadi web responsif terintegrasi dengan metrik keberhasilan utama:

1. **0% Double Booking:** Kalender matriks real-time per lapangan dengan penguncian transaksi database (*ACID Transaction* & *Row-Level Locking*).
2. **Reservasi & Verifikasi QRIS < 3 Menit:** Pemesanan mandiri (*self-service booking*) dengan pembayaran QRIS (*Countdown Timer* 10 menit) serta mekanisme **Hold & Override** untuk pesanan tanpa DP.
3. **POS Kasir Satu Pintu & Kontrol Inventaris:** Pengelolaan reservasi *walk-in*/WA, pelunasan sisa DP, sewa raket (status *Dipinjam*/*Sudah Dikembalikan*), dan penjualan *shuttlecock* dalam satu nota terpadu.
4. **Laporan Laba/Rugi & Analitik Okupansi Otomatis:** Rekap pemasukan (Tunai vs QRIS, termasuk DP hangus) dan pengeluaran operasional GOR untuk menghasilkan laporan *Net Profit* (ekspor Excel/CSV/PDF) serta grafik *Occupancy Rate*.

---

## Profil Pengguna (User Roles)

| Role | Akses & Kebutuhan Utama |
| --- | --- |
| **Pelanggan** | Cek matriks jadwal real-time lewat HP, booking (DP / Lunas QRIS / Bayar di Tempat tanpa DP), lihat nota digital, serta *self-service reschedule* / pembatalan. |
| **Admin / Kasir GOR** | Dashboard 1 halaman untuk input booking *walk-in*/WA cepat, verifikasi kode booking, POS pelunasan sisa DP, catat sewa raket & penjualan *shuttlecock*, serta input pengeluaran harian. |
| **Owner / Pemilik GOR** | Pengaturan tarif dinamis (*Dynamic Pricing*), validasi laporan keuangan Laba/Rugi bersih, pantau grafik *Occupancy Rate*, serta manajemen member rutin & kode promo. |

---

## Cakupan Modul & Aturan Bisnis Kunci

1. **Modul 1 — Manajemen Lapangan, Kalender Real-Time & Dynamic Pricing (`FR-01`)**
   - Katalog & spesifikasi lapangan (foto, jenis karpet/lantai, jam operasional).
   - Tarif dinamis berdasarkan waktu & hari (siang normal vs *Peak Hour* malam lampu penuh, *Weekday* vs *Weekend*).
   - Matriks jadwal 4 warna status:
     - **Hijau (`Available`):** Slot kosong, bisa dipesan.
     - **Kuning (`Booked Unpaid / Hold`):** Pesanan bayar di tempat tanpa DP atau sedang dalam masa tunggu pembayaran QRIS; slot tanpa DP dapat diambil alih (*override*) oleh pelanggan lain yang langsung membayar DP/Lunas.
     - **Merah (`Locked DP / Lunas`):** Sudah dibayar minimal DP atau Lunas dan terkunci eksklusif.
     - **Abu-abu (`Closed / Maintenance`):** Jam sudah lewat atau lapangan sedang perbaikan.
2. **Modul 2 — Sistem Booking, Pembayaran QRIS & Override Engine (`FR-02`, `FR-03`, `FR-04`)**
   - Integrasi QRIS (*Payment Gateway Sandbox* Midtrans/Xendit) dengan *Payment Hold Timer* **10 menit** (`expired_at`).
   - Mekanisme **Override** otomatis untuk pesanan tanpa DP (Kuning) saat pelanggan lain membayar DP via QRIS, disertai notifikasi ke pemesan sebelumnya.
   - Input booking manual cepat 1 klik untuk Admin/Kasir dan notifikasi WhatsApp.
3. **Modul 3 — Reschedule & Kebijakan Pembatalan (`FR-05`)**
   - Pelanggan dapat *reschedule* mandiri maksimal **1 kali per transaksi** dan maksimal **H-1** ke slot kosong setara (selisih harga ke jam lebih mahal otomatis ditambahkan ke sisa tagihan kasir).
   - Pembatalan mencatat status dana DP secara otomatis sebagai **Hangus (*Forfeit*)** (masuk ke pendapatan pembatalan) atau **Refund**.
4. **Modul 4 — Add-Ons & POS Kasir Lapangan (`FR-06`)**
   - Manajemen stok sewa raket (pelacakan status *Dipinjam* vs *Sudah Dikembalikan*) dan stok *shuttlecock* (per biji / per slop).
   - POS kasir satu pintu untuk pelunasan sisa DP + tagihan tambahan (Tunai / QRIS) maupun pembelian langsung (*walk-in*).
5. **Modul 5 — Laporan Keuangan Laba/Rugi & Analitik Okupansi (`FR-07`, `FR-08`)**
   - Pencatatan pemasukan otomatis (Tunai vs QRIS) + form input pengeluaran operasional (listrik, beli stok *shuttlecock*, perawatan net/karpet, gaji).
   - Ringkasan Laba Bersih harian/mingguan/bulanan, ekspor **`.xlsx` / `.csv` / `.pdf`**, dan grafik *Occupancy Rate* per lapangan & per jam.
6. **Modul 6 — Manajemen Pelanggan, Member Rutin & Promo (`FR-09` — *Should Have*)**
   - Database riwayat pelanggan (nama, nomor WhatsApp, frekuensi main), jadwal rutin (*Recurring Member* bulanan), kode voucher promo jam sepi, dan pengingat WhatsApp.

### Kebutuhan Non-Fungsional Utama
- **NFR-01 (Responsiveness):** Nyaman di *smartphone* (pelanggan) dan tablet/desktop (Admin/Kasir & Owner).
- **NFR-02 (Concurrency & Integrity):** Mendukung transaksi database konkuren (*locking*) dan batas waktu pembayaran agar 0% *double booking*.
- **NFR-03 (Security):** Autentikasi terenkripsi dengan pemisahan hak akses ketat per *role*.
- **NFR-04 (Performance):** Waktu muat matriks jadwal & pemrosesan kasir maksimal **2–3 detik**.

---

## Rencana Tech Stack & Layanan Pendukung

Berdasarkan analisis kelayakan pada proposal, rencana arsitektur yang dipersiapkan:
- **Opsi Utama (Direkomendasikan):** Full-Stack **Next.js (App Router) + TypeScript + Tailwind CSS + shadcn/ui**, **PostgreSQL** (Supabase / Neon) dengan **Prisma / Drizzle ORM**, **Midtrans / Xendit Sandbox** (QRIS), dan deploy ke **Vercel** (Free Tier).
- **Alternatif PHP:** **Laravel + MySQL/PostgreSQL** + Livewire/Inertia.
- **Testing:** Pengujian *concurrency/unit*, *end-to-end*, dan dokumentasi skenario **Black Box Testing** serta **UAT Mitra**.

---

## Pembagian Peran & Kepemilikan Modul (4 Anggota Tim)

Untuk meminimalkan *merge conflict*, kode aplikasi dipisahkan berbasis modul fitur (**Feature-Based Folder Structure**):

| No | Nama Anggota | NIM | Peran Utama | Folder / Modul Tanggung Jawab |
| -- | --- | --- | --- | --- |
| 1 | **Wahyu Maulana Ishaq** | `243200317` | Project Lead, DevOps & Core Booking Engine | `src/modules/auth/`, `src/modules/booking-payment/` (Modul 2), `database/migrations/`, `.github/` |
| 2 | **Joe Alif Andi** | `243200319` | Frontend Lead & Schedule Management | `src/modules/courts-schedule/` (Modul 1), `src/modules/reschedule-cancel/` (Modul 3), `docs/02-desain-sistem/ui-ux/` |
| 3 | **‘Alwy Ma’shum** | `253200393` | POS Kasir & Inventory Management | `src/modules/pos-inventory/` (Modul 4), `database/seeds/` |
| 4 | **Muhammad Keven Sarkol** | `243200316` | Financial Analytics, Customer Loyalty & QA | `src/modules/finance-analytics/` (Modul 5), `src/modules/customers-promo/` (Modul 6), `tests/`, `docs/04-pengujian-qa/` |

---

## Timeline Pelaksanaan Proyek (Agile Scrum — 16 Minggu)

| Minggu | Tahapan / Milestone | Fokus Deliverables |
| --- | --- | --- |
| **1–2** | Inisiasi & Perencanaan | Wawancara mitra GOR, PRD v2.0, Proposal Proyek Capstone |
| **3–4** | Desain Sistem & Setup Infrastruktur | UML, ERD, Wireframe Figma, Setup Git, CI/CD GitHub Actions, Skema DB awal |
| **5–7** | **Sprint 1:** Master Lapangan & Matriks Jadwal | Autentikasi multi-role & **Modul 1** (Katalog, *Dynamic Pricing*, Matriks 4 warna) |
| **8–10** | **Sprint 2:** Mesin Booking, QRIS & Override DP | **Modul 2** (Booking, QRIS Sandbox, Timer 10m, Override, Walk-in 1 klik) |
| **11–12** | **Sprint 3:** POS Kasir, Alat & Reschedule | **Modul 4** (POS kasir, raket, *shuttlecock*) & **Modul 3** (*Reschedule* & pembatalan) |
| **13–14** | **Sprint 4:** Laporan Keuangan, Analitik & Member | **Modul 5** (Laba/Rugi, Ekspor, *Occupancy Rate*) & **Modul 6** (Member, Promo, WA) |
| **15** | Pengujian & Evaluasi Mitra | *Black Box Testing*, UAT bersama pengelola GOR, perbaikan bug |
| **16** | Presentasi Final & Laporan Akhir | Laporan Akhir Capstone, slide presentasi, demo aplikasi |

---

## Struktur Direktori Proyek

```text
.
├── .github/                  # Template PR/Issue & workflow CI/CD (GitHub Actions)
├── database/
│   ├── erd/                  # Rancangan ERD & skema database
│   ├── migrations/           # File migrasi tabel relasional
│   └── seeds/                # Data awal (lapangan, tarif dinamis, raket/kock, akun uji)
├── docs/
│   ├── 01-inisiasi-prd/      # Proposal, PRD v2.0, catatan wawancara mitra
│   ├── 02-desain-sistem/     # Diagram UML (Use Case, Activity, Sequence) & UI/UX Figma
│   ├── 03-manajemen-proyek/  # Sprint backlog, notulen mingguan, Logbook Capstone
│   ├── 04-pengujian-qa/      # Skenario & hasil Black Box Testing serta UAT Mitra
│   └── 05-laporan-presentasi/# Laporan Akhir Capstone & slide demo
├── src/
│   ├── modules/
│   │   ├── auth/             # Autentikasi & RBAC (Pelanggan, Admin/Kasir, Owner)
│   │   ├── courts-schedule/  # Modul 1: Katalog, Matriks Jadwal 4 Warna, Dynamic Pricing
│   │   ├── booking-payment/  # Modul 2: Booking, Row-Locking, QRIS, Timer 10m, Override
│   │   ├── reschedule-cancel/# Modul 3: Reschedule (maks 1x, H-1) & DP Hangus/Refund
│   │   ├── pos-inventory/    # Modul 4: POS Kasir Satu Pintu, Sewa Raket & Shuttlecock
│   │   ├── finance-analytics/# Modul 5: Pemasukan/Pengeluaran, Laba/Rugi, Export, Okupansi
│   │   └── customers-promo/  # Modul 6: Riwayat Pelanggan, Recurring Member, Promo, WA
│   └── shared/               # Komponen UI bersama, utilitas, validasi, DB client
└── tests/
    ├── booking-concurrency/  # Pengujian race condition, timer QRIS, dan override slot
    ├── pos-finance/          # Pengujian kalkulasi POS & laporan Laba/Rugi
    └── e2e/                  # Pengujian alur end-to-end
```

---

## Checklist Setup Sebelum Mulai Coding

- [ ] Kunci aturan *edge-case* bersama mitra (nominal minimal DP, aturan override saat QRIS sedang diproses, selisih harga *reschedule* ke tarif lebih murah).
- [ ] Kumpulkan data master riil GOR (jumlah lapangan, tarif siang/malam/weekend, harga raket & *shuttlecock*).
- [ ] Selesaikan ERD final, diagram UML, dan wireframe Figma di `database/erd/` dan `docs/02-desain-sistem/`.
- [ ] Undang seluruh anggota ke repo GitHub & aktifkan *Branch Protection Rule* pada branch `main`.
- [ ] Siapkan akun *sandbox* & *free tier* (Database PostgreSQL dev/prod, Vercel, Midtrans/Xendit Sandbox, serta `ngrok`/tunnel untuk uji webhook QRIS lokal).
- [ ] Seragamkan versi runtime, *package manager*, formatter (Prettier/ESLint), dan `.env.example` di laptop 4 anggota.

---

## Aturan Kerja Tim (Git & Scrum)

1. **Branch Protection:** Jangan *commit* langsung ke `main`. Gunakan *feature branch* per modul atau branch `develop`.
2. **Penamaan Branch:**
   - `feat/modul-1-schedule-matrix`
   - `feat/modul-2-booking-qris`
   - `feat/modul-3-reschedule-cancel`
   - `feat/modul-4-pos-kasir`
   - `feat/modul-5-finance-analytics`
   - `feat/modul-6-customers-promo`
   - `fix/<deskripsi-singkat>` | `docs/<deskripsi-singkat>`
3. **Pull Request (PR):** Minimal 1 review dari anggota lain (atau Project Lead) sebelum *merge*, terutama jika menyentuh `src/shared/` atau `database/migrations/`.
4. **Dokumen Referensi:** File `PRD - Web Sistem Manajemen Lapangan Badminton (Versi 2.0).pdf` saat ini berada di root (dapat dipindahkan ke `docs/01-inisiasi-prd/` bila tim sepakat).
