# Entity Relationship Diagram (ERD) — GOR Cahaya Kendal

Skema database relasional mendukung seluruh 6 modul PRD v2.0 dengan penguncian transaksi konkuren (`activeLockKey` unique constraint) untuk menjamin **0% Double Booking**.

```mermaid
erDiagram
    User ||--o{ Booking : creates
    User ||--o{ Expense : records
    User ||--o{ PosSale : processes
    User ||--o{ RecurringPlan : subscribes
    Court ||--o{ PricingRule : configures
    Court ||--o{ BookingSlot : hosts
    Court ||--o{ RecurringPlan : schedules
    Booking ||--|{ BookingSlot : reserves
    Booking ||--o{ Payment : pays
    Booking ||--o{ BookingAddOn : adds
    Booking ||--o{ CashLedger : posts
    Booking ||--o{ NotificationLog : notifies
    InventoryItem ||--o{ BookingAddOn : rented_or_sold
    InventoryItem ||--o{ PosSaleItem : sold_walkin
    PosSale ||--|{ PosSaleItem : contains
    PosSale ||--o{ CashLedger : posts
    Expense ||--o{ CashLedger : posts
    Voucher ||--o{ Booking : discounts
    RecurringPlan ||--o{ Booking : generates
```

## Penjelasan Mekanisme Anti-Double-Booking & Override
1. **Unique Active Lock (`BookingSlot.activeLockKey`)**:
   - Bernilai `${courtId}_${playDate}_${startHour}` **hanya** untuk slot dengan `lockStatus` = `PAYMENT_PENDING` (timer QRIS 10 menit aktif) atau `LOCKED` (DP/Lunas terkonfirmasi).
   - Bernilai `NULL` untuk `UNPAID_HOLD` (slot Kuning tanpa DP) dan `RELEASED` (dibatalkan/expired/di-override).
   - Karena indeks `UNIQUE` memblokir dua baris non-null yang identik di level database engine, dua permintaan paralel pada milidetik yang sama dijamin hanya meloloskan tepat 1 transaksi.
2. **Override Aman untuk Slot Kuning (`UNPAID_HOLD`)**:
   - Saat Pelanggan B memulai pembayaran QRIS untuk slot Kuning milik Pelanggan A, sistem mengisi `activeLockKey` untuk slot Pelanggan B dan menyimpan referensi `overridingBookingId = bookingA.id`.
   - Pelanggan A baru berubah ke `OVERRIDDEN_CANCELLED` (+ notifikasi WA otomatis) saat webhook pembayaran QRIS Pelanggan B berstatus `PAID`.
   - Jika timer 10 menit Pelanggan B habis tanpa bayar, slot Pelanggan B dilepas (`activeLockKey = NULL`, status `EXPIRED`) dan slot Pelanggan A tetap utuh sebagai `UNPAID_HOLD`.
