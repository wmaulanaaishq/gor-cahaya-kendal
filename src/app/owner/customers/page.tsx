"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarPlus } from "lucide-react";
import { DashboardShell } from "@/shared/components/DashboardShell";
import { addDaysToDateStr, formatRupiah, getTodayWib } from "@/shared/utils/format";

interface CustomerRow {
  phone: string;
  name: string;
  email: string | null;
  isMember: boolean;
  totalBookings: number;
  totalHours: number;
  totalSpent: number;
  lastBookingDate: string | null;
}

interface RecurringPlan {
  id: string;
  customerName: string;
  customerPhone: string;
  startDate: string;
  startHour: number;
  durationHours: number;
  weeksCount: number;
  status: string;
  court: { name: string };
}

export default function OwnerCustomersPage() {
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [plans, setPlans] = useState<RecurringPlan[]>([]);
  const [courts, setCourts] = useState<Array<{ id: string; name: string }>>([]);
  const [toast, setToast] = useState<string | null>(null);

  // Recurring Member Form
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [courtId, setCourtId] = useState("");
  const [startDate, setStartDate] = useState(addDaysToDateStr(getTodayWib(), 3));
  const [startHour, setStartHour] = useState(19);
  const [durationHours, setDurationHours] = useState(2);
  const [weeksCount, setWeeksCount] = useState(4);

  const loadData = useCallback(async () => {
    const [cRes, rRes, ctRes] = await Promise.all([
      fetch("/api/customers"),
      fetch("/api/recurring"),
      fetch("/api/courts"),
    ]);
    const [cJson, rJson, ctJson] = await Promise.all([cRes.json(), rRes.json(), ctRes.json()]);
    if (cJson.ok) setCustomers(cJson.data.customers);
    if (rJson.ok) setPlans(rJson.data.plans);
    if (ctJson.ok) {
      setCourts(ctJson.data.courts);
      if (ctJson.data.courts[0] && !courtId) setCourtId(ctJson.data.courts[0].id);
    }
  }, [courtId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreateRecurring(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/recurring", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerName,
        customerPhone,
        courtId,
        startDate,
        startHour,
        durationHours,
        weeksCount,
        paymentMethod: "CASH",
      }),
    });
    const json = await res.json();
    if (json.ok) {
      setToast(
        `Jadwal Member Rutin (${weeksCount} minggu) untuk ${customerName} berhasil dibuat & dikunci!`
      );
      setCustomerName("");
      setCustomerPhone("");
      loadData();
    } else {
      setToast(json.error ?? "Gagal membuat jadwal rutin.");
    }
    setTimeout(() => setToast(null), 4000);
  }

  return (
    <DashboardShell
      title="Pengaturan GOR"
      subtitle="Riwayat frekuensi bermain pelanggan serta pembuatan jadwal rutin mingguan (Recurring Member)."
      tabs={[
        { href: "/owner/pricing", label: "Lapangan & Tarif Dinamis" },
        { href: "/owner/customers", label: "Pelanggan & Member" },
        { href: "/owner/promos", label: "Voucher & Log WA" },
      ]}
    >
      {toast && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          {toast}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Customer Database Table */}
        <div className="rounded-xl border border-zinc-200 bg-white lg:col-span-7">
          <div className="border-b border-zinc-200 px-5 py-3.5">
            <h2 className="text-sm font-bold text-zinc-900">
              Riwayat Pelanggan ({customers.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-[#F7F8FA] text-zinc-600">
                  <th className="px-4 py-2.5 font-semibold">Pelanggan</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 font-semibold">Frekuensi</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Total Belanja</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {customers.map((c) => (
                  <tr key={c.phone}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-zinc-900">{c.name}</p>
                      <p className="text-[11px] text-zinc-500">{c.phone}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          c.isMember
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-zinc-100 text-zinc-600"
                        }`}
                      >
                        {c.isMember ? "Member Rutin" : "Reguler"}
                      </span>
                    </td>
                    <td className="tabular-nums px-4 py-3">
                      {c.totalBookings}x ({c.totalHours} jam)
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right font-semibold text-zinc-900">
                      {formatRupiah(c.totalSpent)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Create Recurring Member Plan */}
        <div className="space-y-5 lg:col-span-5">
          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-sm font-bold text-zinc-900">
              Buat Jadwal Member Rutin (Mingguan)
            </h2>
            <form onSubmit={handleCreateRecurring} className="mt-4 space-y-3 text-xs">
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Nama Member / Klub (mis. PB Cahaya)"
                className="w-full rounded-lg border border-zinc-200 px-3 py-2"
              />
              <input
                type="tel"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="Nomor WhatsApp"
                className="w-full rounded-lg border border-zinc-200 px-3 py-2"
              />
              <select
                value={courtId}
                onChange={(e) => setCourtId(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 px-3 py-2"
              >
                {courts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500">Mulai Tanggal</label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-lg border border-zinc-200 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500">Jam Mulai</label>
                  <select
                    value={startHour}
                    onChange={(e) => setStartHour(Number(e.target.value))}
                    className="w-full rounded-lg border border-zinc-200 px-2.5 py-2"
                  >
                    {Array.from({ length: 15 }, (_, i) => 7 + i).map((h) => (
                      <option key={h} value={h}>
                        {String(h).padStart(2, "0")}:00
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500">Durasi (Jam)</label>
                  <select
                    value={durationHours}
                    onChange={(e) => setDurationHours(Number(e.target.value))}
                    className="w-full rounded-lg border border-zinc-200 px-2.5 py-2"
                  >
                    {[1, 2, 3].map((d) => (
                      <option key={d} value={d}>
                        {d} Jam
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500">Jumlah Minggu</label>
                  <select
                    value={weeksCount}
                    onChange={(e) => setWeeksCount(Number(e.target.value))}
                    className="w-full rounded-lg border border-zinc-200 px-2.5 py-2"
                  >
                    {[2, 4, 8].map((w) => (
                      <option key={w} value={w}>
                        {w} Minggu
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-zinc-900 py-2.5 font-semibold text-white hover:bg-zinc-800"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                Kunci Jadwal Member Rutin
              </button>
            </form>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-sm font-bold text-zinc-900">Paket Member Aktif ({plans.length})</h2>
            <div className="mt-3 space-y-2 text-xs">
              {plans.length === 0 ? (
                <p className="text-zinc-400">Belum ada paket member rutin terdaftar.</p>
              ) : (
                plans.map((p) => (
                  <div key={p.id} className="rounded-lg bg-[#F7F8FA] p-3">
                    <p className="font-semibold text-zinc-900">{p.customerName}</p>
                    <p className="text-zinc-500">
                      {p.court.name} · Mulai {p.startDate} ({String(p.startHour).padStart(2, "0")}
                      :00, {p.durationHours} jam × {p.weeksCount} minggu)
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
