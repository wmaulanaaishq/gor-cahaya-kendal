import { NextRequest, NextResponse } from "next/server";
import { resolveDateRange } from "@/modules/finance-analytics/service";
import {
  exportFinanceCsv,
  exportFinanceExcel,
  exportFinancePdf,
} from "@/modules/finance-analytics/export";
import { requireRole } from "@/modules/auth/session";
import { fail } from "@/shared/utils/api-response";

export async function GET(req: NextRequest) {
  try {
    await requireRole(["ADMIN", "OWNER"]);
    const format = (req.nextUrl.searchParams.get("format") ?? "csv").toLowerCase();
    const period = req.nextUrl.searchParams.get("period");
    const from = req.nextUrl.searchParams.get("from");
    const to = req.nextUrl.searchParams.get("to");
    const { fromDate, toDate } = resolveDateRange(period, from, to);

    if (format === "xlsx") {
      const buf = await exportFinanceExcel(fromDate, toDate);
      return new NextResponse(new Uint8Array(buf), {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="laporan-laba-rugi-${fromDate}_${toDate}.xlsx"`,
        },
      });
    }

    if (format === "pdf") {
      const buf = await exportFinancePdf(fromDate, toDate);
      return new NextResponse(new Uint8Array(buf), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="laporan-laba-rugi-${fromDate}_${toDate}.pdf"`,
        },
      });
    }

    const csv = await exportFinanceCsv(fromDate, toDate);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="laporan-laba-rugi-${fromDate}_${toDate}.csv"`,
      },
    });
  } catch (err) {
    return fail(err);
  }
}
