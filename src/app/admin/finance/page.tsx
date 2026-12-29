"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Plus } from "lucide-react";
import { DashboardShell } from "@/shared/components/DashboardShell";
import { formatRupiah, getTodayWib } from "@/shared/utils/format";

interface LedgerEntry {
  id: string;
  entryDate: string;
  direction: "INCOME" | "EXPENSE";
  category: string;
  paymentMethod: string;
  amount: number;
  description: string;
}

interface FinanceSummary {
  fromDate: string;
  toDate: string;
  totalIncome: number;
  totalExpense: number;
  netProfit: number;
  incomeQris: number;
  incomeCash: number;
  incomeByCategory: Record<string, number>;
  ledgerEntries: LedgerEntry[];
}

export default function AdminFinancePage() {
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly">("monthly");
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [category, setCategory] = useState("LISTRIK_LAMPU");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState(50000);
  const [expenseDate, setExpenseDate] = useState(getTodayWib());
  const [toast, setToast] = useState<string | null>(null);

  const loadFinance = useCallback(async (p: string) => {
    const res = await fetch(`/api/finance/summary?period=${p}`);
    const json = await res.json();
    if (json.ok) setSummary(json.data);
  }, []);

  useEffect(() => {
    loadFinance(period);
  }, [period, loadFinance]);

  async function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/finance/expenses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category, description, amount, expenseDate, paymentMethod: "CASH" }),
    });
    const json = await res.json();
    if (json.ok) {
      setToast("Pengeluaran operasional tercatat otomatis ke Buku Kas.");
      setDescription("");
      loadFinance(period);
      setTimeout(() => setToast(null), 3000);
    }
  }

  return (
    <DashboardShell
      title="Keuangan & Buku Kas"
      subtitle="Rekap pemasukan otomatis (Tunai vs QRIS) serta catat biaya operasional harian GOR."
      tabs={[
        { href: "/admin/finance", label: "Kas & Input Pengeluaran" },
        { href: "/owner", label: "Laba/Rugi & Okupansi", ownerOnly: true },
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
            Excel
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
      {toast && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          {toast}
        </div>
      )}

      {/* Summary KPI Row */}
      {summary && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-zinc-200 bg-white p-4">
            <p className="text-xs text-zinc-500">Total Pemasukan</p>
            <p className="tabular-nums mt-1 text-xl font-bold text-zinc-900">
              {formatRupiah(summary.totalIncome)}
            </p>
            <p className="tabular-nums mt-1 text-[11px] text-zinc-500">
              QRIS {formatRupiah(summary.incomeQris)} · Tunai {formatRupiah(summary.incomeCash)}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-4">
            <p className="text-xs text-zinc-500">Total Pengeluaran</p>
            <p className="tabular-nums mt-1 text-xl font-bold text-red-600">
              {formatRupiah(summary.totalExpense)}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">Operasional &amp; Refund</p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-4">
            <p className="text-xs text-zinc-500">Laba Bersih (Net Profit)</p>
            <p className="tabular-nums mt-1 text-xl font-bold text-emerald-700">
              {formatRupiah(summary.netProfit)}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">
              {summary.fromDate} s.d. {summary.toDate}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-4">
            <p className="text-xs text-zinc-500">Pendapatan DP Hangus</p>
            <p className="tabular-nums mt-1 text-xl font-bold text-zinc-900">
              {formatRupiah(summary.incomeByCategory.DP_FORFEITED ?? 0)}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">Otomatis dari pembatalan</p>
          </div>
        </div>
      )}

      {/* Input Expense + Ledger Table */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-zinc-200 bg-white p-5 lg:col-span-4">
          <h2 className="text-sm font-bold text-zinc-900">Catat Pengeluaran Operasional</h2>
          <form onSubmit={handleAddExpense} className="mt-4 space-y-3 text-xs">
            <div>
              <label className="mb-1 block font-semibold text-zinc-700">Kategori</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 px-3 py-2"
              >
                <option value="LISTRIK_LAMPU">Listrik / Lampu Lapangan</option>
                <option value="STOK_SHUTTLECOCK">Pembelian Stok Shuttlecock</option>
                <option value="PERAWATAN_LAPANGAN">Perawatan Net / Karpet</option>
                <option value="KEBERSIHAN">Kebersihan GOR</option>
                <option value="GAJI">Gaji / Honor Staf</option>
                <option value="LAINNYA">Lainnya</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-zinc-700">Keterangan</label>
              <input
                type="text"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mis. Beli 10 slop shuttlecock JP Gold"
                className="w-full rounded-lg border border-zinc-200 px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block font-semibold text-zinc-700">Nominal (Rp)</label>
                <input
                  type="number"
                  required
                  min={1000}
                  value={amount}
                  onChange={(e) => setAmount(Number(e.target.value))}
                  className="w-full rounded-lg border border-zinc-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-zinc-700">Tanggal</label>
                <input
                  type="date"
                  required
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 px-3 py-2"
                />
              </div>
            </div>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-zinc-900 py-2.5 font-semibold text-white hover:bg-zinc-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Simpan Pengeluaran
            </button>
          </form>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white lg:col-span-8">
          <div className="border-b border-zinc-200 px-5 py-3.5">
            <h2 className="text-sm font-bold text-zinc-900">Buku Kas Otomatis (Masuk &amp; Keluar)</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-[#F7F8FA] text-zinc-600">
                  <th className="px-4 py-2.5 font-semibold">Tanggal</th>
                  <th className="px-4 py-2.5 font-semibold">Kategori</th>
                  <th className="px-4 py-2.5 font-semibold">Keterangan</th>
                  <th className="px-4 py-2.5 font-semibold">Metode</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {summary?.ledgerEntries.map((e) => (
                  <tr key={e.id}>
                    <td className="tabular-nums px-4 py-2.5 text-zinc-600">{e.entryDate}</td>
                    <td className="px-4 py-2.5 font-medium text-zinc-800">{e.category}</td>
                    <td className="px-4 py-2.5 text-zinc-600">{e.description}</td>
                    <td className="px-4 py-2.5">{e.paymentMethod}</td>
                    <td
                      className={`tabular-nums px-4 py-2.5 text-right font-bold ${
                        e.direction === "INCOME" ? "text-emerald-700" : "text-red-600"
                      }`}
                    >
                      {e.direction === "INCOME" ? "+" : "-"}
                      {formatRupiah(e.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
