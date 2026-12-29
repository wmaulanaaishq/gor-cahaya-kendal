import { z } from "zod";
import { validateVoucherForCheckout } from "@/modules/customers-promo/service";
import { fail, ok } from "@/shared/utils/api-response";

const validateSchema = z.object({
  code: z.string().min(1),
  courtSubtotal: z.number().int().min(0),
  hasPeakHour: z.boolean(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = validateSchema.parse(body);
    const result = await validateVoucherForCheckout(parsed);
    return ok(result);
  } catch (err) {
    return fail(err);
  }
}
