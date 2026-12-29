import { NextRequest } from "next/server";
import {
  createInventoryItem,
  createInventorySchema,
  listInventory,
} from "@/modules/pos-inventory/service";
import { requireRole } from "@/modules/auth/session";
import { fail, ok } from "@/shared/utils/api-response";

export async function GET(req: NextRequest) {
  try {
    const onlyActive = req.nextUrl.searchParams.get("active") === "true";
    const items = await listInventory(onlyActive);
    return ok({ items });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: Request) {
  try {
    await requireRole(["ADMIN", "OWNER"]);
    const body = await req.json();
    const parsed = createInventorySchema.parse(body);
    const item = await createInventoryItem(parsed);
    return ok({ item }, 201);
  } catch (err) {
    return fail(err);
  }
}
