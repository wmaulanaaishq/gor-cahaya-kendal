import { prisma, ensureSqlitePragmas } from "@/shared/db/prisma";
import { getCurrentHourWib, getTodayWib } from "@/shared/utils/format";
import { resolveHourPrice } from "@/modules/courts-schedule/pricing";
import { AppError } from "@/shared/utils/api-response";

export type SlotVisualStatus =
  | "AVAILABLE"
  | "UNPAID_HOLD"
  | "PAYMENT_PENDING"
  | "LOCKED"
  | "CLOSED"
  | "MAINTENANCE";

export interface ScheduleSlotDTO {
  courtId: string;
  playDate: string;
  startHour: number;
  endHour: number;
  pricePerHour: number;
  normalPrice: number;
  isPeak: boolean;
  ruleLabel: string;
  status: SlotVisualStatus;
  color: "GREEN" | "YELLOW" | "RED" | "GRAY";
  canBook: boolean;
  canOverride: boolean;
  bookingId?: string;
  bookingCode?: string;
  customerName?: string;
  bookingStatus?: string;
  paymentExpiredAt?: string | null;
  unpaidHoldBookingId?: string;
  unpaidHoldCustomerName?: string;
}

export async function expirePendingBookings() {
  await ensureSqlitePragmas();
  const now = new Date();

  const expiredBookings = await prisma.booking.findMany({
    where: {
      status: "PAYMENT_PENDING",
      expiredAt: { lte: now },
    },
    include: { addOns: true },
  });

  if (expiredBookings.length === 0) return 0;

  await prisma.$transaction(async (tx) => {
    for (const b of expiredBookings) {
      await tx.booking.update({
        where: { id: b.id },
        data: { status: "EXPIRED" },
      });
      await tx.bookingSlot.updateMany({
        where: { bookingId: b.id },
        data: { lockStatus: "RELEASED", activeLockKey: null },
      });
      await tx.payment.updateMany({
        where: { bookingId: b.id, status: "PENDING" },
        data: { status: "EXPIRED" },
      });
      // Restore reserved stock if any add-ons were attached
      for (const addon of b.addOns) {
        await tx.inventoryItem.update({
          where: { id: addon.inventoryItemId },
          data: { availableStock: { increment: addon.quantity } },
        });
      }
    }
  });

  return expiredBookings.length;
}

export async function getVenueAndCourts() {
  await ensureSqlitePragmas();
  const [venue, courts] = await Promise.all([
    prisma.venueSetting.findUnique({ where: { id: "default" } }),
    prisma.court.findMany({
      orderBy: { displayOrder: "asc" },
      include: {
        pricingRules: {
          orderBy: [{ dayType: "asc" }, { startHour: "asc" }],
        },
      },
    }),
  ]);
  return { venue, courts };
}

export async function getScheduleForDate(playDate: string) {
  await expirePendingBookings();

  const { venue, courts } = await getVenueAndCourts();
  const openHour = venue?.openHour ?? 7;
  const closeHour = venue?.closeHour ?? 23;
  const todayWib = getTodayWib();
  const currentHourWib = getCurrentHourWib();

  const activeSlots = await prisma.bookingSlot.findMany({
    where: {
      playDate,
      lockStatus: { in: ["UNPAID_HOLD", "PAYMENT_PENDING", "LOCKED"] },
    },
    include: {
      booking: {
        select: {
          id: true,
          bookingCode: true,
          customerName: true,
          status: true,
          expiredAt: true,
          overridingBookingId: true,
        },
      },
    },
  });

  const now = new Date();
  let minPrice = Number.POSITIVE_INFINITY;

  const courtSchedules = courts.map((court) => {
    const slots: ScheduleSlotDTO[] = [];

    for (let h = openHour; h < closeHour; h++) {
      const resolved = resolveHourPrice(court, court.pricingRules, playDate, h);
      if (resolved.pricePerHour < minPrice) minPrice = resolved.pricePerHour;

      const peakRule = court.pricingRules.find((r) => r.isPeak && r.dayType === "WEEKEND");
      const normalPrice = peakRule ? peakRule.pricePerHour : resolved.pricePerHour;

      const matchingSlots = activeSlots.filter(
        (s) => s.courtId === court.id && s.startHour === h
      );
      const lockedSlot = matchingSlots.find((s) => s.lockStatus === "LOCKED");
      const pendingSlot = matchingSlots.find(
        (s) =>
          s.lockStatus === "PAYMENT_PENDING" &&
          s.booking.expiredAt &&
          s.booking.expiredAt > now
      );
      const unpaidHoldSlot = matchingSlots.find((s) => s.lockStatus === "UNPAID_HOLD");

      const isPast =
        playDate < todayWib || (playDate === todayWib && h <= currentHourWib);

      let status: SlotVisualStatus = "AVAILABLE";
      let color: ScheduleSlotDTO["color"] = "GREEN";
      let canBook = true;
      let canOverride = false;
      let meta: Partial<ScheduleSlotDTO> = {};

      if (court.status === "MAINTENANCE") {
        status = "MAINTENANCE";
        color = "GRAY";
        canBook = false;
      } else if (isPast) {
        status = "CLOSED";
        color = "GRAY";
        canBook = false;
        if (lockedSlot) {
          meta = {
            bookingId: lockedSlot.booking.id,
            bookingCode: lockedSlot.booking.bookingCode,
            customerName: lockedSlot.booking.customerName,
            bookingStatus: lockedSlot.booking.status,
          };
        }
      } else if (lockedSlot) {
        status = "LOCKED";
        color = "RED";
        canBook = false;
        meta = {
          bookingId: lockedSlot.booking.id,
          bookingCode: lockedSlot.booking.bookingCode,
          customerName: lockedSlot.booking.customerName,
          bookingStatus: lockedSlot.booking.status,
        };
      } else if (pendingSlot) {
        status = "PAYMENT_PENDING";
        color = "YELLOW";
        canBook = false;
        meta = {
          bookingId: pendingSlot.booking.id,
          bookingCode: pendingSlot.booking.bookingCode,
          customerName: pendingSlot.booking.customerName,
          bookingStatus: pendingSlot.booking.status,
          paymentExpiredAt: pendingSlot.booking.expiredAt?.toISOString() ?? null,
          unpaidHoldBookingId: unpaidHoldSlot?.booking.id,
          unpaidHoldCustomerName: unpaidHoldSlot?.booking.customerName,
        };
      } else if (unpaidHoldSlot) {
        status = "UNPAID_HOLD";
        color = "YELLOW";
        canBook = true; // Can be booked via QRIS DP/Full to override!
        canOverride = true;
        meta = {
          bookingId: unpaidHoldSlot.booking.id,
          bookingCode: unpaidHoldSlot.booking.bookingCode,
          customerName: unpaidHoldSlot.booking.customerName,
          bookingStatus: unpaidHoldSlot.booking.status,
          unpaidHoldBookingId: unpaidHoldSlot.booking.id,
          unpaidHoldCustomerName: unpaidHoldSlot.booking.customerName,
        };
      }

      slots.push({
        courtId: court.id,
        playDate,
        startHour: h,
        endHour: h + 1,
        pricePerHour: resolved.pricePerHour,
        normalPrice,
        isPeak: resolved.isPeak,
        ruleLabel: resolved.ruleLabel,
        status,
        color,
        canBook,
        canOverride,
        ...meta,
      });
    }

    const availableCount = slots.filter((s) => s.status === "AVAILABLE").length;
    const overridableCount = slots.filter((s) => s.status === "UNPAID_HOLD").length;

    return {
      id: court.id,
      code: court.code,
      name: court.name,
      surfaceType: court.surfaceType,
      isIndoor: court.isIndoor,
      description: court.description,
      imageUrl: court.imageUrl,
      status: court.status,
      displayOrder: court.displayOrder,
      basePrice: court.basePrice,
      pricingRules: court.pricingRules,
      availableCount,
      overridableCount,
      slots,
    };
  });

  return {
    playDate,
    openHour,
    closeHour,
    minPrice: Number.isFinite(minPrice) ? minPrice : 30000,
    venue,
    courts: courtSchedules,
  };
}

export async function updateCourtConfig(
  courtId: string,
  data: {
    name?: string;
    surfaceType?: string;
    description?: string;
    status?: "ACTIVE" | "MAINTENANCE";
    basePrice?: number;
  }
) {
  await ensureSqlitePragmas();
  const exists = await prisma.court.findUnique({ where: { id: courtId } });
  if (!exists) throw new AppError("Lapangan tidak ditemukan.", 404, "NOT_FOUND");
  return prisma.court.update({ where: { id: courtId }, data });
}

export async function updateCourtPricingRules(
  courtId: string,
  rules: Array<{
    label: string;
    dayType: "WEEKDAY" | "WEEKEND";
    startHour: number;
    endHour: number;
    pricePerHour: number;
    isPeak: boolean;
  }>
) {
  await ensureSqlitePragmas();
  const exists = await prisma.court.findUnique({ where: { id: courtId } });
  if (!exists) throw new AppError("Lapangan tidak ditemukan.", 404, "NOT_FOUND");

  return prisma.$transaction(async (tx) => {
    await tx.pricingRule.deleteMany({ where: { courtId } });
    await tx.pricingRule.createMany({
      data: rules.map((r) => ({ ...r, courtId })),
    });
    return tx.pricingRule.findMany({
      where: { courtId },
      orderBy: [{ dayType: "asc" }, { startHour: "asc" }],
    });
  });
}

export async function updateVenueSettings(data: {
  venueName?: string;
  address?: string;
  description?: string;
  rules?: string;
  openHour?: number;
  closeHour?: number;
  dpPercent?: number;
  holdMinutes?: number;
  rescheduleMinHours?: number;
  maxRescheduleCount?: number;
  whatsappAdmin?: string;
}) {
  await ensureSqlitePragmas();
  return prisma.venueSetting.upsert({
    where: { id: "default" },
    update: data,
    create: { id: "default", ...data },
  });
}
