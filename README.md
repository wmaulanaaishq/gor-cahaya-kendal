# Sistem Informasi Manajemen dan Reservasi GOR Badminton Berbasis Web

Proyek Capstone — Mata Kuliah Manajemen Proyek (S1 Teknik Informatika, Universitas Alma Ata).  
Mitra Proyek: **Pengelola GOR Badminton** (Narasumber Mitra: **Ridan Hari Prakoso**).

> **Catatan:** Repositori ini baru disiapkan sebagai kerangka kerja (*folder skeleton*) untuk kolaborasi tim sebelum inisialisasi tech stack dan penulisan kode aplikasi dimulai.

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

## Aturan Kerja Tim (Git & Scrum)

1. **Branch Protection:** Jangan *commit* langsung ke `main`. Gunakan cabang kerja `develop` atau langsung *feature branch* per modul.
2. **Penamaan Branch:**
   - `feat/modul-1-schedule-matrix`
   - `feat/modul-2-booking-qris`
   - `feat/modul-4-pos-kasir`
   - `fix/<deskripsi-singkat>`
   - `docs/<deskripsi-singkat>`
3. **Pull Request (PR):** Minimal 1 review dari anggota lain (atau Project Lead) sebelum merge, terutama jika menyentuh `src/shared/` atau `database/migrations/`.
4. **Dokumen Referensi:** File `PRD - Web Sistem Manajemen Lapangan Badminton (Versi 2.0).pdf` saat ini berada di root (dapat dipindahkan ke `docs/01-inisiasi-prd/` bila tim sepakat).
