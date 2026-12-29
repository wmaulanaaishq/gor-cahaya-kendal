import { z } from "zod";
import { updateCourtConfig, updateCourtPricingRules } from "@/modules/courts-schedule/service";
import { requireRole } from "@/modules/auth/session";
import { fail, ok } from "@/shared/utils/api-response";

const courtPatchSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  surfaceType: z.string().min(2).max(80).optional(),
  description: z.string().min(4).max(300).optional(),
  status: z.enum(["ACTIVE", "MAINTENANCE"]).optional(),
  basePrice: z.number().int().min(10000).optional(),
  pricingRules: z
    .array(
      z.object({
        label: z.string().min(2).max(60),
        dayType: z.enum(["WEEKDAY", "WEEKEND"]),
        startHour: z.number().int().min(0).max(23),
        endHour: z.number().int().min(1).max(24),
        pricePerHour: z.number().int().min(10000),
        isPeak: z.boolean(),
      })
    )
    .optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireRole(["OWNER"]);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = courtPatchSchema.parse(body);
    const { pricingRules, ...courtData } = parsed;

    const court = await updateCourtConfig(id, courtData);
    const rules = pricingRules ? await updateCourtPricingRules(id, pricingRules) : undefined;
    return ok({ court, pricingRules: rules });
  } catch (err) {
    return fail(err);
  }
}
