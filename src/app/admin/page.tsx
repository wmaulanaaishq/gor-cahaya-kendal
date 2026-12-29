"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CalendarDays, Plus, ShoppingCart, X, XCircle } from "lucide-react";
import { DashboardShell } from "@/shared/components/DashboardShell";
import {
  formatFullDateId,
  formatHourRange,
  formatRupiah,
  getTodayWib,
} from "@/shared/utils/format";

interface AdminSlot {
  courtId: string;
  playDate: string;
  startHour: number;
  endHour: number;
  pricePerHour: number;
  status: string;
  color: string;
  canBook: boolean;
  canOverride: boolean;
  bookingId?: string;
  bookingCode?: string;
  customerName?: string;
}

interface AdminCourt {
  id: string;
  name: string;
  surfaceType: string;
  slots: AdminSlot[];
}

interface AdminBooking {
  id: string;
  bookingCode: string;
  customerName: string;
  customerPhone: string;
  source: string;
  status: string;
  totalAmount: number;
  paidAmount: number;
  remainingBalance: number;
  slots: Array<{
    startHour: number;
    endHour: number;
    playDate: string;
    court: { name: string };
  }>;
}

export default function AdminDashboardPage() {
  const [selectedDate, setSelectedDate] = useState(getTodayWib());
  const [courts, setCourts] = useState<AdminCourt[]>([]);
  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [openHour, setOpenHour] = useState(7);
  const [closeHour, setCloseHour] = useState(23);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Quick Walk-in / WA Booking Modal
  const [quickModal, setQuickModal] = useState<{
    courtId: string;
    courtName: string;
    startHour: number;
    pricePerHour: number;
    isOverride: boolean;
  } | null>(null);
  const [qName, setQName] = useState("");
  const [qPhone, setQPhone] = useState("");
  const [qDuration, setQDuration] = useState(1);
  const [qSource, setQSource] = useState<"WALKIN" | "WHATSAPP">("WALKIN");
  const [qPayment, setQPayment] = useState<"CASH_DP" | "CASH_FULL" | "PAY_AT_VENUE" | "QRIS_DP">(
    "CASH_DP"
  );
  const [saving, setSaving] = useState(false);

  // Cancel modal with DP Forfeit vs Refund choice
  const [cancelTarget, setCancelTarget] = useState<AdminBooking | null>(null);
  const [dpDisposition, setDpDisposition] = useState<"FORFEITED" | "REFUNDED">("FORFEITED");

  const loadData = useCallback(async (dateStr: string) => {
    setLoading(true);
    const [schedRes, bookRes] = await Promise.all([
      fetch(`/api/schedule?date=${dateStr}`),
      fetch(`/api/bookings?date=${dateStr}`),
    ]);
    const [schedJson, bookJson] = await Promise.all([schedRes.json(), bookRes.json()]);
    if (schedJson.ok) {
      setCourts(schedJson.data.courts);
      setOpenHour(schedJson.data.openHour);
      setCloseHour(schedJson.data.closeHour);
    }
    if (bookJson.ok) {
      setBookings(bookJson.data.bookings);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData(selectedDate);
  }, [selectedDate, loadData]);

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }

  async function handleQuickCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!quickModal) return;
    setSaving(true);
    const startHours = Array.from({ length: qDuration }, (_, i) => quickModal.startHour + i);
    const res = await fetch("/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        courtId: quickModal.courtId,
        playDate: selectedDate,
        startHours,
        customerName: qName,
        customerPhone: qPhone,
        source: qSource,
        paymentOption: qPayment,
      }),
    });
    const json = await res.json();
    if (json.ok) {
      notify(`Booking ${json.data.booking.bookingCode} berhasil dicatat!`);
      setQuickModal(null);
      setQName("");
      setQPhone("");
      setQDuration(1);
      loadData(selectedDate);
    } else {
      notify(json.error ?? "Gagal mencatat booking.");
    }
    setSaving(false);
  }

  async function handleConfirmCancel() {
    if (!cancelTarget) return;
    const res = await fetch(`/api/bookings/${cancelTarget.bookingCode}/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        dpDisposition,
        reason: `Dibatalkan oleh Admin (${dpDisposition === "REFUNDED" ? "DP Refund" : "DP Hangus"})`,
      }),
    });
    const json = await res.json();
    if (json.ok) {
      notify(`Booking ${cancelTarget.bookingCode} dibatalkan.`);
      setCancelTarget(null);
      loadData(selectedDate);
    } else {
      notify(json.error ?? "Gagal membatalkan.");
    }
  }

  const hours = Array.from({ length: closeHour - openHour }, (_, i) => openHour + i);

  return (
    <DashboardShell
      title="Jadwal & Input Cepat Walk-In / WA"
      subtitle="Klik langsung sel Hijau atau Kuning pada matriks 4 lapangan untuk input pesanan 1 klik."
      actions={
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800"
          />
          <Link
            href="/admin/pos"
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            Buka POS Kasir
          </Link>
        </div>
      }
    >
      {toast && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          {toast}
        </div>
      )}

      {/* 4-Court Interactive Matrix */}
      <section className="rounded-xl border border-zinc-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-emerald-700" />
            <h2 className="text-sm font-bold text-zinc-900">
              Matriks 4 Lapangan — {formatFullDateId(selectedDate)}
            </h2>
          </div>
          <div className="flex flex-wrap gap-3 text-[11px] text-zinc-500">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> Hijau: Kosong (Klik untuk input)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-400" /> Kuning: Tanpa DP / Hold
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-red-500" /> Merah: Terkunci
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 bg-[#F7F8FA]">
                <th className="w-28 px-4 py-2.5 font-semibold text-zinc-600">Jam</th>
                {courts.map((c) => (
                  <th key={c.id} className="px-3 py-2.5 font-semibold text-zinc-900">
                    {c.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-zinc-400">
                    Memuat jadwal...
                  </td>
                </tr>
              ) : (
                hours.map((h) => (
                  <tr key={h}>
                    <td className="tabular-nums px-4 py-2 font-semibold text-zinc-600">
                      {formatHourRange(h, h + 1)}
                    </td>
                    {courts.map((court) => {
                      const slot = court.slots.find((s) => s.startHour === h);
                      if (!slot) return <td key={court.id} className="px-2 py-1.5" />;

                      const clickable = slot.status === "AVAILABLE" || slot.status === "UNPAID_HOLD";
                      return (
                        <td key={court.id} className="px-2 py-1.5">
                          {clickable ? (
                            <button
                              type="button"
                              onClick={() => {
                                setQuickModal({
                                  courtId: court.id,
                                  courtName: court.name,
                                  startHour: slot.startHour,
                                  pricePerHour: slot.pricePerHour,
                                  isOverride: slot.status === "UNPAID_HOLD",
                                });
                                setQPayment("CASH_DP");
                              }}
                              className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left transition-colors ${
                                slot.status === "UNPAID_HOLD"
                                  ? "border-amber-300 bg-amber-50 text-amber-950 hover:border-amber-500"
                                  : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-900"
                              }`}
                            >
                              <span className="truncate font-medium">
                                {slot.status === "UNPAID_HOLD"
                                  ? `Hold: ${slot.customerName}`
                                  : "+ Kosong"}
                              </span>
                              <span className="tabular-nums shrink-0 text-[11px] font-semibold">
                                {formatRupiah(slot.pricePerHour)}
                              </span>
                            </button>
                          ) : (
                            <div
                              className={`flex items-center justify-between rounded-lg border px-2.5 py-2 ${
                                slot.status === "LOCKED"
                                  ? "border-red-100 bg-red-50/80 text-red-800"
                                  : slot.status === "PAYMENT_PENDING"
                                    ? "border-amber-200 bg-amber-50/60 text-amber-800"
                                    : "border-zinc-100 bg-zinc-100 text-zinc-400"
                              }`}
                            >
                              <span className="truncate font-medium">
                                {slot.customerName ??
                                  (slot.status === "MAINTENANCE" ? "Perbaikan" : "Selesai")}
                              </span>
                              {slot.bookingCode && (
                                <span className="tabular-nums ml-1 shrink-0 text-[10px] opacity-75">
                                  {slot.bookingCode}
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bookings List for Selected Date */}
      <section className="mt-6 rounded-xl border border-zinc-200 bg-white">
        <div className="border-b border-zinc-200 px-5 py-3.5">
          <h2 className="text-sm font-bold text-zinc-900">
            Daftar Pesanan ({bookings.length}) — {formatFullDateId(selectedDate)}
          </h2>
        </div>
        <div className="divide-y divide-zinc-100">
          {bookings.length === 0 ? (
            <p className="p-6 text-center text-xs text-zinc-500">
              Belum ada transaksi booking pada tanggal ini.
            </p>
          ) : (
            bookings.map((b) => {
              const first = b.slots[0];
              const last = b.slots[b.slots.length - 1];
              const active = ["UNPAID_HOLD", "LOCKED_DP", "PAID"].includes(b.status);
              return (
                <div
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums text-xs font-bold text-zinc-900">
                        {b.bookingCode}
                      </span>
                      <span className="rounded bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold text-zinc-700">
                        {b.status}
                      </span>
                      <span className="rounded bg-zinc-50 px-1.5 py-0.5 text-[10px] text-zinc-500">
                        {b.source}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-zinc-800">
                      {b.customerName} ({b.customerPhone}) · {first?.court.name}{" "}
                      {first && formatHourRange(first.startHour, last.endHour)}
                    </p>
                    <p className="tabular-nums mt-0.5 text-[11px] text-zinc-500">
                      Total {formatRupiah(b.totalAmount)} · Dibayar {formatRupiah(b.paidAmount)} ·
                      Sisa{" "}
                      <strong className="text-zinc-900">{formatRupiah(b.remainingBalance)}</strong>
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {active && (
                      <>
                        <Link
                          href={`/admin/pos?booking=${b.bookingCode}`}
                          className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
                        >
                          Proses di POS
                        </Link>
                        <button
                          type="button"
                          onClick={() => setCancelTarget(b)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Batal
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Quick Walk-In / WhatsApp Input Modal */}
      {quickModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-zinc-900">
                  Input Reservasi Manual Cepat
                </h3>
                <p className="text-xs text-zinc-500">
                  {quickModal.courtName} · Mulai {String(quickModal.startHour).padStart(2, "0")}:00
                  {quickModal.isOverride && " (Override Slot Kuning)"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickModal(null)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleQuickCreate} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">
                  Nama Pelanggan / Tim
                </label>
                <input
                  type="text"
                  required
                  value={qName}
                  onChange={(e) => setQName(e.target.value)}
                  placeholder="Nama penyewa"
                  className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700">
                    No. WhatsApp
                  </label>
                  <input
                    type="tel"
                    required
                    value={qPhone}
                    onChange={(e) => setQPhone(e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700">
                    Durasi (Jam)
                  </label>
                  <select
                    value={qDuration}
                    onChange={(e) => setQDuration(Number(e.target.value))}
                    className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm"
                  >
                    {[1, 2, 3, 4].map((d) => (
                      <option key={d} value={d}>
                        {d} Jam
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700">
                    Sumber Pesanan
                  </label>
                  <select
                    value={qSource}
                    onChange={(e) => setQSource(e.target.value as "WALKIN" | "WHATSAPP")}
                    className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm"
                  >
                    <option value="WALKIN">Walk-In (Datang Langsung)</option>
                    <option value="WHATSAPP">Chat WhatsApp</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700">
                    Pembayaran
                  </label>
                  <select
                    value={qPayment}
                    onChange={(e) =>
                      setQPayment(
                        e.target.value as "CASH_DP" | "CASH_FULL" | "PAY_AT_VENUE" | "QRIS_DP"
                      )
                    }
                    className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm"
                  >
                    <option value="CASH_DP">DP Tunai 50% (Kunci)</option>
                    <option value="CASH_FULL">Lunas Tunai (Kunci)</option>
                    <option value="QRIS_DP">Buat Tagihan QRIS DP</option>
                    {!quickModal.isOverride && (
                      <option value="PAY_AT_VENUE">Tanpa DP / Hold (Kuning)</option>
                    )}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setQuickModal(null)}
                  className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {saving ? "Menyimpan..." : "Simpan Reservasi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Cancel & DP Disposition Modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-zinc-900">
              Batalkan Booking {cancelTarget.bookingCode}
            </h3>
            <p className="mt-1 text-xs text-zinc-500">
              Slot akan dilepas ke Tersedia (Hijau). Dana dibayar saat ini:{" "}
              <strong>{formatRupiah(cancelTarget.paidAmount)}</strong>.
            </p>

            {cancelTarget.paidAmount > 0 && (
              <div className="mt-4 space-y-2">
                <label className="block text-xs font-semibold text-zinc-700">
                  Perlakuan Dana DP (Modul 3)
                </label>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 p-3 text-xs">
                  <input
                    type="radio"
                    checked={dpDisposition === "FORFEITED"}
                    onChange={() => setDpDisposition("FORFEITED")}
                  />
                  <span>
                    <strong>DP Hangus (Forfeit)</strong> — Masuk sebagai Pendapatan Pembatalan di
                    Laporan Keuangan
                  </span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 p-3 text-xs">
                  <input
                    type="radio"
                    checked={dpDisposition === "REFUNDED"}
                    onChange={() => setDpDisposition("REFUNDED")}
                  />
                  <span>
                    <strong>Kembalikan Dana (Refund)</strong> — Dicatat sebagai pengembalian dana DP
                  </span>
                </label>
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-600"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                Konfirmasi Pembatalan
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
