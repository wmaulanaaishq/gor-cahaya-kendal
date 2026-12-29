import {
  updateInventoryItem,
  updateInventorySchema,
} from "@/modules/pos-inventory/service";
import { requireRole } from "@/modules/auth/session";
import { fail, ok } from "@/shared/utils/api-response";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireRole(["ADMIN", "OWNER"]);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateInventorySchema.parse(body);
    const item = await updateInventoryItem(id, parsed);
    return ok({ item });
  } catch (err) {
    return fail(err);
  }
}
