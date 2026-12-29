import {
  settleBookingAtPos,
  settleBookingPosSchema,
} from "@/modules/pos-inventory/service";
import { requireRole } from "@/modules/auth/session";
import { fail, ok } from "@/shared/utils/api-response";

export async function POST(req: Request) {
  try {
    await requireRole(["ADMIN", "OWNER"]);
    const body = await req.json();
    const parsed = settleBookingPosSchema.parse(body);
    const result = await settleBookingAtPos(parsed);
    return ok(result);
  } catch (err) {
    return fail(err);
  }
}
