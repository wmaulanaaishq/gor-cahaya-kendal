import { listNotificationLogs } from "@/modules/customers-promo/service";
import { requireRole } from "@/modules/auth/session";
import { fail, ok } from "@/shared/utils/api-response";

export async function GET() {
  try {
    await requireRole(["ADMIN", "OWNER"]);
    const logs = await listNotificationLogs(60);
    return ok({ logs });
  } catch (err) {
    return fail(err);
  }
}
