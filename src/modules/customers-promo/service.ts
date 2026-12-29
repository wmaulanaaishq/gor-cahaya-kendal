import { z } from "zod";
import { prisma, ensureSqlitePragmas } from "@/shared/db/prisma";
import { AppError } from "@/shared/utils/api-response";
import {
  addDaysToDateStr,
  formatRupiah,
  generateCode,
  getDayOfWeekFromDateStr,
  getTodayWib,
} from "@/shared/utils/format";
import { resolveHourPrice } from "@/modules/courts-schedule/pricing";
import { createWhatsAppNotification } from "@/modules/booking-payment/whatsapp-adapter";

export const createVoucherSchema = z.object({
  code: z.string().min(3).max(30),
  title: z.string().min(3).max(120),
  discountType: z.enum(["PERCENT", "FIXED"]),
  discountValue: z.number().int().min(1),
  offPeakOnly: z.boolean().default(false),
  minTotal: z.number().int().min(0).default(0),
  maxQuota: z.number().int().min(1).default(50),
  validFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const createRecurringPlanSchema = z.object({
  customerName: z.string().min(2).max(100),
  customerPhone: z.string().min(8).max(20),
  courtId: z.string().min(1),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startHour: z.number().int().min(7).max(22),
  durationHours: z.number().int().min(1).max(4).default(2),
  weeksCount: z.number().int().min(2).max(12).default(4),
  paymentMethod: z.enum(["CASH", "QRIS"]).default("CASH"),
});

export async function listCustomersWithStats() {
  await ensureSqlitePragmas();

  const [users, bookings] = await Promise.all([
    prisma.user.findMany({
      where: { role: "CUSTOMER" },
      orderBy: { createdAt: "desc" },
    }),
    prisma.booking.findMany({
      where: { status: { notIn: ["EXPIRED", "OVERRIDDEN_CANCELLED"] } },
      include: { slots: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const map = new Map<
    string,
    {
      phone: string;
      name: string;
      email: string | null;
      isMember: boolean;
      totalBookings: number;
      totalHours: number;
      totalSpent: number;
      lastBookingDate: string | null;
    }
  >();

  for (const u of users) {
    map.set(u.phone, {
      phone: u.phone,
      name: u.name,
      email: u.email,
      isMember: u.isMember,
      totalBookings: 0,
      totalHours: 0,
      totalSpent: 0,
      lastBookingDate: null,
    });
  }

  for (const b of bookings) {
    const existing = map.get(b.customerPhone) ?? {
      phone: b.customerPhone,
      name: b.customerName,
      email: null,
      isMember: b.source === "RECURRING",
      totalBookings: 0,
      totalHours: 0,
      totalSpent: 0,
      lastBookingDate: null,
    };

    existing.totalBookings += 1;
    existing.totalHours += b.slots.length;
    existing.totalSpent += b.paidAmount;
    if (b.source === "RECURRING") existing.isMember = true;
    const slotDate = b.slots[0]?.playDate ?? null;
    if (slotDate && (!existing.lastBookingDate || slotDate > existing.lastBookingDate)) {
      existing.lastBookingDate = slotDate;
    }
    map.set(b.customerPhone, existing);
  }

  return Array.from(map.values()).sort((a, b) => b.totalBookings - a.totalBookings);
}

export async function listVouchers() {
  await ensureSqlitePragmas();
  return prisma.voucher.findMany({ orderBy: { createdAt: "desc" } });
}

export async function createVoucher(input: z.infer<typeof createVoucherSchema>) {
  await ensureSqlitePragmas();
  const code = input.code.trim().toUpperCase();
  const existing = await prisma.voucher.findUnique({ where: { code } });
  if (existing) throw new AppError("Kode voucher sudah digunakan.", 409, "DUPLICATE_CODE");

  return prisma.voucher.create({
    data: { ...input, code, isActive: true },
  });
}

export async function toggleVoucherStatus(id: string, isActive: boolean) {
  await ensureSqlitePragmas();
  return prisma.voucher.update({ where: { id }, data: { isActive } });
}

export async function validateVoucherForCheckout(params: {
  code: string;
  courtSubtotal: number;
  hasPeakHour: boolean;
}) {
  await ensureSqlitePragmas();
  const voucher = await prisma.voucher.findUnique({
    where: { code: params.code.trim().toUpperCase() },
  });
  if (!voucher || !voucher.isActive) {
    throw new AppError("Kode voucher tidak ditemukan atau nonaktif.", 404, "INVALID_VOUCHER");
  }
  const today = getTodayWib();
  if (today < voucher.validFrom || today > voucher.validUntil) {
    throw new AppError("Kode voucher sudah kedaluwarsa.", 400, "VOUCHER_EXPIRED");
  }
  if (voucher.usedCount >= voucher.maxQuota) {
    throw new AppError("Kuota voucher sudah habis.", 400, "VOUCHER_QUOTA_FULL");
  }
  if (voucher.offPeakOnly && params.hasPeakHour) {
    throw new AppError(
      "Voucher ini khusus untuk jam sepi (Pagi–Sore / non Peak Hour).",
      400,
      "VOUCHER_OFFPEAK_ONLY"
    );
  }
  if (params.courtSubtotal < voucher.minTotal) {
    throw new AppError(
      `Minimal transaksi sewa lapangan ${formatRupiah(voucher.minTotal)}.`,
      400,
      "VOUCHER_MIN_TOTAL"
    );
  }

  const discountAmount =
    voucher.discountType === "PERCENT"
      ? Math.round((params.courtSubtotal * voucher.discountValue) / 100)
      : Math.min(params.courtSubtotal, voucher.discountValue);

  return { voucher, discountAmount };
}

export async function createRecurringMemberPlan(
  input: z.infer<typeof createRecurringPlanSchema>
) {
  await ensureSqlitePragmas();
  const court = await prisma.court.findUnique({
    where: { id: input.courtId },
    include: { pricingRules: true },
  });
  if (!court) throw new AppError("Lapangan tidak ditemukan.", 404, "NOT_FOUND");
  if (court.status === "MAINTENANCE") {
    throw new AppError("Lapangan sedang perbaikan.", 400, "COURT_MAINTENANCE");
  }

  const hours = Array.from({ length: input.durationHours }, (_, i) => input.startHour + i);
  const dates = Array.from({ length: input.weeksCount }, (_, w) =>
    addDaysToDateStr(input.startDate, w * 7)
  );
  const dayOfWeek = getDayOfWeekFromDateStr(input.startDate);
  const today = getTodayWib();

  const planResult = await prisma.$transaction(async (tx) => {
    // Check for any conflicts across all requested weeks first!
    for (const d of dates) {
      const conflicts = await tx.bookingSlot.findMany({
        where: {
          courtId: court.id,
          playDate: d,
          startHour: { in: hours },
          lockStatus: { in: ["LOCKED", "PAYMENT_PENDING"] },
        },
      });
      if (conflicts.length > 0) {
        throw new AppError(
          `Jadwal bentrok pada tanggal ${d} jam ${conflicts[0].startHour}:00. Pilih hari/lapangan lain.`,
          409,
          "RECURRING_CONFLICT"
        );
      }
    }

    const plan = await tx.recurringPlan.create({
      data: {
        customerName: input.customerName.trim(),
        customerPhone: input.customerPhone.trim(),
        courtId: court.id,
        dayOfWeek,
        startHour: input.startHour,
        durationHours: input.durationHours,
        weeksCount: input.weeksCount,
        startDate: input.startDate,
        status: "ACTIVE",
      },
    });

    const createdBookings = [];
    for (const d of dates) {
      const priced = hours.map((h) => {
        const r = resolveHourPrice(court, court.pricingRules, d, h);
        return { startHour: h, endHour: h + 1, unitPrice: r.pricePerHour, isPeak: r.isPeak };
      });
      const subtotal = priced.reduce((sum, s) => sum + s.unitPrice, 0);
      const code = generateCode("MBR");

      const booking = await tx.booking.create({
        data: {
          bookingCode: code,
          customerName: input.customerName.trim(),
          customerPhone: input.customerPhone.trim(),
          source: "RECURRING",
          status: "PAID",
          paymentOption: input.paymentMethod === "QRIS" ? "QRIS_FULL" : "CASH_FULL",
          courtSubtotal: subtotal,
          totalAmount: subtotal,
          dpRequired: Math.round(subtotal * 0.5),
          paidAmount: subtotal,
          remainingBalance: 0,
          recurringPlanId: plan.id,
          slots: {
            create: priced.map((s) => ({
              courtId: court.id,
              playDate: d,
              startHour: s.startHour,
              endHour: s.endHour,
              unitPrice: s.unitPrice,
              isPeak: s.isPeak,
              lockStatus: "LOCKED",
              activeLockKey: `${court.id}_${d}_${s.startHour}`,
            })),
          },
          payments: {
            create: {
              orderRef: generateCode("MBRPAY"),
              type: "FULL",
              method: input.paymentMethod,
              amount: subtotal,
              status: "PAID",
              paidAt: new Date(),
            },
          },
        },
      });

      await tx.cashLedger.create({
        data: {
          entryDate: today,
          direction: "INCOME",
          category: "BOOKING_SETTLEMENT",
          paymentMethod: input.paymentMethod,
          amount: subtotal,
          description: `Paket Member Rutin ${code} (${input.customerName}, ${d})`,
          bookingId: booking.id,
        },
      });

      createdBookings.push(booking);
    }

    return { plan, createdBookings };
  });

  await createWhatsAppNotification({
    bookingId: planResult.createdBookings[0]?.id ?? null,
    recipientName: input.customerName,
    recipientPhone: input.customerPhone,
    eventType: "BOOKING_CREATED",
    message: `Halo ${input.customerName}, jadwal Member Rutin Anda di ${court.name} sebanyak ${input.weeksCount} minggu mulai ${input.startDate} (${String(input.startHour).padStart(2, "0")}:00) telah aktif dan TERKUNCI.`,
  });

  return planResult;
}

export async function listRecurringPlans() {
  await ensureSqlitePragmas();
  return prisma.recurringPlan.findMany({
    include: {
      court: true,
      bookings: { orderBy: { createdAt: "asc" }, select: { id: true, bookingCode: true, status: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function listNotificationLogs(limit = 50) {
  await ensureSqlitePragmas();
  return prisma.notificationLog.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    include: { booking: { select: { bookingCode: true } } },
  });
}
