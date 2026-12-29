"use client";

import { useCallback, useEffect, useState } from "react";
import { ExternalLink, Plus } from "lucide-react";
import { DashboardShell } from "@/shared/components/DashboardShell";
import { addDaysToDateStr, formatRupiah, getTodayWib } from "@/shared/utils/format";

interface VoucherItem {
  id: string;
  code: string;
  title: string;
  discountType: "PERCENT" | "FIXED";
  discountValue: number;
  offPeakOnly: boolean;
  minTotal: number;
  maxQuota: number;
  usedCount: number;
  validUntil: string;
  isActive: boolean;
}

interface NotificationItem {
  id: string;
  recipientName: string;
  recipientPhone: string;
  eventType: string;
  message: string;
  status: string;
  waLink: string;
  createdAt: string;
  booking?: { bookingCode: string } | null;
}

export default function OwnerPromosPage() {
  const [vouchers, setVouchers] = useState<VoucherItem[]>([]);
  const [logs, setLogs] = useState<NotificationItem[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [discountType, setDiscountType] = useState<"PERCENT" | "FIXED">("PERCENT");
  const [discountValue, setDiscountValue] = useState(15);
  const [offPeakOnly, setOffPeakOnly] = useState(true);
  const [maxQuota, setMaxQuota] = useState(50);

  const loadData = useCallback(async () => {
    const [vRes, nRes] = await Promise.all([
      fetch("/api/vouchers"),
      fetch("/api/notifications"),
    ]);
    const [vJson, nJson] = await Promise.all([vRes.json(), nRes.json()]);
    if (vJson.ok) setVouchers(vJson.data.vouchers);
    if (nJson.ok) setLogs(nJson.data.logs);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreateVoucher(e: React.FormEvent) {
    e.preventDefault();
    const today = getTodayWib();
    const res = await fetch("/api/vouchers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code,
        title,
        discountType,
        discountValue,
        offPeakOnly,
        minTotal: 30000,
        maxQuota,
        validFrom: today,
        validUntil: addDaysToDateStr(today, 30),
      }),
    });
    const json = await res.json();
    if (json.ok) {
      setToast(`Voucher ${code.toUpperCase()} berhasil dibuat!`);
      setCode("");
      setTitle("");
      loadData();
    } else {
      setToast(json.error ?? "Gagal membuat voucher.");
    }
    setTimeout(() => setToast(null), 3000);
  }

  async function handleToggle(v: VoucherItem) {
    await fetch("/api/vouchers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: v.id, isActive: !v.isActive }),
    });
    loadData();
  }

  return (
    <DashboardShell
      title="Pengaturan GOR"
      subtitle="Kelola kode diskon jam sepi serta pantau log notifikasi WhatsApp otomatis."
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
        {/* Vouchers List + Form */}
        <div className="space-y-5 lg:col-span-6">
          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-sm font-bold text-zinc-900">Buat Kode Voucher Baru</h2>
            <form onSubmit={handleCreateVoucher} className="mt-3 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="Kode (mis. SIANG25)"
                  className="rounded-lg border border-zinc-200 px-3 py-2 uppercase"
                />
                <input
                  type="number"
                  required
                  min={1}
                  value={maxQuota}
                  onChange={(e) => setMaxQuota(Number(e.target.value))}
                  placeholder="Kuota"
                  className="rounded-lg border border-zinc-200 px-3 py-2"
                />
              </div>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Nama Promo (mis. Diskon 15% Jam Sepi Pagi–Sore)"
                className="w-full rounded-lg border border-zinc-200 px-3 py-2"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as "PERCENT" | "FIXED")}
                  className="rounded-lg border border-zinc-200 px-3 py-2"
                >
                  <option value="PERCENT">Persentase (%)</option>
                  <option value="FIXED">Potongan Nominal (Rp)</option>
                </select>
                <input
                  type="number"
                  required
                  min={1}
                  value={discountValue}
                  onChange={(e) => setDiscountValue(Number(e.target.value))}
                  className="rounded-lg border border-zinc-200 px-3 py-2"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-zinc-700">
                <input
                  type="checkbox"
                  checked={offPeakOnly}
                  onChange={(e) => setOffPeakOnly(e.target.checked)}
                  className="accent-emerald-700"
                />
                <span>Khusus Jam Sepi (Non Peak Hour Pagi–Sore)</span>
              </label>
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-zinc-900 py-2.5 font-semibold text-white hover:bg-zinc-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Terbitkan Voucher
              </button>
            </form>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white">
            <div className="border-b border-zinc-200 px-5 py-3.5">
              <h2 className="text-sm font-bold text-zinc-900">Daftar Voucher Promo</h2>
            </div>
            <div className="divide-y divide-zinc-100">
              {vouchers.map((v) => (
                <div key={v.id} className="flex items-center justify-between gap-3 px-5 py-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-zinc-900 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                        {v.code}
                      </span>
                      {v.offPeakOnly && (
                        <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                          Jam Sepi
                        </span>
                      )}
                    </div>
                    <p className="mt-1 font-medium text-zinc-800">{v.title}</p>
                    <p className="tabular-nums text-[11px] text-zinc-500">
                      Diskon{" "}
                      {v.discountType === "PERCENT"
                        ? `${v.discountValue}%`
                        : formatRupiah(v.discountValue)}{" "}
                      · Terpakai {v.usedCount}/{v.maxQuota} · s.d. {v.validUntil}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggle(v)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                      v.isActive
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-zinc-200 bg-zinc-100 text-zinc-500"
                    }`}
                  >
                    {v.isActive ? "Aktif" : "Nonaktif"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* WhatsApp Notification Logs */}
        <div className="rounded-xl border border-zinc-200 bg-white lg:col-span-6">
          <div className="border-b border-zinc-200 px-5 py-3.5">
            <h2 className="text-sm font-bold text-zinc-900">
              Log Notifikasi WhatsApp Otomatis ({logs.length})
            </h2>
          </div>
          <div className="max-h-[600px] divide-y divide-zinc-100 overflow-y-auto">
            {logs.length === 0 ? (
              <p className="p-6 text-center text-xs text-zinc-400">Belum ada notifikasi.</p>
            ) : (
              logs.map((log) => (
                <div key={log.id} className="px-5 py-3.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-zinc-900">
                      {log.recipientName} ({log.recipientPhone})
                    </span>
                    <span className="rounded bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold text-zinc-700">
                      {log.eventType}
                    </span>
                  </div>
                  <p className="mt-1.5 leading-relaxed text-zinc-600">{log.message}</p>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-400">
                    <span>Status: {log.status}</span>
                    <a
                      href={log.waLink}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                    >
                      Buka WhatsApp <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
