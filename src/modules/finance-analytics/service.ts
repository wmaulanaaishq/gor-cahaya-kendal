import { z } from "zod";
import { prisma, ensureSqlitePragmas } from "@/shared/db/prisma";
import { addDaysToDateStr, getTodayWib } from "@/shared/utils/format";
import type { SessionPayload } from "@/modules/auth/session";

export const createExpenseSchema = z.object({
  category: z.enum([
    "LISTRIK_LAMPU",
    "STOK_SHUTTLECOCK",
    "PERAWATAN_LAPANGAN",
    "KEBERSIHAN",
    "GAJI",
    "LAINNYA",
  ]),
  description: z.string().min(3, "Deskripsi pengeluaran minimal 3 karakter").max(200),
  amount: z.number().int().min(1000, "Nominal minimal Rp 1.000"),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  paymentMethod: z.enum(["CASH", "QRIS"]).optional().default("CASH"),
});

export function resolveDateRange(
  period: string | null,
  fromParam?: string | null,
  toParam?: string | null
): { fromDate: string; toDate: string } {
  const today = getTodayWib();
  if (fromParam && toParam) {
    return { fromDate: fromParam, toDate: toParam };
  }
  switch (period) {
    case "daily":
      return { fromDate: today, toDate: today };
    case "weekly":
      return { fromDate: addDaysToDateStr(today, -6), toDate: today };
    case "monthly":
    default:
      return { fromDate: addDaysToDateStr(today, -29), toDate: today };
  }
}

export async function createExpense(
  input: z.infer<typeof createExpenseSchema>,
  actor: SessionPayload
) {
  await ensureSqlitePragmas();

  return prisma.$transaction(async (tx) => {
    const expense = await tx.expense.create({
      data: {
        category: input.category,
        description: input.description.trim(),
        amount: input.amount,
        expenseDate: input.expenseDate,
        recordedById: actor.userId,
      },
    });

    await tx.cashLedger.create({
      data: {
        entryDate: input.expenseDate,
        direction: "EXPENSE",
        category: "OPERATIONAL_EXPENSE",
        paymentMethod: input.paymentMethod,
        amount: input.amount,
        description: `[${input.category}] ${expense.description}`,
        expenseId: expense.id,
      },
    });

    return expense;
  });
}

export async function getFinancialSummary(fromDate: string, toDate: string) {
  await ensureSqlitePragmas();

  const [ledgerEntries, expenses] = await Promise.all([
    prisma.cashLedger.findMany({
      where: {
        entryDate: { gte: fromDate, lte: toDate },
      },
      orderBy: [{ entryDate: "desc" }, { createdAt: "desc" }],
    }),
    prisma.expense.findMany({
      where: {
        expenseDate: { gte: fromDate, lte: toDate },
      },
      include: { recordedBy: { select: { name: true } } },
      orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
    }),
  ]);

  let totalIncome = 0;
  let totalExpense = 0;
  let incomeQris = 0;
  let incomeCash = 0;

  const incomeByCategory: Record<string, number> = {
    BOOKING_DP: 0,
    BOOKING_SETTLEMENT: 0,
    DP_FORFEITED: 0,
    RACKET_RENTAL: 0,
    SHUTTLECOCK_SALE: 0,
  };

  const dailyMap = new Map<string, { date: string; income: number; expense: number; netProfit: number }>();

  for (const entry of ledgerEntries) {
    const day = dailyMap.get(entry.entryDate) ?? {
      date: entry.entryDate,
      income: 0,
      expense: 0,
      netProfit: 0,
    };

    if (entry.direction === "INCOME") {
      totalIncome += entry.amount;
      day.income += entry.amount;
      if (entry.paymentMethod === "QRIS") incomeQris += entry.amount;
      else incomeCash += entry.amount;
      incomeByCategory[entry.category] = (incomeByCategory[entry.category] ?? 0) + entry.amount;
    } else {
      totalExpense += entry.amount;
      day.expense += entry.amount;
    }

    day.netProfit = day.income - day.expense;
    dailyMap.set(entry.entryDate, day);
  }

  const dailyTrend = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  return {
    fromDate,
    toDate,
    totalIncome,
    totalExpense,
    netProfit: totalIncome - totalExpense,
    incomeQris,
    incomeCash,
    incomeByCategory,
    dailyTrend,
    ledgerEntries,
    expenses,
  };
}

export async function getOccupancyAnalytics(fromDate: string, toDate: string) {
  await ensureSqlitePragmas();

  const [venue, courts, bookedSlots] = await Promise.all([
    prisma.venueSetting.findUnique({ where: { id: "default" } }),
    prisma.court.findMany({ orderBy: { displayOrder: "asc" } }),
    prisma.bookingSlot.findMany({
      where: {
        playDate: { gte: fromDate, lte: toDate },
        lockStatus: "LOCKED",
      },
    }),
  ]);

  const openHour = venue?.openHour ?? 7;
  const closeHour = venue?.closeHour ?? 23;
  const hoursPerDay = Math.max(1, closeHour - openHour);

  // Number of calendar days inclusive
  const [y1, m1, d1] = fromDate.split("-").map(Number);
  const [y2, m2, d2] = toDate.split("-").map(Number);
  const diffDays = Math.max(
    1,
    Math.round(
      (Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / (1000 * 60 * 60 * 24)
    ) + 1
  );

  const byCourt = courts.map((court) => {
    const bookedCount = bookedSlots.filter((s) => s.courtId === court.id).length;
    const totalCapacity = hoursPerDay * diffDays;
    const occupancyRate = Number(((bookedCount / totalCapacity) * 100).toFixed(1));
    return {
      courtId: court.id,
      courtCode: court.code,
      courtName: court.name,
      bookedHours: bookedCount,
      totalCapacityHours: totalCapacity,
      occupancyRate,
    };
  });

  const byHour = [];
  const courtCount = Math.max(1, courts.length);
  for (let h = openHour; h < closeHour; h++) {
    const bookedCount = bookedSlots.filter((s) => s.startHour === h).length;
    const slotCapacity = courtCount * diffDays;
    const occupancyRate = Number(((bookedCount / slotCapacity) * 100).toFixed(1));
    byHour.push({
      hour: h,
      label: `${String(h).padStart(2, "0")}:00`,
      bookedCount,
      slotCapacity,
      occupancyRate,
      isPeak: h >= 18,
    });
  }

  const totalBookedHours = bookedSlots.length;
  const totalVenueCapacity = courtCount * hoursPerDay * diffDays;
  const overallOccupancyRate = Number(((totalBookedHours / totalVenueCapacity) * 100).toFixed(1));

  // Identify quietest & busiest hours to support data-driven promo decisions
  const sortedByRate = [...byHour].sort((a, b) => b.occupancyRate - a.occupancyRate);
  const peakHours = sortedByRate.slice(0, 3);
  const quietHours = [...byHour]
    .sort((a, b) => a.occupancyRate - b.occupancyRate)
    .slice(0, 3);

  return {
    fromDate,
    toDate,
    daysCount: diffDays,
    totalBookedHours,
    totalVenueCapacity,
    overallOccupancyRate,
    byCourt,
    byHour,
    peakHours,
    quietHours,
  };
}
