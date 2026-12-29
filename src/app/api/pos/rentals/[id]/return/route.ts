import { z } from "zod";
import { markRacketReturned } from "@/modules/pos-inventory/service";
import { requireRole } from "@/modules/auth/session";
import { fail, ok } from "@/shared/utils/api-response";

const returnSchema = z.object({
  source: z.enum(["BOOKING", "POS"]).optional().default("BOOKING"),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireRole(["ADMIN", "OWNER"]);
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const parsed = returnSchema.parse(body);
    const rental = await markRacketReturned(id, parsed.source);
    return ok({ rental });
  } catch (err) {
    return fail(err);
  }
}
