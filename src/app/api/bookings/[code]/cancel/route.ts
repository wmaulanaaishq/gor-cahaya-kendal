import { prisma } from "@/shared/db/prisma";
import { requireUser } from "@/modules/auth/session";
import { cancelBooking, cancelBookingSchema } from "@/modules/reschedule-cancel/service";
import { AppError, fail, ok } from "@/shared/utils/api-response";

export async function POST(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const actor = await requireUser();
    const { code } = await context.params;
    const found = await prisma.booking.findFirst({
      where: { OR: [{ id: code }, { bookingCode: code }] },
    });
    if (!found) throw new AppError("Booking tidak ditemukan.", 404, "NOT_FOUND");
    const body = await req.json().catch(() => ({}));
    const parsed = cancelBookingSchema.parse(body);
    const result = await cancelBooking(found.id, parsed, actor);
    return ok({ booking: result });
  } catch (err) {
    return fail(err);
  }
}
