"use client";

import { useCallback, useEffect, useState } from "react";
import { Download } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { DashboardShell } from "@/shared/components/DashboardShell";
import { formatRupiah } from "@/shared/utils/format";

interface FinanceSummary {
  fromDate: string;
  toDate: string;
  totalIncome: number;
  totalExpense: number;
  netProfit: number;
  incomeQris: number;
  incomeCash: number;
  incomeByCategory: Record<string, number>;
}

interface OccupancyData {
  overallOccupancyRate: number;
  totalBookedHours: number;
  totalVenueCapacity: number;
  byCourt: Array<{
    courtCode: string;
    courtName: string;
    bookedHours: number;
    occupancyRate: number;
  }>;
  byHour: Array<{
    hour: number;
    label: string;
    bookedCount: number;
    occupancyRate: number;
    isPeak: boolean;
  }>;
  peakHours: Array<{ label: string; occupancyRate: number }>;
  quietHours: Array<{ label: string; occupancyRate: number }>;
}

export default function OwnerDashboardPage() {
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly">("monthly");
  const [finance, setFinance] = useState<FinanceSummary | null>(null);
  const [occupancy, setOccupancy] = useState<OccupancyData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async (p: string) => {
    setLoading(true);
    const [fRes, oRes] = await Promise.all([
      fetch(`/api/finance/summary?period=${p}`),
      fetch(`/api/analytics/occupancy?period=${p}`),
    ]);
    const [fJson, oJson] = await Promise.all([fRes.json(), oRes.json()]);
    if (fJson.ok) setFinance(fJson.data);
    if (oJson.ok) setOccupancy(oJson.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAll(period);
  }, [period, loadAll]);

  return (
    <DashboardShell
      title="Keuangan & Analitik Okupansi"
      subtitle="Pantau Laba Bersih (Net Profit), Tunai vs QRIS, serta tingkat keterisian 4 lapangan."
      tabs={[
        { href: "/owner", label: "Laba/Rugi & Okupansi" },
        { href: "/admin/finance", label: "Kas & Input Pengeluaran" },
      ]}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as "daily" | "weekly" | "monthly")}
            className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold"
          >
            <option value="daily">Hari Ini</option>
            <option value="weekly">7 Hari Terakhir</option>
            <option value="monthly">30 Hari Terakhir</option>
          </select>
          <a
            href={`/api/finance/export?format=xlsx&period=${period}`}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
          >
            <Download className="h-3.5 w-3.5" />
            Excel (.xlsx)
          </a>
          <a
            href={`/api/finance/export?format=csv&period=${period}`}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
          >
            CSV
          </a>
          <a
            href={`/api/finance/export?format=pdf&period=${period}`}
            className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
          >
            PDF
          </a>
        </div>
      }
    >
      {/* Top 4 Minimalist KPI Cards */}
      {loading && !finance ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-10 text-center text-sm text-zinc-500">
          Memuat laporan Laba/Rugi &amp; analitik okupansi...
        </div>
      ) : (
      <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-5">
          <p className="text-xs font-medium text-zinc-500">Total Pemasukan</p>
          <p className="tabular-nums mt-1.5 text-2xl font-bold text-zinc-900">
            {formatRupiah(finance?.totalIncome ?? 0)}
          </p>
          <p className="tabular-nums mt-1 text-xs text-zinc-500">
            QRIS {formatRupiah(finance?.incomeQris ?? 0)} · Tunai{" "}
            {formatRupiah(finance?.incomeCash ?? 0)}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5">
          <p className="text-xs font-medium text-zinc-500">Total Pengeluaran</p>
          <p className="tabular-nums mt-1.5 text-2xl font-bold text-red-600">
            {formatRupiah(finance?.totalExpense ?? 0)}
          </p>
          <p className="mt-1 text-xs text-zinc-500">Biaya operasional &amp; refund DP</p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5">
          <p className="text-xs font-medium text-zinc-500">Laba Bersih (Net Profit)</p>
          <p className="tabular-nums mt-1.5 text-2xl font-bold text-emerald-700">
            {formatRupiah(finance?.netProfit ?? 0)}
          </p>
          <p className="mt-1 text-xs text-zinc-500">Tanpa potongan komisi pihak ketiga</p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5">
          <p className="text-xs font-medium text-zinc-500">Rata-Rata Occupancy Rate</p>
          <p className="tabular-nums mt-1.5 text-2xl font-bold text-zinc-900">
            {occupancy?.overallOccupancyRate ?? 0}%
          </p>
          <p className="tabular-nums mt-1 text-xs text-zinc-500">
            {occupancy?.totalBookedHours ?? 0} dari {occupancy?.totalVenueCapacity ?? 0} jam slot
          </p>
        </div>
      </div>

      {/* Occupancy Rate Charts */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Hourly Occupancy Rate Chart */}
        <div className="rounded-xl border border-zinc-200 bg-white p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-zinc-900">
                Tingkat Okupansi per Jam Operasional (07:00 – 22:00)
              </h2>
              <p className="text-xs text-zinc-500">
                Identifikasi jam ramai (Peak Hour) dan jam sepi untuk strategi voucher promo.
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-zinc-500">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs bg-zinc-300" /> Jam Normal
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs bg-emerald-700" /> Peak Hour Malam
              </span>
            </div>
          </div>

          <div className="mt-5 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={occupancy?.byHour ?? []} margin={{ top: 5, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#71717a" }} />
                <YAxis unit="%" tick={{ fontSize: 11, fill: "#71717a" }} />
                <Tooltip
                  formatter={(v: number) => [`${v}%`, "Okupansi"]}
                  contentStyle={{
                    borderRadius: 8,
                    border: "1px solid #e5e7eb",
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="occupancyRate" radius={[4, 4, 0, 0]}>
                  {(occupancy?.byHour ?? []).map((entry) => (
                    <Cell
                      key={entry.hour}
                      fill={entry.isPeak ? "#047857" : "#a1a1aa"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {occupancy && (
            <div className="mt-4 grid grid-cols-1 gap-3 border-t border-zinc-100 pt-4 text-xs sm:grid-cols-2">
              <div className="rounded-lg bg-[#F7F8FA] p-3">
                <p className="font-semibold text-zinc-900">Jam Paling Ramai (Peak)</p>
                <p className="tabular-nums mt-1 text-zinc-600">
                  {occupancy.peakHours
                    .map((h) => `${h.label} (${h.occupancyRate}%)`)
                    .join(" · ")}
                </p>
              </div>
              <div className="rounded-lg bg-[#F7F8FA] p-3">
                <p className="font-semibold text-zinc-900">Rekomendasi Promo Jam Sepi</p>
                <p className="tabular-nums mt-1 text-zinc-600">
                  {occupancy.quietHours
                    .map((h) => `${h.label} (${h.occupancyRate}%)`)
                    .join(" · ")}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Occupancy per 4 Courts + Revenue Breakdown */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-sm font-bold text-zinc-900">Okupansi per Lapangan (4 Lapangan)</h2>
            <div className="mt-4 space-y-3">
              {occupancy?.byCourt.map((c) => (
                <div key={c.courtCode}>
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-zinc-800">{c.courtName}</span>
                    <span className="tabular-nums font-bold text-zinc-900">
                      {c.occupancyRate}% ({c.bookedHours} jam)
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-zinc-100">
                    <div
                      className="h-full rounded-full bg-emerald-700"
                      style={{ width: `${Math.min(100, c.occupancyRate)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-sm font-bold text-zinc-900">Rincian Sumber Pemasukan</h2>
            <div className="mt-3 space-y-2 text-xs">
              {[
                { key: "BOOKING_DP", label: "Pembayaran DP Lapangan" },
                { key: "BOOKING_SETTLEMENT", label: "Pelunasan & Member Lapangan" },
                { key: "DP_FORFEITED", label: "Pendapatan DP Hangus" },
                { key: "RACKET_RENTAL", label: "Sewa Raket" },
                { key: "SHUTTLECOCK_SALE", label: "Penjualan Shuttlecock" },
              ].map((row) => (
                <div key={row.key} className="flex justify-between border-b border-zinc-100 pb-2">
                  <span className="text-zinc-600">{row.label}</span>
                  <span className="tabular-nums font-semibold text-zinc-900">
                    {formatRupiah(finance?.incomeByCategory?.[row.key] ?? 0)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      </>
      )}
    </DashboardShell>
  );
}
