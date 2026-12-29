import { NextRequest } from "next/server";
import { prisma } from "@/shared/db/prisma";
import { getCurrentUser } from "@/modules/auth/session";
import { expirePendingBookings } from "@/modules/courts-schedule/service";
import { createBooking, createBookingSchema } from "@/modules/booking-payment/service";
import { createQrisOrder } from "@/modules/booking-payment/qris-adapter";
import { fail, ok } from "@/shared/utils/api-response";

export async function GET(req: NextRequest) {
  try {
    await expirePendingBookings();
    const user = await getCurrentUser();
    const dateParam = req.nextUrl.searchParams.get("date");
    const statusParam = req.nextUrl.searchParams.get("status");
    const searchParam = req.nextUrl.searchParams.get("search")?.trim();
    const phoneParam = req.nextUrl.searchParams.get("phone")?.trim();

    const isStaff = user?.role === "ADMIN" || user?.role === "OWNER";

    // Build filter
    const where: Record<string, unknown> = {};
    if (!isStaff) {
      if (user) {
        where.OR = [{ userId: user.userId }, { customerPhone: user.phone }];
      } else if (phoneParam) {
        where.customerPhone = phoneParam;
      } else {
        return ok({ bookings: [] });
      }
    }

    if (statusParam && statusParam !== "ALL") {
      where.status = statusParam;
    }

    if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      where.slots = { some: { playDate: dateParam } };
    }

    if (searchParam) {
      where.AND = [
        {
          OR: [
            { bookingCode: { contains: searchParam } },
            { customerName: { contains: searchParam } },
            { customerPhone: { contains: searchParam } },
          ],
        },
      ];
    }

    const bookings = await prisma.booking.findMany({
      where,
      include: {
        slots: { include: { court: true }, orderBy: { startHour: "asc" } },
        payments: { orderBy: { createdAt: "desc" } },
        addOns: { orderBy: { addedAt: "asc" } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return ok({ bookings });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: Request) {
  try {
    const actor = await getCurrentUser();
    const body = await req.json();
    const parsed = createBookingSchema.parse(body);
    const result = await createBooking(parsed, actor);

    let qrDataUrl: string | null = null;
    if (result.payment && result.payment.method === "QRIS" && result.payment.status === "PENDING") {
      const qr = await createQrisOrder({
        orderRef: result.payment.orderRef,
        bookingCode: result.booking.bookingCode,
        amount: result.payment.amount,
        customerName: result.booking.customerName,
      });
      qrDataUrl = qr.qrDataUrl;
    }

    return ok({ ...result, qrDataUrl }, 201);
  } catch (err) {
    return fail(err);
  }
}
