import { NextRequest } from "next/server";
import {
  getFinancialSummary,
  resolveDateRange,
} from "@/modules/finance-analytics/service";
import { requireRole } from "@/modules/auth/session";
import { fail, ok } from "@/shared/utils/api-response";

export async function GET(req: NextRequest) {
  try {
    await requireRole(["ADMIN", "OWNER"]);
    const period = req.nextUrl.searchParams.get("period");
    const from = req.nextUrl.searchParams.get("from");
    const to = req.nextUrl.searchParams.get("to");
    const { fromDate, toDate } = resolveDateRange(period, from, to);
    const summary = await getFinancialSummary(fromDate, toDate);
    return ok(summary);
  } catch (err) {
    return fail(err);
  }
}
