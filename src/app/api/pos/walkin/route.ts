import { createWalkInPosSale, walkInPosSchema } from "@/modules/pos-inventory/service";
import { requireRole } from "@/modules/auth/session";
import { fail, ok } from "@/shared/utils/api-response";

export async function POST(req: Request) {
  try {
    const actor = await requireRole(["ADMIN", "OWNER"]);
    const body = await req.json();
    const parsed = walkInPosSchema.parse(body);
    const sale = await createWalkInPosSale(parsed, actor);
    return ok({ sale }, 201);
  } catch (err) {
    return fail(err);
  }
}
