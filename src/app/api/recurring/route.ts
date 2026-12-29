import {
  createRecurringMemberPlan,
  createRecurringPlanSchema,
  listRecurringPlans,
} from "@/modules/customers-promo/service";
import { requireRole } from "@/modules/auth/session";
import { fail, ok } from "@/shared/utils/api-response";

export async function GET() {
  try {
    await requireRole(["ADMIN", "OWNER"]);
    const plans = await listRecurringPlans();
    return ok({ plans });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: Request) {
  try {
    await requireRole(["ADMIN", "OWNER"]);
    const body = await req.json();
    const parsed = createRecurringPlanSchema.parse(body);
    const result = await createRecurringMemberPlan(parsed);
    return ok(result, 201);
  } catch (err) {
    return fail(err);
  }
}
