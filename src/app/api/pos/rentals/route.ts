import { listActiveRacketRentals } from "@/modules/pos-inventory/service";
import { requireRole } from "@/modules/auth/session";
import { fail, ok } from "@/shared/utils/api-response";

export async function GET() {
  try {
    await requireRole(["ADMIN", "OWNER"]);
    const data = await listActiveRacketRentals();
    return ok(data);
  } catch (err) {
    return fail(err);
  }
}
