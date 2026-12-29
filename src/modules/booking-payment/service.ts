import { z } from "zod";
import { prisma, ensureSqlitePragmas } from "@/shared/db/prisma";
import { AppError } from "@/shared/utils/api-response";
import {
  formatFullDateId,
  formatHourRange,
  formatRupiah,
  generateCode,
  getCurrentHourWib,
  getTodayWib,
} from "@/shared/utils/format";
import { expirePendingBookings } from "@/modules/courts-schedule/service";
import { resolveHourPrice } from "@/modules/courts-schedule/pricing";
import { buildQrisString } from "@/modules/booking-payment/qris-adapter";
import { createWhatsAppNotification } from "@/modules/booking-payment/whatsapp-adapter";
import type { SessionPayload } from "@/modules/auth/session";

export const createBookingSchema = z.object({
  courtId: z.string().min(1),
  playDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD"),
  startHours: z.array(z.number().int().min(0).max(23)).min(1, "Pilih minimal 1 jam bermain"),
  customerName: z.string().min(2, "Nama pelanggan wajib diisi").max(100),
  customerPhone: z.string().min(8, "Nomor WhatsApp wajib diisi").max(20),
  paymentOption: z.enum(["QRIS_DP", "QRIS_FULL", "PAY_AT_VENUE", "CASH_DP", "CASH_FULL"]),
  source: z.enum(["ONLINE", "WALKIN", "WHATSAPP", "RECURRING"]).optional().default("ONLINE"),
  voucherCode: z.string().optional().nullable(),
  notes: z.string().max(300).optional().nullable(),
  addOns: z
    .array(
      z.object({
        inventoryItemId: z.string().min(1),
        quantity: z.number().int().min(1).max(20),
      })
    )
    .optional()
    .default([]),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;

export async function createBooking(
  input: CreateBookingInput,
  actor: SessionPayload | null,
  options?: { allowPastDateForTest?: boolean; customHoldMinutes?: number }
) {
  await ensureSqlitePragmas();
  await expirePendingBookings();

  const uniqueHours = Array.from(new Set(input.startHours)).sort((a, b) => a - b);
  const isStaff = actor?.role === "ADMIN" || actor?.role === "OWNER";

  if ((input.paymentOption === "CASH_DP" || input.paymentOption === "CASH_FULL") && !isStaff) {
    throw new AppError("Opsi pembayaran tunai langsung hanya untuk Admin/Kasir.", 403, "FORBIDDEN");
  }

  const venue = await prisma.venueSetting.findUnique({ where: { id: "default" } });
  const openHour = venue?.openHour ?? 7;
  const closeHour = venue?.closeHour ?? 23;
  const dpPercent = venue?.dpPercent ?? 50;
  const holdMinutes = options?.customHoldMinutes ?? venue?.holdMinutes ?? 10;

  for (const h of uniqueHours) {
    if (h < openHour || h >= closeHour) {
      throw new AppError(
        `Jam ${h}:00 di luar jam operasional GOR (${openHour}:00 - ${closeHour}:00).`,
        400,
        "OUT_OF_HOURS"
      );
    }
  }

  if (!options?.allowPastDateForTest && !isStaff) {
    const todayWib = getTodayWib();
    const curHour = getCurrentHourWib();
    if (input.playDate < todayWib) {
      throw new AppError("Tanggal bermain sudah terlewat.", 400, "PAST_DATE");
    }
    if (input.playDate === todayWib && uniqueHours.some((h) => h <= curHour)) {
      throw new AppError("Jam yang dipilih sudah terlewat.", 400, "PAST_HOUR");
    }
  }

  const court = await prisma.court.findUnique({
    where: { id: input.courtId },
    include: { pricingRules: true },
  });
  if (!court) throw new AppError("Lapangan tidak ditemukan.", 404, "COURT_NOT_FOUND");
  if (court.status === "MAINTENANCE") {
    throw new AppError(`${court.name} sedang dalam perbaikan.`, 400, "COURT_MAINTENANCE");
  }

  // Price calculation per slot
  const pricedSlots = uniqueHours.map((h) => {
    const resolved = resolveHourPrice(court, court.pricingRules, input.playDate, h);
    return {
      startHour: h,
      endHour: h + 1,
      unitPrice: resolved.pricePerHour,
      isPeak: resolved.isPeak,
    };
  });
  const courtSubtotal = pricedSlots.reduce((sum, s) => sum + s.unitPrice, 0);

  // Voucher validation (if provided)
  let voucherId: string | null = null;
  let discountAmount = 0;
  if (input.voucherCode && input.voucherCode.trim()) {
    const code = input.voucherCode.trim().toUpperCase();
    const voucher = await prisma.voucher.findUnique({ where: { code } });
    if (!voucher || !voucher.isActive) {
      throw new AppError("Kode voucher tidak valid atau sudah nonaktif.", 400, "INVALID_VOUCHER");
    }
    const today = getTodayWib();
    if (today < voucher.validFrom || today > voucher.validUntil) {
      throw new AppError("Kode voucher sudah kedaluwarsa.", 400, "VOUCHER_EXPIRED");
    }
    if (voucher.usedCount >= voucher.maxQuota) {
      throw new AppError("Kuota voucher sudah habis.", 400, "VOUCHER_QUOTA_FULL");
    }
    if (voucher.offPeakOnly && pricedSlots.some((s) => s.isPeak)) {
      throw new AppError(
        "Voucher ini khusus jam sepi (non Peak Hour).",
        400,
        "VOUCHER_OFFPEAK_ONLY"
      );
    }
    if (courtSubtotal < voucher.minTotal) {
      throw new AppError(
        `Minimal transaksi lapangan ${formatRupiah(voucher.minTotal)} untuk voucher ini.`,
        400,
        "VOUCHER_MIN_TOTAL"
      );
    }
    voucherId = voucher.id;
    discountAmount =
      voucher.discountType === "PERCENT"
        ? Math.round((courtSubtotal * voucher.discountValue) / 100)
        : Math.min(courtSubtotal, voucher.discountValue);
  }

  const bookingCode = generateCode("GCK");
  const now = new Date();
  const isQris = input.paymentOption === "QRIS_DP" || input.paymentOption === "QRIS_FULL";
  const isCashImmediate = input.paymentOption === "CASH_DP" || input.paymentOption === "CASH_FULL";
  const isUnpaidHold = input.paymentOption === "PAY_AT_VENUE";

  const expiredAt = isQris ? new Date(now.getTime() + holdMinutes * 60 * 1000) : null;

  const result = await prisma.$transaction(async (tx) => {
    // 1. Validate inventory add-ons inside transaction & reserve stock
    let addOnSubtotal = 0;
    const preparedAddOns: Array<{
      inventoryItemId: string;
      itemName: string;
      category: string;
      quantity: number;
      unitPrice: number;
      subtotal: number;
      rentalStatus: string;
      borrowedAt: Date | null;
    }> = [];

    for (const reqAddon of input.addOns) {
      const inv = await tx.inventoryItem.findUnique({ where: { id: reqAddon.inventoryItemId } });
      if (!inv || !inv.isActive) {
        throw new AppError("Item tambahan tidak ditemukan.", 404, "ITEM_NOT_FOUND");
      }
      if (inv.availableStock < reqAddon.quantity) {
        throw new AppError(
          `Stok ${inv.name} tidak mencukupi (tersedia ${inv.availableStock}).`,
          400,
          "INSUFFICIENT_STOCK"
        );
      }
      await tx.inventoryItem.update({
        where: { id: inv.id },
        data: { availableStock: { decrement: reqAddon.quantity } },
      });
      const sub = inv.price * reqAddon.quantity;
      addOnSubtotal += sub;
      preparedAddOns.push({
        inventoryItemId: inv.id,
        itemName: inv.name,
        category: inv.category,
        quantity: reqAddon.quantity,
        unitPrice: inv.price,
        subtotal: sub,
        rentalStatus: inv.category === "RACKET" && isCashImmediate ? "BORROWED" : "NA",
        borrowedAt: inv.category === "RACKET" && isCashImmediate ? now : null,
      });
    }

    const totalAmount = Math.max(0, courtSubtotal - discountAmount + addOnSubtotal);
    const dpRequired = Math.ceil((Math.max(0, courtSubtotal - discountAmount) * dpPercent) / 100);

    // 2. Check existing slot locks atomically
    const existingSlots = await tx.bookingSlot.findMany({
      where: {
        courtId: court.id,
        playDate: input.playDate,
        startHour: { in: uniqueHours },
        lockStatus: { in: ["LOCKED", "PAYMENT_PENDING", "UNPAID_HOLD"] },
      },
      include: { booking: true },
    });

    const overridingIds = new Set<string>();
    for (const s of existingSlots) {
      if (s.lockStatus === "LOCKED") {
        throw new AppError(
          `Slot ${formatHourRange(s.startHour, s.endHour)} sudah terkunci (DP/Lunas).`,
          409,
          "SLOT_LOCKED"
        );
      }
      if (
        s.lockStatus === "PAYMENT_PENDING" &&
        s.booking.expiredAt &&
        s.booking.expiredAt > now
      ) {
        throw new AppError(
          `Slot ${formatHourRange(s.startHour, s.endHour)} sedang dalam batas waktu pembayaran QRIS pelanggan lain.`,
          409,
          "SLOT_PAYMENT_HOLD"
        );
      }
      if (s.lockStatus === "UNPAID_HOLD") {
        if (isUnpaidHold) {
          throw new AppError(
            `Slot ${formatHourRange(s.startHour, s.endHour)} sudah dipesan Tanpa DP (Kuning). Untuk mengambil alih slot ini, pilih pembayaran DP atau Lunas via QRIS.`,
            409,
            "OVERRIDE_REQUIRES_DP"
          );
        }
        overridingIds.add(s.bookingId);
      }
    }

    // 3. Compute initial amounts & status
    let bookingStatus = "PAYMENT_PENDING";
    let paidAmount = 0;
    let remainingBalance = totalAmount;
    let slotLockStatus = "PAYMENT_PENDING";
    let shouldSetActiveLockKey = true;

    if (isUnpaidHold) {
      bookingStatus = "UNPAID_HOLD";
      slotLockStatus = "UNPAID_HOLD";
      shouldSetActiveLockKey = false;
    } else if (isCashImmediate) {
      paidAmount = input.paymentOption === "CASH_FULL" ? totalAmount : dpRequired;
      remainingBalance = Math.max(0, totalAmount - paidAmount);
      bookingStatus = remainingBalance === 0 ? "PAID" : "LOCKED_DP";
      slotLockStatus = "LOCKED";
      shouldSetActiveLockKey = true;
    }

    const overridingBookingId =
      overridingIds.size > 0 ? Array.from(overridingIds)[0] : null;

    const createdBooking = await tx.booking.create({
      data: {
        bookingCode,
        userId: actor?.role === "CUSTOMER" ? actor.userId : null,
        customerName: input.customerName.trim(),
        customerPhone: input.customerPhone.trim(),
        source: input.source,
        status: bookingStatus,
        paymentOption: input.paymentOption,
        courtSubtotal,
        addOnSubtotal,
        discountAmount,
        totalAmount,
        dpRequired,
        paidAmount,
        remainingBalance,
        voucherId,
        overridingBookingId,
        expiredAt,
        notes: input.notes ?? null,
        slots: {
          create: pricedSlots.map((s) => ({
            courtId: court.id,
            playDate: input.playDate,
            startHour: s.startHour,
            endHour: s.endHour,
            unitPrice: s.unitPrice,
            isPeak: s.isPeak,
            lockStatus: slotLockStatus,
            activeLockKey: shouldSetActiveLockKey
              ? `${court.id}_${input.playDate}_${s.startHour}`
              : null,
          })),
        },
        addOns: preparedAddOns.length > 0 ? { create: preparedAddOns } : undefined,
      },
      include: {
        slots: { include: { court: true }, orderBy: { startHour: "asc" } },
        addOns: true,
        payments: true,
      },
    });

    // 4. Create payment record
    let createdPayment = null;
    if (isQris) {
      const amountToPay = input.paymentOption === "QRIS_FULL" ? totalAmount : dpRequired;
      const orderRef = generateCode("QRIS");
      const qrisPayload = buildQrisString({
        orderRef,
        bookingCode,
        amount: amountToPay,
        customerName: createdBooking.customerName,
      });

      createdPayment = await tx.payment.create({
        data: {
          bookingId: createdBooking.id,
          orderRef,
          type: input.paymentOption === "QRIS_FULL" ? "FULL" : "DP",
          method: "QRIS",
          amount: amountToPay,
          status: "PENDING",
          qrisPayload,
          expiredAt,
        },
      });
    } else if (isCashImmediate) {
      const orderRef = generateCode("CASH");
      createdPayment = await tx.payment.create({
        data: {
          bookingId: createdBooking.id,
          orderRef,
          type: input.paymentOption === "CASH_FULL" ? "FULL" : "DP",
          method: "CASH",
          amount: paidAmount,
          status: "PAID",
          paidAt: now,
        },
      });

      await tx.cashLedger.create({
        data: {
          entryDate: getTodayWib(now),
          direction: "INCOME",
          category: remainingBalance === 0 ? "BOOKING_SETTLEMENT" : "BOOKING_DP",
          paymentMethod: "CASH",
          amount: paidAmount,
          description: `${remainingBalance === 0 ? "Pelunasan" : "DP"} Tunai Booking ${bookingCode} (${createdBooking.customerName})`,
          bookingId: createdBooking.id,
        },
      });

      if (voucherId) {
        await tx.voucher.update({
          where: { id: voucherId },
          data: { usedCount: { increment: 1 } },
        });
      }
    }

    // 5. If Cash Immediate overrides any UNPAID_HOLD booking, cancel them right away
    const overriddenBookingsToNotify: Array<{
      id: string;
      bookingCode: string;
      customerName: string;
      customerPhone: string;
    }> = [];

    if (isCashImmediate && overridingIds.size > 0) {
      for (const oldId of overridingIds) {
        const oldBooking = await tx.booking.findUnique({
          where: { id: oldId },
          include: { addOns: true },
        });
        if (oldBooking && oldBooking.status === "UNPAID_HOLD") {
          await tx.booking.update({
            where: { id: oldId },
            data: {
              status: "OVERRIDDEN_CANCELLED",
              cancelReason: `Diambil alih (override) oleh booking DP/Lunas ${bookingCode}`,
            },
          });
          await tx.bookingSlot.updateMany({
            where: { bookingId: oldId },
            data: { lockStatus: "RELEASED", activeLockKey: null },
          });
          for (const a of oldBooking.addOns) {
            await tx.inventoryItem.update({
              where: { id: a.inventoryItemId },
              data: { availableStock: { increment: a.quantity } },
            });
          }
          overriddenBookingsToNotify.push({
            id: oldBooking.id,
            bookingCode: oldBooking.bookingCode,
            customerName: oldBooking.customerName,
            customerPhone: oldBooking.customerPhone,
          });
        }
      }
    }

    return {
      booking: createdBooking,
      payment: createdPayment,
      overriddenBookingsToNotify,
      isOverridingPending: isQris && overridingIds.size > 0,
    };
  }, { maxWait: 10000, timeout: 20000 });

  // 6. Post-transaction WhatsApp notification logs
  const slotLabel = formatHourRange(
    uniqueHours[0],
    uniqueHours[uniqueHours.length - 1] + 1
  );
  const dateLabel = formatFullDateId(input.playDate);

  if (isUnpaidHold) {
    await createWhatsAppNotification({
      bookingId: result.booking.id,
      recipientName: result.booking.customerName,
      recipientPhone: result.booking.customerPhone,
      eventType: "BOOKING_CREATED",
      message: `Halo ${result.booking.customerName}, booking Tanpa DP (${bookingCode}) untuk ${court.name} pada ${dateLabel} (${slotLabel}) berstatus MENUNGGU DP (Kuning). Mohon diperhatikan slot belum terkunci dan dapat diambil pelanggan lain yang membayar DP via QRIS lebih dulu.`,
    });
  } else if (isCashImmediate) {
    await createWhatsAppNotification({
      bookingId: result.booking.id,
      recipientName: result.booking.customerName,
      recipientPhone: result.booking.customerPhone,
      eventType: "BOOKING_CREATED",
      message: `Halo ${result.booking.customerName}, booking ${bookingCode} (${court.name}, ${dateLabel} ${slotLabel}) telah TERKUNCI. Dibayar: ${formatRupiah(result.booking.paidAmount)}, sisa: ${formatRupiah(result.booking.remainingBalance)}.`,
    });
  } else {
    await createWhatsAppNotification({
      bookingId: result.booking.id,
      recipientName: result.booking.customerName,
      recipientPhone: result.booking.customerPhone,
      eventType: "BOOKING_CREATED",
      message: `Halo ${result.booking.customerName}, selesaikan pembayaran QRIS ${formatRupiah(result.payment?.amount ?? 0)} untuk booking ${bookingCode} (${court.name}, ${dateLabel} ${slotLabel}) dalam ${holdMinutes} menit agar slot terkunci.`,
    });
  }

  for (const ov of result.overriddenBookingsToNotify) {
    await createWhatsAppNotification({
      bookingId: ov.id,
      recipientName: ov.customerName,
      recipientPhone: ov.customerPhone,
      eventType: "SLOT_OVERRIDDEN",
      message: `Halo ${ov.customerName}, pesanan tanpa DP Anda (${ov.bookingCode}) untuk ${court.name} pada ${dateLabel} (${slotLabel}) dibatalkan otomatis karena pelanggan lain telah membayar DP/Lunas pada slot tersebut. Silakan pilih slot kosong lainnya di web GOR Cahaya Kendal.`,
    });
  }

  return result;
}

export async function confirmQrisPayment(params: {
  orderRef?: string;
  bookingCode?: string;
  providerRef?: string;
}) {
  await ensureSqlitePragmas();
  const now = new Date();

  const paymentLookup = params.orderRef
    ? await prisma.payment.findUnique({
        where: { orderRef: params.orderRef },
        include: { booking: { include: { slots: { include: { court: true } }, addOns: true } } },
      })
    : params.bookingCode
      ? await prisma.payment.findFirst({
          where: {
            booking: { bookingCode: params.bookingCode },
            method: "QRIS",
          },
          orderBy: { createdAt: "desc" },
          include: { booking: { include: { slots: { include: { court: true } }, addOns: true } } },
        })
      : null;

  if (!paymentLookup) {
    throw new AppError("Transaksi pembayaran QRIS tidak ditemukan.", 404, "PAYMENT_NOT_FOUND");
  }

  if (paymentLookup.status === "PAID") {
    return {
      alreadyPaid: true,
      booking: paymentLookup.booking,
      payment: paymentLookup,
      overriddenCount: 0,
    };
  }

  if (
    paymentLookup.status !== "PENDING" ||
    (paymentLookup.expiredAt && paymentLookup.expiredAt <= now)
  ) {
    await expirePendingBookings();
    throw new AppError(
      "Batas waktu pembayaran QRIS (10 menit) telah habis. Silakan buat pesanan baru.",
      410,
      "PAYMENT_EXPIRED"
    );
  }

  const outcome = await prisma.$transaction(
    async (tx) => {
      const booking = paymentLookup.booking;
      const newPaidAmount = booking.paidAmount + paymentLookup.amount;
      const newRemaining = Math.max(0, booking.totalAmount - newPaidAmount);
      const newStatus = newRemaining === 0 ? "PAID" : "LOCKED_DP";

      // Execute independent confirmation writes in parallel for minimal latency
      const [payment, updatedBooking] = await Promise.all([
        tx.payment.update({
          where: { id: paymentLookup.id },
          data: {
            status: "PAID",
            paidAt: now,
            providerRef: params.providerRef ?? `SIM-${Date.now()}`,
          },
        }),
        tx.booking.update({
          where: { id: booking.id },
          data: {
            paidAmount: newPaidAmount,
            remainingBalance: newRemaining,
            status: newStatus,
            expiredAt: null,
          },
          include: { slots: { include: { court: true } }, addOns: true, payments: true },
        }),
        tx.bookingSlot.updateMany({
          where: { bookingId: booking.id },
          data: { lockStatus: "LOCKED" },
        }),
        tx.cashLedger.create({
          data: {
            entryDate: getTodayWib(now),
            direction: "INCOME",
            category: newRemaining === 0 ? "BOOKING_SETTLEMENT" : "BOOKING_DP",
            paymentMethod: "QRIS",
            amount: paymentLookup.amount,
            description: `Pembayaran QRIS (${paymentLookup.type}) Booking ${booking.bookingCode} (${booking.customerName})`,
            bookingId: booking.id,
          },
        }),
        ...(booking.voucherId
          ? [
              tx.voucher.update({
                where: { id: booking.voucherId },
                data: { usedCount: { increment: 1 } },
              }),
            ]
          : []),
      ]);

      // OVERRIDE ENGINE: Find & cancel any UNPAID_HOLD booking on the exact same court+date+hours
      const overriddenList: Array<{
        id: string;
        bookingCode: string;
        customerName: string;
        customerPhone: string;
        courtName: string;
        playDate: string;
        slotRange: string;
      }> = [];

      const slotCriteria = booking.slots.map((s) => ({
        courtId: s.courtId,
        playDate: s.playDate,
        startHour: s.startHour,
      }));

      const conflictingUnpaidSlots = await tx.bookingSlot.findMany({
        where: {
          bookingId: { not: booking.id },
          lockStatus: "UNPAID_HOLD",
          OR: slotCriteria,
        },
        include: {
          booking: { include: { addOns: true, slots: { include: { court: true } } } },
        },
      });

      const uniqueOverriddenBookingIds = Array.from(
        new Set(conflictingUnpaidSlots.map((s) => s.bookingId))
      );

      for (const oldId of uniqueOverriddenBookingIds) {
        const oldBooking = conflictingUnpaidSlots.find((s) => s.bookingId === oldId)?.booking;
        if (!oldBooking || oldBooking.status !== "UNPAID_HOLD") continue;

        await Promise.all([
          tx.booking.update({
            where: { id: oldId },
            data: {
              status: "OVERRIDDEN_CANCELLED",
              cancelReason: `Slot diambil alih otomatis (override) oleh booking DP/Lunas ${booking.bookingCode}`,
            },
          }),
          tx.bookingSlot.updateMany({
            where: { bookingId: oldId },
            data: { lockStatus: "RELEASED", activeLockKey: null },
          }),
          ...oldBooking.addOns.map((a) =>
            tx.inventoryItem.update({
              where: { id: a.inventoryItemId },
              data: { availableStock: { increment: a.quantity } },
            })
          ),
        ]);

        const sortedOld = [...oldBooking.slots].sort((a, b) => a.startHour - b.startHour);
        overriddenList.push({
          id: oldBooking.id,
          bookingCode: oldBooking.bookingCode,
          customerName: oldBooking.customerName,
          customerPhone: oldBooking.customerPhone,
          courtName: sortedOld[0]?.court.name ?? "Lapangan",
          playDate: sortedOld[0]?.playDate ?? "",
          slotRange:
            sortedOld.length > 0
              ? formatHourRange(sortedOld[0].startHour, sortedOld[sortedOld.length - 1].endHour)
              : "",
        });
      }

      return {
        alreadyPaid: false,
        booking: updatedBooking,
        payment,
        overriddenList,
      };
    },
    { maxWait: 10000, timeout: 20000 }
  );

  // WhatsApp notifications outside transaction
  const sortedSlots = [...outcome.booking.slots].sort((a, b) => a.startHour - b.startHour);
  const courtName = sortedSlots[0]?.court.name ?? "Lapangan";
  const dateLabel = sortedSlots[0] ? formatFullDateId(sortedSlots[0].playDate) : "";
  const timeRange =
    sortedSlots.length > 0
      ? formatHourRange(sortedSlots[0].startHour, sortedSlots[sortedSlots.length - 1].endHour)
      : "";

  await createWhatsAppNotification({
    bookingId: outcome.booking.id,
    recipientName: outcome.booking.customerName,
    recipientPhone: outcome.booking.customerPhone,
    eventType: "QRIS_PAID",
    message: `Halo ${outcome.booking.customerName}, pembayaran QRIS ${formatRupiah(outcome.payment.amount)} untuk kode booking ${outcome.booking.bookingCode} (${courtName}, ${dateLabel} ${timeRange}) BERHASIL! Status slot: TERKUNCI. Sisa tagihan di kasir: ${formatRupiah(outcome.booking.remainingBalance)}.`,
  });

  for (const ov of outcome.overriddenList) {
    await createWhatsAppNotification({
      bookingId: ov.id,
      recipientName: ov.customerName,
      recipientPhone: ov.customerPhone,
      eventType: "SLOT_OVERRIDDEN",
      message: `Halo ${ov.customerName}, pesanan Tanpa DP Anda (${ov.bookingCode}) untuk ${ov.courtName} pada ${formatFullDateId(ov.playDate)} (${ov.slotRange}) dibatalkan otomatis karena pelanggan lain telah membayar DP/Lunas via QRIS terlebih dahulu. Silakan pesan slot tersedia lainnya di GOR Cahaya Kendal.`,
    });
  }

  return {
    alreadyPaid: false,
    booking: outcome.booking,
    payment: outcome.payment,
    overriddenCount: outcome.overriddenList.length,
  };
}

export async function getBookingByCode(bookingCode: string) {
  await expirePendingBookings();
  const booking = await prisma.booking.findUnique({
    where: { bookingCode },
    include: {
      slots: { include: { court: true }, orderBy: { startHour: "asc" } },
      payments: { orderBy: { createdAt: "desc" } },
      addOns: { include: { inventoryItem: true }, orderBy: { addedAt: "asc" } },
      voucher: true,
      notifications: { orderBy: { createdAt: "desc" }, take: 5 },
    },
  });
  if (!booking) throw new AppError("Kode booking tidak ditemukan.", 404, "NOT_FOUND");
  return booking;
}
