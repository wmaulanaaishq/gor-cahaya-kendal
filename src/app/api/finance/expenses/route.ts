import {
  createExpense,
  createExpenseSchema,
} from "@/modules/finance-analytics/service";
import { requireRole } from "@/modules/auth/session";
import { fail, ok } from "@/shared/utils/api-response";

export async function POST(req: Request) {
  try {
    const actor = await requireRole(["ADMIN", "OWNER"]);
    const body = await req.json();
    const parsed = createExpenseSchema.parse(body);
    const expense = await createExpense(parsed, actor);
    return ok({ expense }, 201);
  } catch (err) {
    return fail(err);
  }
}
