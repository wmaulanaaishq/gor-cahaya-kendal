import { NextRequest } from "next/server";
import { getScheduleForDate } from "@/modules/courts-schedule/service";
import { getTodayWib } from "@/shared/utils/format";
import { fail, ok } from "@/shared/utils/api-response";

export async function GET(req: NextRequest) {
  try {
    const dateParam = req.nextUrl.searchParams.get("date");
    const playDate =
      dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : getTodayWib();
    const data = await getScheduleForDate(playDate);
    return ok(data);
  } catch (err) {
    return fail(err);
  }
}
