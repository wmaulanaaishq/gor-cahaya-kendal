import { z } from "zod";
import { confirmQrisPayment } from "@/modules/booking-payment/service";
import { fail, ok } from "@/shared/utils/api-response";

const webhookSchema = z.object({
  orderRef: z.string().optional(),
  bookingCode: z.string().optional(),
  providerRef: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = webhookSchema.parse(body);
    const outcome = await confirmQrisPayment(parsed);
    return ok(outcome);
  } catch (err) {
    return fail(err);
  }
}
