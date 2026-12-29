import { z } from "zod";
import { getVenueAndCourts, updateVenueSettings } from "@/modules/courts-schedule/service";
import { requireRole } from "@/modules/auth/session";
import { fail, ok } from "@/shared/utils/api-response";

const venueUpdateSchema = z.object({
  venueName: z.string().min(2).max(120).optional(),
  address: z.string().min(5).max(250).optional(),
  description: z.string().min(10).max(1000).optional(),
  rules: z.string().min(5).max(2000).optional(),
  openHour: z.number().int().min(5).max(12).optional(),
  closeHour: z.number().int().min(18).max(24).optional(),
  dpPercent: z.number().int().min(10).max(100).optional(),
  holdMinutes: z.number().int().min(5).max(30).optional(),
  rescheduleMinHours: z.number().int().min(1).max(72).optional(),
  maxRescheduleCount: z.number().int().min(1).max(5).optional(),
  whatsappAdmin: z.string().min(8).max(20).optional(),
});

export async function GET() {
  try {
    const data = await getVenueAndCourts();
    return ok(data);
  } catch (err) {
    return fail(err);
  }
}

export async function PATCH(req: Request) {
  try {
    await requireRole(["OWNER"]);
    const body = await req.json();
    const parsed = venueUpdateSchema.parse(body);
    const updated = await updateVenueSettings(parsed);
    return ok({ venue: updated });
  } catch (err) {
    return fail(err);
  }
}
