import { z } from "zod";
import { prisma, ensureSqlitePragmas } from "@/shared/db/prisma";
import { AppError } from "@/shared/utils/api-response";
import { generateCode, getTodayWib } from "@/shared/utils/format";
import type { SessionPayload } from "@/modules/auth/session";

export const createInventorySchema = z.object({
  sku: z.string().min(2).max(40),
  name: z.string().min(2).max(120),
  category: z.enum(["RACKET", "SHUTTLECOCK"]),
  unit: z.string().min(1).max(30),
  price: z.number().int().min(1000),
  totalStock: z.number().int().min(0),
});

export const updateInventorySchema = z.object({
  name: z.string().min(2).max(120).optional(),
  price: z.number().int().min(1000).optional(),
  totalStock: z.number().int().min(0).optional(),
  availableStock: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

export const addBookingAddOnSchema = z.object({
  bookingId: z.string().min(1),
  inventoryItemId: z.string().min(1),
  quantity: z.number().int().min(1).max(30),
});

export const settleBookingPosSchema = z.object({
  bookingId: z.string().min(1),
  paymentMethod: z.enum(["CASH", "QRIS"]),
  extraAddOns: z
    .array(
      z.object({
        inventoryItemId: z.string().min(1),
        quantity: z.number().int().min(1).max(30),
      })
    )
    .optional()
    .default([]),
  markCompleted: z.boolean().optional().default(true),
  returnRackets: z.boolean().optional().default(false),
});

export const walkInPosSchema = z.object({
  customerName: z.string().min(1).max(100).default("Pengunjung Walk-In"),
  customerPhone: z.string().max(20).optional().nullable(),
  paymentMethod: z.enum(["CASH", "QRIS"]),
  items: z
    .array(
      z.object({
        inventoryItemId: z.string().min(1),
        quantity: z.number().int().min(1).max(50),
      })
    )
    .min(1, "Pilih minimal 1 item"),
});

export async function listInventory(onlyActive = false) {
  await ensureSqlitePragmas();
  return prisma.inventoryItem.findMany({
    where: onlyActive ? { isActive: true } : undefined,
    orderBy: [{ category: "asc" }, { name: "asc" }],
  });
}

export async function createInventoryItem(input: z.infer<typeof createInventorySchema>) {
  await ensureSqlitePragmas();
  return prisma.inventoryItem.create({
    data: {
      ...input,
      sku: input.sku.trim().toUpperCase(),
      availableStock: input.totalStock,
    },
  });
}

export async function updateInventoryItem(
  id: string,
  input: z.infer<typeof updateInventorySchema>
) {
  await ensureSqlitePragmas();
  const item = await prisma.inventoryItem.findUnique({ where: { id } });
  if (!item) throw new AppError("Item inventaris tidak ditemukan.", 404, "NOT_FOUND");
  return prisma.inventoryItem.update({ where: { id }, data: input });
}

export async function addAddOnToBooking(input: z.infer<typeof addBookingAddOnSchema>) {
  await ensureSqlitePragmas();
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({ where: { id: input.bookingId } });
    if (!booking) throw new AppError("Booking tidak ditemukan.", 404, "NOT_FOUND");
    if (["CANCELLED", "EXPIRED", "OVERRIDDEN_CANCELLED"].includes(booking.status)) {
      throw new AppError("Tidak dapat menambahkan item ke booking yang sudah batal.", 400, "INVALID_STATUS");
    }

    const inv = await tx.inventoryItem.findUnique({ where: { id: input.inventoryItemId } });
    if (!inv || !inv.isActive) {
      throw new AppError("Item tidak ditemukan atau nonaktif.", 404, "ITEM_NOT_FOUND");
    }
    if (inv.availableStock < input.quantity) {
      throw new AppError(
        `Stok ${inv.name} tidak mencukupi (tersedia ${inv.availableStock}).`,
        400,
        "INSUFFICIENT_STOCK"
      );
    }

    await tx.inventoryItem.update({
      where: { id: inv.id },
      data: { availableStock: { decrement: input.quantity } },
    });

    const subtotal = inv.price * input.quantity;
    const isRacket = inv.category === "RACKET";

    const addOn = await tx.bookingAddOn.create({
      data: {
        bookingId: booking.id,
        inventoryItemId: inv.id,
        itemName: inv.name,
        category: inv.category,
        quantity: input.quantity,
        unitPrice: inv.price,
        subtotal,
        rentalStatus: isRacket ? "BORROWED" : "NA",
        borrowedAt: isRacket ? now : null,
      },
    });

    const newAddOnSubtotal = booking.addOnSubtotal + subtotal;
    const newTotalAmount = Math.max(
      0,
      booking.courtSubtotal - booking.discountAmount + newAddOnSubtotal
    );
    const newRemaining = Math.max(0, newTotalAmount - booking.paidAmount);

    const updatedBooking = await tx.booking.update({
      where: { id: booking.id },
      data: {
        addOnSubtotal: newAddOnSubtotal,
        totalAmount: newTotalAmount,
        remainingBalance: newRemaining,
      },
      include: { addOns: true, slots: { include: { court: true } }, payments: true },
    });

    return { addOn, booking: updatedBooking };
  });
}

export async function settleBookingAtPos(input: z.infer<typeof settleBookingPosSchema>) {
  await ensureSqlitePragmas();
  const now = new Date();
  const today = getTodayWib(now);

  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      include: { addOns: true, slots: { include: { court: true } } },
    });
    if (!booking) throw new AppError("Booking tidak ditemukan.", 404, "NOT_FOUND");
    if (["CANCELLED", "EXPIRED", "OVERRIDDEN_CANCELLED"].includes(booking.status)) {
      throw new AppError("Booking sudah dibatalkan.", 400, "INVALID_STATUS");
    }

    let addedRacketRevenue = 0;
    let addedShuttleRevenue = 0;
    let extraSubtotal = 0;

    // 1. Add any last-minute POS add-ons (racket/shuttlecock) in the same receipt
    for (const extra of input.extraAddOns) {
      const inv = await tx.inventoryItem.findUnique({ where: { id: extra.inventoryItemId } });
      if (!inv || !inv.isActive) {
        throw new AppError("Item tambahan tidak ditemukan.", 404, "ITEM_NOT_FOUND");
      }
      if (inv.availableStock < extra.quantity) {
        throw new AppError(
          `Stok ${inv.name} tidak mencukupi (tersedia ${inv.availableStock}).`,
          400,
          "INSUFFICIENT_STOCK"
        );
      }

      const sub = inv.price * extra.quantity;
      extraSubtotal += sub;

      const isRacket = inv.category === "RACKET";
      if (isRacket) addedRacketRevenue += sub;
      else addedShuttleRevenue += sub;

      const shouldAutoReturn = isRacket && input.returnRackets;
      if (!shouldAutoReturn) {
        await tx.inventoryItem.update({
          where: { id: inv.id },
          data: { availableStock: { decrement: extra.quantity } },
        });
      }

      await tx.bookingAddOn.create({
        data: {
          bookingId: booking.id,
          inventoryItemId: inv.id,
          itemName: inv.name,
          category: inv.category,
          quantity: extra.quantity,
          unitPrice: inv.price,
          subtotal: sub,
          rentalStatus: isRacket ? (shouldAutoReturn ? "RETURNED" : "BORROWED") : "NA",
          borrowedAt: isRacket ? now : null,
          returnedAt: shouldAutoReturn ? now : null,
        },
      });
    }

    // Also include existing pre-booking/mid-session add-ons that haven't been settled
    let existingRacketSubtotal = 0;
    let existingShuttleSubtotal = 0;
    for (const existing of booking.addOns) {
      if (existing.category === "RACKET") {
        existingRacketSubtotal += existing.subtotal;
        if (input.returnRackets && existing.rentalStatus === "BORROWED") {
          await tx.bookingAddOn.update({
            where: { id: existing.id },
            data: { rentalStatus: "RETURNED", returnedAt: now },
          });
          await tx.inventoryItem.update({
            where: { id: existing.inventoryItemId },
            data: { availableStock: { increment: existing.quantity } },
          });
        }
      } else {
        existingShuttleSubtotal += existing.subtotal;
      }
    }

    const newAddOnSubtotal = booking.addOnSubtotal + extraSubtotal;
    const newTotalAmount = Math.max(
      0,
      booking.courtSubtotal - booking.discountAmount + newAddOnSubtotal
    );
    const amountDueNow = Math.max(0, newTotalAmount - booking.paidAmount);

    let payment = null;
    if (amountDueNow > 0) {
      payment = await tx.payment.create({
        data: {
          bookingId: booking.id,
          orderRef: generateCode(input.paymentMethod === "QRIS" ? "QRIS-POS" : "CASH-POS"),
          type: "SETTLEMENT",
          method: input.paymentMethod,
          amount: amountDueNow,
          status: "PAID",
          paidAt: now,
        },
      });

      // Split settlement revenue accurately across Shuttlecock, Racket, and Court Settlement!
      const totalRacket = Math.min(amountDueNow, addedRacketRevenue + existingRacketSubtotal);
      const remainingAfterRacket = Math.max(0, amountDueNow - totalRacket);
      const totalShuttle = Math.min(
        remainingAfterRacket,
        addedShuttleRevenue + existingShuttleSubtotal
      );
      const courtSettlement = Math.max(0, amountDueNow - totalRacket - totalShuttle);

      if (courtSettlement > 0) {
        await tx.cashLedger.create({
          data: {
            entryDate: today,
            direction: "INCOME",
            category: "BOOKING_SETTLEMENT",
            paymentMethod: input.paymentMethod,
            amount: courtSettlement,
            description: `Pelunasan Lapangan Booking ${booking.bookingCode} (${booking.customerName})`,
            bookingId: booking.id,
          },
        });
      }
      if (totalRacket > 0) {
        await tx.cashLedger.create({
          data: {
            entryDate: today,
            direction: "INCOME",
            category: "RACKET_RENTAL",
            paymentMethod: input.paymentMethod,
            amount: totalRacket,
            description: `Sewa Raket pada Nota ${booking.bookingCode} (${booking.customerName})`,
            bookingId: booking.id,
          },
        });
      }
      if (totalShuttle > 0) {
        await tx.cashLedger.create({
          data: {
            entryDate: today,
            direction: "INCOME",
            category: "SHUTTLECOCK_SALE",
            paymentMethod: input.paymentMethod,
            amount: totalShuttle,
            description: `Penjualan Shuttlecock pada Nota ${booking.bookingCode} (${booking.customerName})`,
            bookingId: booking.id,
          },
        });
      }
    }

    // Ensure slots are LOCKED if booking was UNPAID_HOLD settled at venue
    if (booking.status === "UNPAID_HOLD") {
      for (const s of booking.slots) {
        await tx.bookingSlot.update({
          where: { id: s.id },
          data: {
            lockStatus: "LOCKED",
            activeLockKey: `${s.courtId}_${s.playDate}_${s.startHour}`,
          },
        });
      }
    }

    const updatedBooking = await tx.booking.update({
      where: { id: booking.id },
      data: {
        addOnSubtotal: newAddOnSubtotal,
        totalAmount: newTotalAmount,
        paidAmount: booking.paidAmount + amountDueNow,
        remainingBalance: 0,
        status: input.markCompleted ? "COMPLETED" : "PAID",
      },
      include: {
        slots: { include: { court: true }, orderBy: { startHour: "asc" } },
        addOns: true,
        payments: { orderBy: { createdAt: "desc" } },
      },
    });

    return {
      booking: updatedBooking,
      payment,
      amountSettled: amountDueNow,
    };
  }, { maxWait: 10000, timeout: 20000 });
}

export async function createWalkInPosSale(
  input: z.infer<typeof walkInPosSchema>,
  actor: SessionPayload
) {
  await ensureSqlitePragmas();
  const now = new Date();
  const today = getTodayWib(now);
  const receiptCode = generateCode("POS");

  return prisma.$transaction(async (tx) => {
    let totalAmount = 0;
    let racketSubtotal = 0;
    let shuttleSubtotal = 0;

    const preparedItems: Array<{
      inventoryItemId: string;
      itemName: string;
      category: string;
      quantity: number;
      unitPrice: number;
      subtotal: number;
      rentalStatus: string;
    }> = [];

    for (const reqItem of input.items) {
      const inv = await tx.inventoryItem.findUnique({ where: { id: reqItem.inventoryItemId } });
      if (!inv || !inv.isActive) {
        throw new AppError("Item tidak ditemukan.", 404, "ITEM_NOT_FOUND");
      }
      if (inv.availableStock < reqItem.quantity) {
        throw new AppError(
          `Stok ${inv.name} tidak mencukupi (tersedia ${inv.availableStock}).`,
          400,
          "INSUFFICIENT_STOCK"
        );
      }

      await tx.inventoryItem.update({
        where: { id: inv.id },
        data: { availableStock: { decrement: reqItem.quantity } },
      });

      const sub = inv.price * reqItem.quantity;
      totalAmount += sub;
      if (inv.category === "RACKET") racketSubtotal += sub;
      else shuttleSubtotal += sub;

      preparedItems.push({
        inventoryItemId: inv.id,
        itemName: inv.name,
        category: inv.category,
        quantity: reqItem.quantity,
        unitPrice: inv.price,
        subtotal: sub,
        rentalStatus: inv.category === "RACKET" ? "BORROWED" : "NA",
      });
    }

    const sale = await tx.posSale.create({
      data: {
        receiptCode,
        customerName: input.customerName.trim(),
        customerPhone: input.customerPhone ?? null,
        paymentMethod: input.paymentMethod,
        totalAmount,
        cashierId: actor.userId,
        items: { create: preparedItems },
      },
      include: { items: true },
    });

    if (racketSubtotal > 0) {
      await tx.cashLedger.create({
        data: {
          entryDate: today,
          direction: "INCOME",
          category: "RACKET_RENTAL",
          paymentMethod: input.paymentMethod,
          amount: racketSubtotal,
          description: `Sewa Raket Walk-in ${receiptCode} (${sale.customerName})`,
          posSaleId: sale.id,
        },
      });
    }

    if (shuttleSubtotal > 0) {
      await tx.cashLedger.create({
        data: {
          entryDate: today,
          direction: "INCOME",
          category: "SHUTTLECOCK_SALE",
          paymentMethod: input.paymentMethod,
          amount: shuttleSubtotal,
          description: `Penjualan Shuttlecock Walk-in ${receiptCode} (${sale.customerName})`,
          posSaleId: sale.id,
        },
      });
    }

    return sale;
  }, { maxWait: 10000, timeout: 20000 });
}

export async function markRacketReturned(rentalId: string, source: "BOOKING" | "POS" = "BOOKING") {
  await ensureSqlitePragmas();
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    if (source === "BOOKING") {
      const addon = await tx.bookingAddOn.findUnique({ where: { id: rentalId } });
      if (!addon) throw new AppError("Data sewa raket tidak ditemukan.", 404, "NOT_FOUND");
      if (addon.rentalStatus === "RETURNED") {
        throw new AppError("Raket ini sudah ditandai dikembalikan.", 400, "ALREADY_RETURNED");
      }
      const updated = await tx.bookingAddOn.update({
        where: { id: addon.id },
        data: { rentalStatus: "RETURNED", returnedAt: now },
      });
      await tx.inventoryItem.update({
        where: { id: addon.inventoryItemId },
        data: { availableStock: { increment: addon.quantity } },
      });
      return updated;
    }

    const posItem = await tx.posSaleItem.findUnique({ where: { id: rentalId } });
    if (!posItem) throw new AppError("Data sewa raket POS tidak ditemukan.", 404, "NOT_FOUND");
    if (posItem.rentalStatus === "RETURNED") {
      throw new AppError("Raket ini sudah ditandai dikembalikan.", 400, "ALREADY_RETURNED");
    }
    const updated = await tx.posSaleItem.update({
      where: { id: posItem.id },
      data: { rentalStatus: "RETURNED", returnedAt: now },
    });
    await tx.inventoryItem.update({
      where: { id: posItem.inventoryItemId },
      data: { availableStock: { increment: posItem.quantity } },
    });
    return updated;
  });
}

export async function listActiveRacketRentals() {
  await ensureSqlitePragmas();
  const [bookingRentals, posRentals] = await Promise.all([
    prisma.bookingAddOn.findMany({
      where: { category: "RACKET" },
      include: {
        booking: {
          select: {
            bookingCode: true,
            customerName: true,
            customerPhone: true,
            slots: { include: { court: true }, take: 1 },
          },
        },
      },
      orderBy: [{ rentalStatus: "asc" }, { addedAt: "desc" }],
      take: 50,
    }),
    prisma.posSaleItem.findMany({
      where: { category: "RACKET" },
      include: { posSale: true },
      orderBy: { rentalStatus: "asc" },
      take: 30,
    }),
  ]);

  return { bookingRentals, posRentals };
}
