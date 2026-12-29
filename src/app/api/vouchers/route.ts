import { z } from "zod";
import {
  createVoucher,
  createVoucherSchema,
  listVouchers,
  toggleVoucherStatus,
} from "@/modules/customers-promo/service";
import { requireRole } from "@/modules/auth/session";
import { fail, ok } from "@/shared/utils/api-response";

const toggleSchema = z.object({
  id: z.string().min(1),
  isActive: z.boolean(),
});

export async function GET() {
  try {
    const vouchers = await listVouchers();
    return ok({ vouchers });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: Request) {
  try {
    await requireRole(["OWNER"]);
    const body = await req.json();
    const parsed = createVoucherSchema.parse(body);
    const voucher = await createVoucher(parsed);
    return ok({ voucher }, 201);
  } catch (err) {
    return fail(err);
  }
}

export async function PATCH(req: Request) {
  try {
    await requireRole(["OWNER"]);
    const body = await req.json();
    const parsed = toggleSchema.parse(body);
    const voucher = await toggleVoucherStatus(parsed.id, parsed.isActive);
    return ok({ voucher });
  } catch (err) {
    return fail(err);
  }
}
