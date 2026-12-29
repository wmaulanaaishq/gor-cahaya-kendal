import "dotenv/config";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "@/shared/db/prisma";
import { createBooking, confirmQrisPayment } from "@/modules/booking-payment/service";
import { expirePendingBookings } from "@/modules/courts-schedule/service";
import { rescheduleBooking, cancelBooking } from "@/modules/reschedule-cancel/service";
import { addDaysToDateStr, getTodayWib } from "@/shared/utils/format";

const TEST_DATE = addDaysToDateStr(getTodayWib(), 14);
const TEST_DATE_2 = addDaysToDateStr(getTodayWib(), 15);
let court1Id = "";
let customerUserId = "";
const createdBookingIds: string[] = [];

describe("Modul 2 & 3 — Concurrency Locking, QRIS Timer, Override Slot Kuning, Reschedule & Cancel", () => {
  beforeAll(async () => {
    const court = await prisma.court.findFirstOrThrow({ orderBy: { displayOrder: "asc" } });
    court1Id = court.id;
    const customer = await prisma.user.findUniqueOrThrow({ where: { email: "pelanggan@gor.test" } });
    customerUserId = customer.id;

    // Clean any leftovers on test dates
    await prisma.bookingSlot.deleteMany({
      where: { playDate: { in: [TEST_DATE, TEST_DATE_2] } },
    });
  });

  afterAll(async () => {
    if (createdBookingIds.length > 0) {
      await prisma.cashLedger.deleteMany({ where: { bookingId: { in: createdBookingIds } } });
      await prisma.notificationLog.deleteMany({ where: { bookingId: { in: createdBookingIds } } });
      await prisma.booking.deleteMany({ where: { id: { in: createdBookingIds } } });
    }
    await prisma.$disconnect();
  });

  it("0% Double Booking: 5 parallel QRIS requests on the same slot allow ONLY 1 winner", async () => {
    const requests = Array.from({ length: 5 }, (_, idx) =>
      createBooking(
        {
          courtId: court1Id,
          playDate: TEST_DATE,
          startHours: [10],
          customerName: `Concurrent Player ${idx + 1}`,
          customerPhone: `0811000000${idx}`,
          paymentOption: "QRIS_DP",
          source: "ONLINE",
          addOns: [],
        },
        null
      )
    );

    const results = await Promise.allSettled(requests);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    for (const r of fulfilled) {
      if (r.status === "fulfilled") createdBookingIds.push(r.value.booking.id);
    }

    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(4);
  });

  it("QRIS Countdown Timer Expiry releases the slot lock automatically", async () => {
    const created = await createBooking(
      {
        courtId: court1Id,
        playDate: TEST_DATE,
        startHours: [11],
        customerName: "Timer Tester",
        customerPhone: "081200001111",
        paymentOption: "QRIS_DP",
        source: "ONLINE",
        addOns: [],
      },
      null
    );
    createdBookingIds.push(created.booking.id);

    // Force expiredAt into the past to simulate 10 minutes elapsed
    const past = new Date(Date.now() - 60_000);
    await prisma.booking.update({
      where: { id: created.booking.id },
      data: { expiredAt: past },
    });

    const expiredCount = await expirePendingBookings();
    expect(expiredCount).toBeGreaterThanOrEqual(1);

    const refreshed = await prisma.booking.findUniqueOrThrow({
      where: { id: created.booking.id },
      include: { slots: true },
    });
    expect(refreshed.status).toBe("EXPIRED");
    expect(refreshed.slots[0].activeLockKey).toBeNull();

    // Another customer can now book the exact same slot!
    const nextBooking = await createBooking(
      {
        courtId: court1Id,
        playDate: TEST_DATE,
        startHours: [11],
        customerName: "Next Player",
        customerPhone: "081200002222",
        paymentOption: "QRIS_DP",
        source: "ONLINE",
        addOns: [],
      },
      null
    );
    createdBookingIds.push(nextBooking.booking.id);
    expect(nextBooking.booking.status).toBe("PAYMENT_PENDING");
  });

  it("Hold & Override Engine: QRIS DP payer automatically overrides Yellow (Unpaid Hold) slot and sends WA notification", async () => {
    // 1. Player A books without DP (Yellow)
    const bookingA = await createBooking(
      {
        courtId: court1Id,
        playDate: TEST_DATE,
        startHours: [19],
        customerName: "Pemesan Tanpa DP",
        customerPhone: "085511112222",
        paymentOption: "PAY_AT_VENUE",
        source: "ONLINE",
        addOns: [],
      },
      null
    );
    createdBookingIds.push(bookingA.booking.id);
    expect(bookingA.booking.status).toBe("UNPAID_HOLD");

    // 2. Another PAY_AT_VENUE attempt on same slot must be rejected
    await expect(
      createBooking(
        {
          courtId: court1Id,
          playDate: TEST_DATE,
          startHours: [19],
          customerName: "Pemesan Tanpa DP 2",
          customerPhone: "085533334444",
          paymentOption: "PAY_AT_VENUE",
          source: "ONLINE",
          addOns: [],
        },
        null
      )
    ).rejects.toThrow(/Tanpa DP/i);

    // 3. Player B initiates QRIS DP on the same Yellow slot
    const bookingB = await createBooking(
      {
        courtId: court1Id,
        playDate: TEST_DATE,
        startHours: [19],
        customerName: "Pembayar QRIS DP",
        customerPhone: "085599998888",
        paymentOption: "QRIS_DP",
        source: "ONLINE",
        addOns: [],
      },
      null
    );
    createdBookingIds.push(bookingB.booking.id);
    expect(bookingB.isOverridingPending).toBe(true);

    // Before webhook paid, Player A is STILL UNPAID_HOLD
    const aBeforePay = await prisma.booking.findUniqueOrThrow({ where: { id: bookingA.booking.id } });
    expect(aBeforePay.status).toBe("UNPAID_HOLD");

    // 4. Player B completes QRIS payment via webhook -> triggers override!
    const confirm = await confirmQrisPayment({ orderRef: bookingB.payment!.orderRef });
    expect(confirm.booking.status).toBe("LOCKED_DP");
    expect(confirm.overriddenCount).toBe(1);

    const aAfterPay = await prisma.booking.findUniqueOrThrow({
      where: { id: bookingA.booking.id },
      include: { slots: true, notifications: true },
    });
    expect(aAfterPay.status).toBe("OVERRIDDEN_CANCELLED");
    expect(aAfterPay.slots[0].lockStatus).toBe("RELEASED");
    expect(aAfterPay.notifications.some((n) => n.eventType === "SLOT_OVERRIDDEN")).toBe(true);
  });

  it("Reschedule enforces max 1x & calculates dynamic price diff (Siang -> Peak Malam), and Cancel records DP Forfeit", async () => {
    const actor = {
      userId: customerUserId,
      name: "Dimas Pratama",
      email: "pelanggan@gor.test",
      phone: "085612345678",
      role: "CUSTOMER" as const,
    };

    // Book daytime slot (14:00, Rp 35,000) & confirm QRIS DP (50% = Rp 17,500)
    const created = await createBooking(
      {
        courtId: court1Id,
        playDate: TEST_DATE,
        startHours: [14],
        customerName: actor.name,
        customerPhone: actor.phone,
        paymentOption: "QRIS_DP",
        source: "ONLINE",
        addOns: [],
      },
      actor
    );
    createdBookingIds.push(created.booking.id);
    await confirmQrisPayment({ orderRef: created.payment!.orderRef });

    // Reschedule to Peak Malam (20:00 on TEST_DATE_2) -> higher price!
    const resched = await rescheduleBooking(
      created.booking.id,
      {
        targetCourtId: court1Id,
        targetDate: TEST_DATE_2,
        targetStartHours: [20],
      },
      actor
    );

    expect(resched.booking.rescheduleCount).toBe(1);
    expect(resched.priceDifference).toBeGreaterThan(0);
    expect(resched.booking.remainingBalance).toBe(
      resched.booking.totalAmount - resched.booking.paidAmount
    );

    // Second customer reschedule attempt must fail (max 1x)
    await expect(
      rescheduleBooking(
        created.booking.id,
        {
          targetCourtId: court1Id,
          targetDate: TEST_DATE_2,
          targetStartHours: [21],
        },
        actor
      )
    ).rejects.toThrow(/maksimal 1 kali/i);

    // Cancel booking -> DP becomes FORFEITED and ledger reclassified to DP_FORFEITED
    const cancelled = await cancelBooking(
      created.booking.id,
      { dpDisposition: "FORFEITED", reason: "Batal uji coba" },
      actor
    );
    expect(cancelled.status).toBe("CANCELLED");
    expect(cancelled.dpDisposition).toBe("FORFEITED");

    const forfeitedLedger = await prisma.cashLedger.findFirst({
      where: { bookingId: created.booking.id, category: "DP_FORFEITED" },
    });
    expect(forfeitedLedger).not.toBeNull();
  });
});
