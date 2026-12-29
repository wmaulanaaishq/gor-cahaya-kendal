import "dotenv/config";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "@/shared/db/prisma";
import { createBooking, confirmQrisPayment } from "@/modules/booking-payment/service";
import { settleBookingAtPos, markRacketReturned } from "@/modules/pos-inventory/service";
import {
  createExpense,
  getFinancialSummary,
  getOccupancyAnalytics,
} from "@/modules/finance-analytics/service";
import {
  exportFinanceCsv,
  exportFinanceExcel,
  exportFinancePdf,
} from "@/modules/finance-analytics/export";
import { addDaysToDateStr, getTodayWib } from "@/shared/utils/format";

const TEST_DATE = addDaysToDateStr(getTodayWib(), 16);
let courtId = "";
let racketId = "";
let shuttleId = "";
let adminId = "";
const cleanupBookingIds: string[] = [];
const cleanupExpenseIds: string[] = [];
let initialRacketStock = 0;
let initialShuttleStock = 0;

describe("Modul 4 & 5 — POS Kasir Satu Pintu, Kontrol Stok Raket/Kock, Laba/Rugi & Ekspor", () => {
  beforeAll(async () => {
    const court = await prisma.court.findFirstOrThrow({ orderBy: { displayOrder: "asc" } });
    courtId = court.id;
    const racket = await prisma.inventoryItem.findFirstOrThrow({ where: { category: "RACKET" } });
    const shuttle = await prisma.inventoryItem.findFirstOrThrow({
      where: { category: "SHUTTLECOCK" },
    });
    const admin = await prisma.user.findUniqueOrThrow({ where: { email: "kasir@gor.test" } });

    racketId = racket.id;
    shuttleId = shuttle.id;
    adminId = admin.id;
    initialRacketStock = racket.availableStock;
    initialShuttleStock = shuttle.availableStock;
  });

  afterAll(async () => {
    if (cleanupBookingIds.length > 0) {
      await prisma.cashLedger.deleteMany({ where: { bookingId: { in: cleanupBookingIds } } });
      await prisma.notificationLog.deleteMany({ where: { bookingId: { in: cleanupBookingIds } } });
      await prisma.booking.deleteMany({ where: { id: { in: cleanupBookingIds } } });
    }
    if (cleanupExpenseIds.length > 0) {
      await prisma.cashLedger.deleteMany({ where: { expenseId: { in: cleanupExpenseIds } } });
      await prisma.expense.deleteMany({ where: { id: { in: cleanupExpenseIds } } });
    }
    // Restore inventory stock altered by test
    await prisma.inventoryItem.update({
      where: { id: racketId },
      data: { availableStock: initialRacketStock },
    });
    await prisma.inventoryItem.update({
      where: { id: shuttleId },
      data: { availableStock: initialShuttleStock },
    });
    await prisma.$disconnect();
  });

  it("POS Kasir settles remaining DP + racket rental + shuttlecock sale, and returning racket restores stock", async () => {
    const created = await createBooking(
      {
        courtId,
        playDate: TEST_DATE,
        startHours: [18],
        customerName: "POS Test Player",
        customerPhone: "085700001234",
        paymentOption: "QRIS_DP",
        source: "ONLINE",
        addOns: [],
      },
      null
    );
    cleanupBookingIds.push(created.booking.id);
    await confirmQrisPayment({ orderRef: created.payment!.orderRef });

    // Settle at POS with 1 racket (not yet returned) + 1 shuttlecock
    const settled = await settleBookingAtPos({
      bookingId: created.booking.id,
      paymentMethod: "CASH",
      extraAddOns: [
        { inventoryItemId: racketId, quantity: 1 },
        { inventoryItemId: shuttleId, quantity: 1 },
      ],
      markCompleted: true,
      returnRackets: false,
    });

    expect(settled.booking.status).toBe("COMPLETED");
    expect(settled.booking.remainingBalance).toBe(0);

    const racketAfterBorrow = await prisma.inventoryItem.findUniqueOrThrow({
      where: { id: racketId },
    });
    const shuttleAfterSale = await prisma.inventoryItem.findUniqueOrThrow({
      where: { id: shuttleId },
    });
    expect(racketAfterBorrow.availableStock).toBe(initialRacketStock - 1);
    expect(shuttleAfterSale.availableStock).toBe(initialShuttleStock - 1);

    // Return racket -> stock automatically restored!
    const borrowedAddOn = settled.booking.addOns.find((a) => a.category === "RACKET");
    expect(borrowedAddOn).toBeDefined();
    await markRacketReturned(borrowedAddOn!.id, "BOOKING");

    const racketAfterReturn = await prisma.inventoryItem.findUniqueOrThrow({
      where: { id: racketId },
    });
    expect(racketAfterReturn.availableStock).toBe(initialRacketStock);
  });

  it("Financial Profit/Loss, Occupancy Rate & Excel/CSV/PDF exports produce valid outputs", async () => {
    const today = getTodayWib();
    const fromDate = addDaysToDateStr(today, -10);

    const exp = await createExpense(
      {
        category: "PERAWATAN_LAPANGAN",
        description: "Uji catat biaya perawatan net",
        amount: 25000,
        expenseDate: today,
        paymentMethod: "CASH",
      },
      {
        userId: adminId,
        name: "Kasir",
        email: "kasir@gor.test",
        phone: "081298765432",
        role: "ADMIN",
      }
    );
    cleanupExpenseIds.push(exp.id);

    const summary = await getFinancialSummary(fromDate, today);
    expect(summary.netProfit).toBe(summary.totalIncome - summary.totalExpense);
    expect(summary.totalIncome).toBeGreaterThan(0);

    const occupancy = await getOccupancyAnalytics(fromDate, today);
    expect(occupancy.byCourt.length).toBe(4);
    expect(occupancy.byHour.length).toBe(16);

    const [csv, xlsxBuf, pdfBuf] = await Promise.all([
      exportFinanceCsv(fromDate, today),
      exportFinanceExcel(fromDate, today),
      exportFinancePdf(fromDate, today),
    ]);

    expect(csv).toContain("RINGKASAN LAPORAN LABA / RUGI");
    // Valid XLSX is a ZIP archive starting with "PK"
    expect(xlsxBuf.subarray(0, 2).toString("utf8")).toBe("PK");
    // Valid PDF starts with "%PDF-"
    expect(pdfBuf.subarray(0, 5).toString("utf8")).toBe("%PDF-");
  });
});
