import { listCustomersWithStats } from "@/modules/customers-promo/service";
import { requireRole } from "@/modules/auth/session";
import { fail, ok } from "@/shared/utils/api-response";

export async function GET() {
  try {
    await requireRole(["ADMIN", "OWNER"]);
    const customers = await listCustomersWithStats();
    return ok({ customers });
  } catch (err) {
    return fail(err);
  }
}
