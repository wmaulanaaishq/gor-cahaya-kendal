import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function getTodayWib(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "12";
  const d = parts.find((p) => p.type === "day")?.value ?? "29";
  return `${y}-${m}-${d}`;
}

function addDays(dateStr: string, offset: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offset));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

async function main() {
  console.log("Seeding database GOR Cahaya Kendal (4 Lapangan)...");

  // 1. Venue Settings
  await prisma.venueSetting.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      venueName: "GOR Cahaya Kendal",
      address: "Jl. Raya Soekarno-Hatta No. 88, Patebon, Kendal, Jawa Tengah",
      city: "Kabupaten Kendal, Jawa Tengah",
      description:
        "GOR Badminton indoor modern di Kendal dengan 4 lapangan berstandar turnamen (3 lapangan karpet vinyl & 1 lapangan kayu parket), pencahayaan LED anti-silau, parkir luas, kantin, serta layanan sewa raket dan penjualan shuttlecock di tempat.",
      rules:
        "1. Wajib memakai sepatu badminton bersih (non-marking) saat memasuki lapangan.\n2. Pesanan Tanpa DP (status Kuning) dapat diambil alih otomatis (override) oleh pelanggan yang membayar DP via QRIS terlebih dahulu.\n3. Perubahan jadwal mandiri (reschedule) maksimal 1x per transaksi dan paling lambat H-1 sebelum bermain.\n4. Harap datang 10 menit sebelum sesi dimulai dan menjaga kebersihan area lapangan.",
      openHour: 7,
      closeHour: 23,
      dpPercent: 50,
      holdMinutes: 10,
      rescheduleMinHours: 24,
      maxRescheduleCount: 1,
      whatsappAdmin: "6281234567890",
    },
  });

  // 2. Demo Users (Customer, Admin/Kasir, Owner)
  const defaultHash = await bcrypt.hash("password123", 10);

  const owner = await prisma.user.upsert({
    where: { email: "owner@gor.test" },
    update: {},
    create: {
      name: "Ridan Hari Prakoso",
      email: "owner@gor.test",
      phone: "081234567890",
      passwordHash: defaultHash,
      role: "OWNER",
    },
  });

  const admin = await prisma.user.upsert({
    where: { email: "kasir@gor.test" },
    update: {},
    create: {
      name: "Alwy Ma'shum (Kasir)",
      email: "kasir@gor.test",
      phone: "081298765432",
      passwordHash: defaultHash,
      role: "ADMIN",
    },
  });

  const customer1 = await prisma.user.upsert({
    where: { email: "pelanggan@gor.test" },
    update: {},
    create: {
      name: "Dimas Pratama",
      email: "pelanggan@gor.test",
      phone: "085612345678",
      passwordHash: defaultHash,
      role: "CUSTOMER",
      isMember: true,
    },
  });

  const customer2 = await prisma.user.upsert({
    where: { email: "budi@gor.test" },
    update: {},
    create: {
      name: "Budi Santoso",
      email: "budi@gor.test",
      phone: "085798761234",
      passwordHash: defaultHash,
      role: "CUSTOMER",
    },
  });

  // 3. 4 Courts (Sesuai permintaan user: jumlah lapangan 4)
  const courtsData = [
    {
      code: "LAP-1",
      name: "Lapangan 1 (Karpet BWF)",
      surfaceType: "Karpet Vinyl BWF",
      description: "Karpet vinyl standar BWF 4.5mm dengan daya cengkeram optimal dan lampu LED turnamen.",
      imageUrl: "/images/courts/court-1.jpg",
      displayOrder: 1,
      basePrice: 35000,
      rules: [
        { label: "Weekday Pagi–Sore", dayType: "WEEKDAY", startHour: 7, endHour: 18, pricePerHour: 35000, isPeak: false },
        { label: "Weekday Peak Malam", dayType: "WEEKDAY", startHour: 18, endHour: 23, pricePerHour: 50000, isPeak: true },
        { label: "Weekend Pagi–Sore", dayType: "WEEKEND", startHour: 7, endHour: 18, pricePerHour: 45000, isPeak: false },
        { label: "Weekend Peak Malam", dayType: "WEEKEND", startHour: 18, endHour: 23, pricePerHour: 60000, isPeak: true },
      ],
    },
    {
      code: "LAP-2",
      name: "Lapangan 2 (Karpet BWF)",
      surfaceType: "Karpet Vinyl BWF",
      description: "Karpet vinyl premium anti-slip ideal untuk sparing ganda dan latihan klub rutin.",
      imageUrl: "/images/courts/court-2.jpg",
      displayOrder: 2,
      basePrice: 35000,
      rules: [
        { label: "Weekday Pagi–Sore", dayType: "WEEKDAY", startHour: 7, endHour: 18, pricePerHour: 35000, isPeak: false },
        { label: "Weekday Peak Malam", dayType: "WEEKDAY", startHour: 18, endHour: 23, pricePerHour: 50000, isPeak: true },
        { label: "Weekend Pagi–Sore", dayType: "WEEKEND", startHour: 7, endHour: 18, pricePerHour: 45000, isPeak: false },
        { label: "Weekend Peak Malam", dayType: "WEEKEND", startHour: 18, endHour: 23, pricePerHour: 60000, isPeak: true },
      ],
    },
    {
      code: "LAP-3",
      name: "Lapangan 3 (Karpet Vinyl)",
      surfaceType: "Karpet Vinyl Standar",
      description: "Lapangan karpet vinyl nyaman untuk permainan santai, komunitas kantor, dan keluarga.",
      imageUrl: "/images/courts/court-3.jpg",
      displayOrder: 3,
      basePrice: 35000,
      rules: [
        { label: "Weekday Pagi–Sore", dayType: "WEEKDAY", startHour: 7, endHour: 18, pricePerHour: 35000, isPeak: false },
        { label: "Weekday Peak Malam", dayType: "WEEKDAY", startHour: 18, endHour: 23, pricePerHour: 45000, isPeak: true },
        { label: "Weekend Pagi–Sore", dayType: "WEEKEND", startHour: 7, endHour: 18, pricePerHour: 40000, isPeak: false },
        { label: "Weekend Peak Malam", dayType: "WEEKEND", startHour: 18, endHour: 23, pricePerHour: 55000, isPeak: true },
      ],
    },
    {
      code: "LAP-4",
      name: "Lapangan 4 (Kayu Parket)",
      surfaceType: "Kayu Parket",
      description: "Lantai kayu parket solid terawat dengan tarif lebih hemat, cocok untuk latihan rutin.",
      imageUrl: "/images/courts/court-4.jpg",
      displayOrder: 4,
      basePrice: 30000,
      rules: [
        { label: "Weekday Pagi–Sore", dayType: "WEEKDAY", startHour: 7, endHour: 18, pricePerHour: 30000, isPeak: false },
        { label: "Weekday Peak Malam", dayType: "WEEKDAY", startHour: 18, endHour: 23, pricePerHour: 40000, isPeak: true },
        { label: "Weekend Pagi–Sore", dayType: "WEEKEND", startHour: 7, endHour: 18, pricePerHour: 35000, isPeak: false },
        { label: "Weekend Peak Malam", dayType: "WEEKEND", startHour: 18, endHour: 23, pricePerHour: 45000, isPeak: true },
      ],
    },
  ];

  const courts: Array<{ id: string; code: string; name: string }> = [];
  for (const c of courtsData) {
    const court = await prisma.court.upsert({
      where: { code: c.code },
      update: {
        name: c.name,
        surfaceType: c.surfaceType,
        description: c.description,
        imageUrl: c.imageUrl,
        displayOrder: c.displayOrder,
        basePrice: c.basePrice,
      },
      create: {
        code: c.code,
        name: c.name,
        surfaceType: c.surfaceType,
        description: c.description,
        imageUrl: c.imageUrl,
        displayOrder: c.displayOrder,
        basePrice: c.basePrice,
      },
    });
    const ruleCount = await prisma.pricingRule.count({ where: { courtId: court.id } });
    if (ruleCount === 0) {
      await prisma.pricingRule.createMany({
        data: c.rules.map((r) => ({ ...r, courtId: court.id })),
      });
    }
    courts.push(court);
  }

  // 4. Inventory Items (Raket & Shuttlecock)
  const itemsData = [
    {
      sku: "RKT-YNX-01",
      name: "Sewa Raket Yonex Astrox (Graphite)",
      category: "RACKET",
      unit: "raket/sesi",
      price: 15000,
      totalStock: 10,
      availableStock: 9,
    },
    {
      sku: "RKT-LIN-02",
      name: "Sewa Raket Li-Ning Standar",
      category: "RACKET",
      unit: "raket/sesi",
      price: 10000,
      totalStock: 12,
      availableStock: 12,
    },
    {
      sku: "KCK-SLP-01",
      name: "Shuttlecock JP Gold (1 Slop / 12 pcs)",
      category: "SHUTTLECOCK",
      unit: "slop",
      price: 110000,
      totalStock: 40,
      availableStock: 36,
    },
    {
      sku: "KCK-SLP-02",
      name: "Shuttlecock Garuda Merah (1 Slop / 12 pcs)",
      category: "SHUTTLECOCK",
      unit: "slop",
      price: 95000,
      totalStock: 35,
      availableStock: 32,
    },
    {
      sku: "KCK-PCS-01",
      name: "Shuttlecock Eceran (Satuan)",
      category: "SHUTTLECOCK",
      unit: "biji",
      price: 10000,
      totalStock: 120,
      availableStock: 108,
    },
  ];

  const items: Array<{ id: string; sku: string; name: string }> = [];
  for (const item of itemsData) {
    const inv = await prisma.inventoryItem.upsert({
      where: { sku: item.sku },
      update: {},
      create: item,
    });
    items.push(inv);
  }

  // 5. Vouchers (Modul 6)
  const today = getTodayWib();
  const nextMonth = addDays(today, 45);
  await prisma.voucher.upsert({
    where: { code: "PAGIHEMAT" },
    update: {},
    create: {
      code: "PAGIHEMAT",
      title: "Diskon 20% Khusus Jam Sepi (Pagi–Sore)",
      discountType: "PERCENT",
      discountValue: 20,
      offPeakOnly: true,
      minTotal: 30000,
      maxQuota: 50,
      usedCount: 4,
      validFrom: addDays(today, -15),
      validUntil: nextMonth,
      isActive: true,
    },
  });
  await prisma.voucher.upsert({
    where: { code: "MEMBER15K" },
    update: {},
    create: {
      code: "MEMBER15K",
      title: "Potongan Rp 15.000 Main Minimal 2 Jam",
      discountType: "FIXED",
      discountValue: 15000,
      offPeakOnly: false,
      minTotal: 70000,
      maxQuota: 100,
      usedCount: 8,
      validFrom: addDays(today, -15),
      validUntil: nextMonth,
      isActive: true,
    },
  });

  // 6. Seed Sample Bookings, POS, Expenses & Ledger (only if empty)
  const existingBookings = await prisma.booking.count();
  if (existingBookings === 0) {
    const tomorrow = addDays(today, 1);
    const yesterday = addDays(today, -1);
    const twoDaysAgo = addDays(today, -2);
    const threeDaysAgo = addDays(today, -3);

    // A) Today Booking 1: LOCKED_DP (Merah) — siap dilunasi di POS Kasir hari ini!
    const bTodayLocked = await prisma.booking.create({
      data: {
        bookingCode: "GCK-TODAY-01",
        userId: customer1.id,
        customerName: customer1.name,
        customerPhone: customer1.phone,
        source: "ONLINE",
        status: "LOCKED_DP",
        paymentOption: "QRIS_DP",
        courtSubtotal: 100000,
        addOnSubtotal: 15000,
        totalAmount: 115000,
        dpRequired: 50000,
        paidAmount: 50000,
        remainingBalance: 65000,
        slots: {
          create: [
            {
              courtId: courts[0].id,
              playDate: today,
              startHour: 19,
              endHour: 20,
              unitPrice: 50000,
              isPeak: true,
              lockStatus: "LOCKED",
              activeLockKey: `${courts[0].id}_${today}_19`,
            },
            {
              courtId: courts[0].id,
              playDate: today,
              startHour: 20,
              endHour: 21,
              unitPrice: 50000,
              isPeak: true,
              lockStatus: "LOCKED",
              activeLockKey: `${courts[0].id}_${today}_20`,
            },
          ],
        },
        addOns: {
          create: [
            {
              inventoryItemId: items[0].id,
              itemName: items[0].name,
              category: "RACKET",
              quantity: 1,
              unitPrice: 15000,
              subtotal: 15000,
              rentalStatus: "BORROWED",
              borrowedAt: new Date(),
            },
          ],
        },
        payments: {
          create: {
            orderRef: "QRIS-SEED-001",
            type: "DP",
            method: "QRIS",
            amount: 50000,
            status: "PAID",
            paidAt: new Date(),
          },
        },
      },
    });

    await prisma.cashLedger.create({
      data: {
        entryDate: today,
        direction: "INCOME",
        category: "BOOKING_DP",
        paymentMethod: "QRIS",
        amount: 50000,
        description: `DP QRIS Booking ${bTodayLocked.bookingCode} (${customer1.name})`,
        bookingId: bTodayLocked.id,
      },
    });

    // B) Today Booking 2: UNPAID_HOLD (Kuning — Tanpa DP, bisa di-override via QRIS!)
    await prisma.booking.create({
      data: {
        bookingCode: "GCK-HOLD-02",
        userId: customer2.id,
        customerName: customer2.name,
        customerPhone: customer2.phone,
        source: "ONLINE",
        status: "UNPAID_HOLD",
        paymentOption: "PAY_AT_VENUE",
        courtSubtotal: 50000,
        totalAmount: 50000,
        dpRequired: 25000,
        paidAmount: 0,
        remainingBalance: 50000,
        slots: {
          create: [
            {
              courtId: courts[1].id,
              playDate: today,
              startHour: 19,
              endHour: 20,
              unitPrice: 50000,
              isPeak: true,
              lockStatus: "UNPAID_HOLD",
              activeLockKey: null,
            },
          ],
        },
      },
    });

    // C) Tomorrow Booking: LOCKED_DP (agar Pelanggan bisa langsung uji fitur Reschedule H-1!)
    const bTomorrow = await prisma.booking.create({
      data: {
        bookingCode: "GCK-BESOK-03",
        userId: customer1.id,
        customerName: customer1.name,
        customerPhone: customer1.phone,
        source: "ONLINE",
        status: "LOCKED_DP",
        paymentOption: "QRIS_DP",
        courtSubtotal: 35000,
        totalAmount: 35000,
        dpRequired: 17500,
        paidAmount: 17500,
        remainingBalance: 17500,
        slots: {
          create: [
            {
              courtId: courts[2].id,
              playDate: addDays(today, 2),
              startHour: 15,
              endHour: 16,
              unitPrice: 35000,
              isPeak: false,
              lockStatus: "LOCKED",
              activeLockKey: `${courts[2].id}_${addDays(today, 2)}_15`,
            },
          ],
        },
        payments: {
          create: {
            orderRef: "QRIS-SEED-003",
            type: "DP",
            method: "QRIS",
            amount: 17500,
            status: "PAID",
            paidAt: new Date(),
          },
        },
      },
    });

    await prisma.cashLedger.create({
      data: {
        entryDate: today,
        direction: "INCOME",
        category: "BOOKING_DP",
        paymentMethod: "QRIS",
        amount: 17500,
        description: `DP QRIS Booking ${bTomorrow.bookingCode} (${customer1.name})`,
        bookingId: bTomorrow.id,
      },
    });

    // D) Tomorrow UNPAID_HOLD (Kuning) on Court 2 so tomorrow also demonstrates Override
    await prisma.booking.create({
      data: {
        bookingCode: "GCK-HOLD-04",
        userId: customer2.id,
        customerName: "Andi Wijaya",
        customerPhone: "081355443322",
        source: "WHATSAPP",
        status: "UNPAID_HOLD",
        paymentOption: "PAY_AT_VENUE",
        courtSubtotal: 50000,
        totalAmount: 50000,
        dpRequired: 25000,
        paidAmount: 0,
        remainingBalance: 50000,
        slots: {
          create: [
            {
              courtId: courts[1].id,
              playDate: tomorrow,
              startHour: 20,
              endHour: 21,
              unitPrice: 50000,
              isPeak: true,
              lockStatus: "UNPAID_HOLD",
              activeLockKey: null,
            },
          ],
        },
      },
    });

    // E) Historical Completed Bookings (untuk grafik Occupancy Rate & Laporan Keuangan)
    const historicalSamples = [
      { date: yesterday, courtIdx: 0, hours: [18, 19, 20], name: "PB Kendal Jaya", phone: "081122334455", method: "QRIS", price: 50000 },
      { date: yesterday, courtIdx: 1, hours: [19, 20], name: "Dimas Pratama", phone: customer1.phone, method: "CASH", price: 50000 },
      { date: yesterday, courtIdx: 2, hours: [9, 10], name: "Komunitas Pagi Kendal", phone: "081277889900", method: "QRIS", price: 35000 },
      { date: twoDaysAgo, courtIdx: 0, hours: [19, 20, 21], name: "PB Cahaya Muda", phone: "085211223344", method: "QRIS", price: 50000 },
      { date: twoDaysAgo, courtIdx: 3, hours: [16, 17], name: "Budi Santoso", phone: customer2.phone, method: "CASH", price: 30000 },
      { date: threeDaysAgo, courtIdx: 1, hours: [18, 19], name: "Siti Rahmawati", phone: "085644556677", method: "QRIS", price: 50000 },
      { date: threeDaysAgo, courtIdx: 2, hours: [20, 21], name: "Rizky Hidayat", phone: "081399887766", method: "CASH", price: 45000 },
    ];

    let idx = 10;
    for (const s of historicalSamples) {
      idx++;
      const total = s.hours.length * s.price;
      const b = await prisma.booking.create({
        data: {
          bookingCode: `GCK-HIST-${idx}`,
          customerName: s.name,
          customerPhone: s.phone,
          source: "ONLINE",
          status: "COMPLETED",
          paymentOption: s.method === "QRIS" ? "QRIS_FULL" : "CASH_FULL",
          courtSubtotal: total,
          totalAmount: total,
          dpRequired: Math.round(total * 0.5),
          paidAmount: total,
          remainingBalance: 0,
          slots: {
            create: s.hours.map((h) => ({
              courtId: courts[s.courtIdx].id,
              playDate: s.date,
              startHour: h,
              endHour: h + 1,
              unitPrice: s.price,
              isPeak: h >= 18,
              lockStatus: "LOCKED",
              activeLockKey: `${courts[s.courtIdx].id}_${s.date}_${h}`,
            })),
          },
          payments: {
            create: {
              orderRef: `PAY-HIST-${idx}`,
              type: "FULL",
              method: s.method,
              amount: total,
              status: "PAID",
              paidAt: new Date(),
            },
          },
        },
      });
      await prisma.cashLedger.create({
        data: {
          entryDate: s.date,
          direction: "INCOME",
          category: "BOOKING_SETTLEMENT",
          paymentMethod: s.method,
          amount: total,
          description: `Pelunasan Sewa Lapangan ${b.bookingCode} (${s.name})`,
          bookingId: b.id,
        },
      });
    }

    // F) Sample Walk-in Shuttlecock Sale
    const posSale = await prisma.posSale.create({
      data: {
        receiptCode: "POS-SEED-001",
        customerName: "Pengunjung Walk-In",
        paymentMethod: "CASH",
        totalAmount: 110000,
        cashierId: admin.id,
        items: {
          create: {
            inventoryItemId: items[2].id,
            itemName: items[2].name,
            category: "SHUTTLECOCK",
            quantity: 1,
            unitPrice: 110000,
            subtotal: 110000,
            rentalStatus: "NA",
          },
        },
      },
    });
    await prisma.cashLedger.create({
      data: {
        entryDate: yesterday,
        direction: "INCOME",
        category: "SHUTTLECOCK_SALE",
        paymentMethod: "CASH",
        amount: 110000,
        description: `Penjualan POS ${posSale.receiptCode} — ${items[2].name}`,
        posSaleId: posSale.id,
      },
    });

    // G) Sample Operational Expenses
    const exp1 = await prisma.expense.create({
      data: {
        category: "LISTRIK_LAMPU",
        description: "Token Listrik Lampu Arena GOR (Mingguan)",
        amount: 250000,
        expenseDate: twoDaysAgo,
        recordedById: owner.id,
      },
    });
    await prisma.cashLedger.create({
      data: {
        entryDate: twoDaysAgo,
        direction: "EXPENSE",
        category: "OPERATIONAL_EXPENSE",
        paymentMethod: "CASH",
        amount: 250000,
        description: exp1.description,
        expenseId: exp1.id,
      },
    });

    const exp2 = await prisma.expense.create({
      data: {
        category: "KEBERSIHAN",
        description: "Perlengkapan pel lantai karpet & kebersihan toilet",
        amount: 85000,
        expenseDate: yesterday,
        recordedById: admin.id,
      },
    });
    await prisma.cashLedger.create({
      data: {
        entryDate: yesterday,
        direction: "EXPENSE",
        category: "OPERATIONAL_EXPENSE",
        paymentMethod: "CASH",
        amount: 85000,
        description: exp2.description,
        expenseId: exp2.id,
      },
    });

    // H) Sample Notification Logs
    await prisma.notificationLog.create({
      data: {
        bookingId: bTodayLocked.id,
        recipientName: customer1.name,
        recipientPhone: customer1.phone,
        eventType: "QRIS_PAID",
        message: `Halo ${customer1.name}, pembayaran DP Rp 50.000 untuk booking ${bTodayLocked.bookingCode} (Lapangan 1, 19:00-21:00) telah terverifikasi. Slot Anda kini TERKUNCI.`,
        status: "SIMULATED",
        waLink: `https://wa.me/6285612345678`,
      },
    });
  }

  console.log("Seed selesai! Akun demo: owner@gor.test, kasir@gor.test, pelanggan@gor.test (password: password123)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
