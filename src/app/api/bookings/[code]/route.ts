import { getBookingByCode } from "@/modules/booking-payment/service";
import { generateQrisImage } from "@/modules/booking-payment/qris-adapter";
import { fail, ok } from "@/shared/utils/api-response";

export async function GET(
  _req: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const booking = await getBookingByCode(code);
    const pendingQris = booking.payments.find(
      (p) => p.method === "QRIS" && p.status === "PENDING" && p.qrisPayload
    );
    const qrDataUrl =
      pendingQris?.qrisPayload ? await generateQrisImage(pendingQris.qrisPayload) : null;

    return ok({ booking, pendingPayment: pendingQris ?? null, qrDataUrl });
  } catch (err) {
    return fail(err);
  }
}
