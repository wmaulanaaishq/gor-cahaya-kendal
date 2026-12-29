import { z } from "zod";
import { prisma, ensureSqlitePragmas } from "@/shared/db/prisma";
import { AppError } from "@/shared/utils/api-response";
import {
  buildSlotStartTimestamp,
  formatFullDateId,
  formatHourRange,
  formatRupiah,
  getTodayWib,
} from "@/shared/utils/format";
import { expirePendingBookings } from "@/modules/courts-schedule/service";
import { resolveHourPrice } from "@/modules/courts-schedule/pricing";
import { createWhatsAppNotification } from "@/modules/booking-payment/whatsapp-adapter";
import type { SessionPayload } from "@/modules/auth/session";

export const rescheduleSchema = z.object({
  targetCourtId: z.string().min(1),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  targetStartHours: z.array(z.number().int().min(0).max(23)).min(1),
});

export const cancelBookingSchema = z.object({
  dpDisposition: z.enum(["FORFEITED", "REFUNDED"]).optional().default("FORFEITED"),
  reason: z.string().max(250).optional().default("Dibatalkan oleh pengguna"),
});

export async function rescheduleBooking(
  bookingId: string,
  input: z.infer<typeof rescheduleSchema>,
  actor: SessionPayload
) {
  await ensureSqlitePragmas();
  await expirePendingBookings();

  const isStaff = actor.role === "ADMIN" || actor.role === "OWNER";
  const venue = await prisma.venueSetting.findUnique({ where: { id: "default" } });
  const maxReschedule = venue?.maxRescheduleCount ?? 1;
  const minHoursBefore = venue?.rescheduleMinHours ?? 24;

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      slots: { include: { court: true }, orderBy: { startHour: "asc" } },
    },
  });

  if (!booking) throw new AppError("Booking tidak ditemukan.", 404, "NOT_FOUND");
  if (!isStaff && booking.userId !== actor.userId && booking.customerPhone !== actor.phone) {
    throw new AppError("Anda tidak berhak mengubah jadwal booking ini.", 403, "FORBIDDEN");
  }

  if (!["LOCKED_DP", "PAID", "UNPAID_HOLD"].includes(booking.status)) {
    throw new AppError("Booking dengan status ini tidak dapat di-reschedule.", 400, "INVALID_STATUS");
  }

  const targetHours = Array.from(new Set(input.targetStartHours)).sort((a, b) => a - b);
  if (targetHours.length !== booking.slots.length) {
    throw new AppError(
      `Jumlah sesi tujuan (${targetHours.length} jam) harus setara dengan durasi awal (${booking.slots.length} jam).`,
      400,
      "DURATION_MISMATCH"
    );
  }

  if (!isStaff) {
    if (booking.rescheduleCount >= maxReschedule) {
      throw new AppError(
        `Batas reschedule mandiri maksimal ${maxReschedule} kali per transaksi sudah tercapai.`,
        400,
        "RESCHEDULE_LIMIT_REACHED"
      );
    }
    const earliestSlot = booking.slots[0];
    if (earliestSlot) {
      const startTs = buildSlotStartTimestamp(earliestSlot.playDate, earliestSlot.startHour);
      const diffHours = (startTs.getTime() - Date.now()) / (1000 * 60 * 60);
      if (diffHours < minHoursBefore) {
        throw new AppError(
          `Reschedule mandiri maksimal dilakukan H-1 (${minHoursBefore} jam sebelum jadwal bermain). Hubungi Admin GOR untuk bantuan.`,
          400,
          "RESCHEDULE_TOO_LATE"
        );
      }
    }
  }

  const targetCourt = await prisma.court.findUnique({
    where: { id: input.targetCourtId },
    include: { pricingRules: true },
  });
  if (!targetCourt) throw new AppError("Lapangan tujuan tidak ditemukan.", 404, "COURT_NOT_FOUND");
  if (targetCourt.status === "MAINTENANCE") {
    throw new AppError("Lapangan tujuan sedang perbaikan.", 400, "COURT_MAINTENANCE");
  }

  const newPricedSlots = targetHours.map((h) => {
    const p = resolveHourPrice(targetCourt, targetCourt.pricingRules, input.targetDate, h);
    return {
      startHour: h,
      endHour: h + 1,
      unitPrice: p.pricePerHour,
      isPeak: p.isPeak,
    };
  });
  const newCourtSubtotal = newPricedSlots.reduce((sum, s) => sum + s.unitPrice, 0);
  const priceDifference = newCourtSubtotal - booking.courtSubtotal;

  const newTotalAmount = Math.max(
    0,
    newCourtSubtotal - booking.discountAmount + booking.addOnSubtotal
  );
  const newRemainingBalance = Math.max(0, newTotalAmount - booking.paidAmount);
  const newStatus =
    booking.status === "UNPAID_HOLD"
      ? "UNPAID_HOLD"
      : newRemainingBalance === 0
        ? "PAID"
        : "LOCKED_DP";

  const updated = await prisma.$transaction(async (tx) => {
    // Check target slots are completely AVAILABLE (Green — no LOCKED, PAYMENT_PENDING, or UNPAID_HOLD from others)
    const conflicts = await tx.bookingSlot.findMany({
      where: {
        bookingId: { not: booking.id },
        courtId: targetCourt.id,
        playDate: input.targetDate,
        startHour: { in: targetHours },
        lockStatus: { in: ["LOCKED", "PAYMENT_PENDING", "UNPAID_HOLD"] },
      },
    });

    if (conflicts.length > 0) {
      throw new AppError(
        `Slot tujuan ${formatHourRange(conflicts[0].startHour, conflicts[0].endHour)} tidak kosong. Reschedule hanya diizinkan ke slot Tersedia (Hijau).`,
        409,
        "TARGET_SLOT_UNAVAILABLE"
      );
    }

    // Remove old slots (releases old activeLockKey)
    await tx.bookingSlot.deleteMany({ where: { bookingId: booking.id } });

    const lockStatus = booking.status === "UNPAID_HOLD" ? "UNPAID_HOLD" : "LOCKED";
    const useActiveKey = lockStatus === "LOCKED";

    return tx.booking.update({
      where: { id: booking.id },
      data: {
        courtSubtotal: newCourtSubtotal,
        totalAmount: newTotalAmount,
        remainingBalance: newRemainingBalance,
        status: newStatus,
        rescheduleCount: { increment: 1 },
        slots: {
          create: newPricedSlots.map((s) => ({
            courtId: targetCourt.id,
            playDate: input.targetDate,
            startHour: s.startHour,
            endHour: s.endHour,
            unitPrice: s.unitPrice,
            isPeak: s.isPeak,
            lockStatus,
            activeLockKey: useActiveKey
              ? `${targetCourt.id}_${input.targetDate}_${s.startHour}`
              : null,
          })),
        },
      },
      include: { slots: { include: { court: true }, orderBy: { startHour: "asc" } } },
    });
  }, { maxWait: 10000, timeout: 20000 });

  const rangeStr = formatHourRange(targetHours[0], targetHours[targetHours.length - 1] + 1);
  const diffNote =
    priceDifference > 0
      ? ` Selisih tarif +${formatRupiah(priceDifference)} ditambahkan ke sisa tagihan kasir.`
      : "";

  await createWhatsAppNotification({
    bookingId: updated.id,
    recipientName: updated.customerName,
    recipientPhone: updated.customerPhone,
    eventType: "RESCHEDULED",
    message: `Halo ${updated.customerName}, jadwal booking ${updated.bookingCode} berhasil dipindahkan ke ${targetCourt.name} pada ${formatFullDateId(input.targetDate)} (${rangeStr}).${diffNote} Sisa tagihan di kasir: ${formatRupiah(updated.remainingBalance)}.`,
  });

  return { booking: updated, priceDifference };
}

export async function cancelBooking(
  bookingId: string,
  input: z.infer<typeof cancelBookingSchema>,
  actor: SessionPayload
) {
  await ensureSqlitePragmas();
  const isStaff = actor.role === "ADMIN" || actor.role === "OWNER";

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { slots: true, addOns: true },
  });

  if (!booking) throw new AppError("Booking tidak ditemukan.", 404, "NOT_FOUND");
  if (!isStaff && booking.userId !== actor.userId && booking.customerPhone !== actor.phone) {
    throw new AppError("Anda tidak berhak membatalkan booking ini.", 403, "FORBIDDEN");
  }
  if (["CANCELLED", "EXPIRED", "OVERRIDDEN_CANCELLED", "COMPLETED"].includes(booking.status)) {
    throw new AppError("Booking ini sudah selesai atau dibatalkan.", 400, "ALREADY_CLOSED");
  }

  // Only staff can mark REFUNDED; customers default to FORFEITED per GOR policy
  const disposition: "NONE" | "FORFEITED" | "REFUNDED" =
    booking.paidAmount === 0
      ? "NONE"
      : isStaff && input.dpDisposition === "REFUNDED"
        ? "REFUNDED"
        : "FORFEITED";

  const updated = await prisma.$transaction(async (tx) => {
    const cancelled = await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: "CANCELLED",
        dpDisposition: disposition,
        cancelReason: input.reason,
        remainingBalance: 0,
        expiredAt: null,
      },
    });

    await tx.bookingSlot.updateMany({
      where: { bookingId: booking.id },
      data: { lockStatus: "RELEASED", activeLockKey: null },
    });

    await tx.payment.updateMany({
      where: { bookingId: booking.id, status: "PENDING" },
      data: { status: "EXPIRED" },
    });

    // Restore add-on stock if not already returned
    for (const addon of booking.addOns) {
      if (addon.category === "SHUTTLECOCK" || addon.rentalStatus !== "RETURNED") {
        await tx.inventoryItem.update({
          where: { id: addon.inventoryItemId },
          data: { availableStock: { increment: addon.quantity } },
        });
      }
    }

    // Accounting treatment of DP (zero double-counting!)
    if (booking.paidAmount > 0) {
      if (disposition === "FORFEITED") {
        // Reclassify existing DP/Booking income entries as DP_FORFEITED so Profit/Loss shows DP Hangus accurately
        const updatedLedger = await tx.cashLedger.updateMany({
          where: {
            bookingId: booking.id,
            direction: "INCOME",
            category: { in: ["BOOKING_DP", "BOOKING_SETTLEMENT"] },
          },
          data: {
            category: "DP_FORFEITED",
            description: `Pendapatan DP Hangus — Booking ${booking.bookingCode} (${booking.customerName})`,
          },
        });
        if (updatedLedger.count === 0) {
          await tx.cashLedger.create({
            data: {
              entryDate: getTodayWib(),
              direction: "INCOME",
              category: "DP_FORFEITED",
              paymentMethod: "QRIS",
              amount: booking.paidAmount,
              description: `Pendapatan DP Hangus — Booking ${booking.bookingCode} (${booking.customerName})`,
              bookingId: booking.id,
            },
          });
        }
      } else if (disposition === "REFUNDED") {
        await tx.payment.create({
          data: {
            bookingId: booking.id,
            orderRef: `REF-${Date.now().toString().slice(-8)}`,
            type: "REFUND",
            method: "CASH",
            amount: booking.paidAmount,
            status: "REFUNDED",
            paidAt: new Date(),
          },
        });
        await tx.cashLedger.create({
          data: {
            entryDate: getTodayWib(),
            direction: "EXPENSE",
            category: "DP_REFUND",
            paymentMethod: "CASH",
            amount: booking.paidAmount,
            description: `Refund DP Pembatalan Booking ${booking.bookingCode} (${booking.customerName})`,
            bookingId: booking.id,
          },
        });
      }
    }

    return cancelled;
  }, { maxWait: 10000, timeout: 20000 });

  const dpText =
    disposition === "FORFEITED"
      ? ` Dana DP sebesar ${formatRupiah(booking.paidAmount)} dinyatakan Hangus sesuai kebijakan GOR.`
      : disposition === "REFUNDED"
        ? ` Dana DP sebesar ${formatRupiah(booking.paidAmount)} dicatat sebagai Refund.`
        : "";

  await createWhatsAppNotification({
    bookingId: updated.id,
    recipientName: updated.customerName,
    recipientPhone: updated.customerPhone,
    eventType: "CANCELLED",
    message: `Halo ${updated.customerName}, booking ${updated.bookingCode} telah dibatalkan dan slot dikembalikan menjadi Tersedia.${dpText}`,
  });

  return updated;
}
