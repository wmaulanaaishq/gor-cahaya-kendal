# Hasil Pengujian Black Box Testing — GOR Cahaya Kendal

- **Sistem:** Sistem Informasi Manajemen dan Reservasi GOR Badminton Berbasis Web (4 Lapangan)
- **Referensi Spesifikasi:** PRD Versi 2.0 (`FR-01` s.d. `FR-09`, `NFR-01` s.d. `NFR-04`)
- **Tanggal Pengujian:** 29 Desember 2026
- **Metode:** Pengujian Otomatis (`Vitest`) + Pengujian Fungsional & Visual End-to-End di Browser (Desktop `1366×900` & Mobile `390×844`)

---

## Ringkasan Matriks Pengujian Black Box

| ID Uji | Kode PRD | Skenario Pengujian | Input / Aksi | Hasil yang Diharapkan | Hasil Aktual | Status |
| --- | --- | --- | --- | --- | --- | --- |
| **BB-01** | `FR-01` | Tampilan Katalog 4 Lapangan, Jadwal Real-Time 4 Warna & Dynamic Pricing | Buka `/` pada tanggal hari ini & besok; filter Pagi–Sore vs Peak Malam; toggle Per Lapangan vs Matriks 4 Lapangan | Menampilkan 4 lapangan (Lapangan 1–4), tarif siang/malam berbeda otomatis, serta 4 status warna (Hijau, Kuning, Merah, Abu-abu) | 4 lapangan tampil dengan foto & tarif dinamis tepat (`Rp30.000`–`Rp60.000`), 4 warna dan toggle matriks berjalan mulus | **LULUS** |
| **BB-02** | `FR-02`, `NFR-02` | Pencegahan Jadwal Bentrok (*0% Double Booking*) | Kirim 5 permintaan booking QRIS paralel (`Promise.allSettled`) pada lapangan, tanggal, dan jam yang sama | Tepat 1 transaksi berhasil mengunci slot (`activeLockKey` unik), 4 lainnya ditolak (`SLOT_CONFLICT`) | `fulfilled = 1`, `rejected = 4` pada `concurrency-override.test.ts` | **LULUS** |
| **BB-03** | `FR-03`, `FR-04` | Pembayaran QRIS & Countdown Timer 10 Menit | Pilih slot -> Checkout DP 50% QRIS -> cek timer -> klik *Simulasi Scan & Bayar QRIS* | QR Code tampil, timer mundur (`09:59 -> 09:58`), saat webhook sukses slot menjadi Merah (`LOCKED_DP`), pemasukan masuk Buku Kas | QR Code & timer aktif; setelah webhook, status berubah ke `Terkunci (DP Terbayar)` & Nota Digital terbit | **LULUS** |
| **BB-04** | `FR-03` | Pelepasan Slot Otomatis saat Timer QRIS Habis | Simulasikan `expiredAt` melewati waktu sekarang lalu panggil sinkronisasi jadwal | Status berubah ke `EXPIRED`, `activeLockKey = null`, dan pelanggan lain dapat langsung memesan slot tersebut | Status berubah `EXPIRED` & booking berikutnya pada jam yang sama berhasil | **LULUS** |
| **BB-05** | `FR-02`, `FR-03` | Mekanisme Hold (Kuning) & Override Otomatis | Pelanggan A booking Tanpa DP (Kuning); Pelanggan B booking slot sama via QRIS DP dan bayar | Booking tanpa DP kedua ditolak; setelah QRIS Pelanggan B lunas, Pelanggan B terkunci Merah, Pelanggan A otomatis `OVERRIDDEN_CANCELLED` + log notifikasi WA `SLOT_OVERRIDDEN` tercatat | `overriddenCount = 1`, status Pelanggan A = `OVERRIDDEN_CANCELLED`, notifikasi WA `SLOT_OVERRIDDEN` tercatat otomatis | **LULUS** |
| **BB-06** | `FR-05` | Self-Service Reschedule (Maks 1x, H-1, Selisih Tarif) | Pelanggan memindahkan jadwal dari jam Siang (`Rp35.000`) ke Peak Malam (`Rp50.000`), lalu coba reschedule ke-2 kali | Reschedule pertama berhasil, selisih `+Rp15.000` otomatis masuk ke `remainingBalance` kasir; percobaan ke-2 ditolak | `rescheduleCount = 1`, `priceDifference > 0`, `remainingBalance` terupdate; reschedule ke-2 ditolak (`RESCHEDULE_LIMIT_REACHED`) | **LULUS** |
| **BB-07** | `FR-05` | Pembatalan & Pencatatan DP Hangus (*Forfeit*) / Refund | Batalkan booking yang sudah memiliki pembayaran DP | Slot kembali ke Hijau (`RELEASED`), dana DP tercatat sebagai `DP_FORFEITED` (atau `DP_REFUND` oleh Admin) tanpa penghitungan ganda | Status `CANCELLED`, `dpDisposition = FORFEITED`, entri Buku Kas tercatat `DP_FORFEITED` | **LULUS** |
| **BB-08** | `FR-06` | POS Kasir Satu Pintu & Kontrol Stok Raket/Shuttlecock | Selesaikan pelunasan sisa DP di `/admin/pos` disertai sewa 1 raket & 1 shuttlecock, lalu tandai raket dikembalikan | Nota terpadu lunas (`remainingBalance = 0`, `COMPLETED`), stok shuttlecock berkurang permanen, stok raket berkurang saat dipinjam dan kembali saat ditandai `RETURNED` | Stok shuttlecock berkurang 1, stok raket berkurang 1 lalu kembali penuh setelah `markRacketReturned` | **LULUS** |
| **BB-09** | `FR-07`, `FR-08` | Pembukuan Laba/Rugi, Analitik Okupansi & Ekspor Excel/CSV/PDF | Input pengeluaran operasional, buka `/owner`, dan unduh laporan `.xlsx`, `.csv`, `.pdf` | `Laba Bersih = Pemasukan - Pengeluaran`, grafik Occupancy Rate per jam & 4 lapangan tampil, file ekspor valid | Formula Laba Bersih akurat, grafik Recharts tampil penuh, output buffer `.xlsx` (`PK`), `.csv`, dan `.pdf` (`%PDF-`) valid | **LULUS** |
| **BB-10** | `FR-09`, `NFR-01`, `NFR-03` | RBAC Multi-Role, Voucher/Member & Responsivitas Mobile | Akses `/owner` sebagai Admin/Guest; uji tampilan `/` pada viewport `390×844` | Middleware menolak akses tak berhak; tampilan mobile bersih tanpa *horizontal overflow* dan 0 console error | Proteksi route berjalan, mobile `384.8px <= 390px`, 0 console error & 0 gambar pecah | **LULUS** |

---

## Perintah Reproduksi Pengujian Otomatis

```powershell
npm run typecheck
npm run lint
npm test
npm run build
```
