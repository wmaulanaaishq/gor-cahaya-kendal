"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarClock, ExternalLink, RefreshCw, Search, X, XCircle } from "lucide-react";
import { Navbar } from "@/shared/components/Navbar";
import {
  addDaysToDateStr,
  formatFullDateId,
  formatHourRange,
  formatRupiah,
  getTodayWib,
} from "@/shared/utils/format";

interface MyBooking {
  id: string;
  bookingCode: string;
  customerName: string;
  customerPhone: string;
  status: string;
  courtSubtotal: number;
  totalAmount: number;
  paidAmount: number;
  remainingBalance: number;
  rescheduleCount: number;
  dpDisposition: string;
  slots: Array<{
    id: string;
    courtId: string;
    playDate: string;
    startHour: number;
    endHour: number;
    unitPrice: number;
    court: { id: string; name: string };
  }>;
}

interface RescheduleCourtOption {
  id: string;
  name: string;
  slots: Array<{ startHour: number; endHour: number; pricePerHour: number; status: string }>;
}

export default function MyBookingsPage() {
  const [bookings, setBookings] = useState<MyBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [phoneLookup, setPhoneLookup] = useState("");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Reschedule modal state
  const [rescheduleTarget, setRescheduleTarget] = useState<MyBooking | null>(null);
  const [targetDate, setTargetDate] = useState(addDaysToDateStr(getTodayWib(), 2));
  const [availableCourts, setAvailableCourts] = useState<RescheduleCourtOption[]>([]);
  const [selectedCourtId, setSelectedCourtId] = useState("");
  const [selectedHours, setSelectedHours] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);

  async function loadBookings(phone?: string) {
    setLoading(true);
    const url = phone ? `/api/bookings?phone=${encodeURIComponent(phone)}` : "/api/bookings";
    const res = await fetch(url);
    const json = await res.json();
    if (json.ok) setBookings(json.data.bookings);
    setLoading(false);
  }

  useEffect(() => {
    loadBookings();
  }, []);

  async function loadTargetSchedule(dateStr: string) {
    const res = await fetch(`/api/schedule?date=${dateStr}`);
    const json = await res.json();
    if (json.ok) {
      setAvailableCourts(json.data.courts);
      if (json.data.courts[0]) setSelectedCourtId(json.data.courts[0].id);
      setSelectedHours([]);
    }
  }

  function openReschedule(b: MyBooking) {
    setRescheduleTarget(b);
    const nextDate = addDaysToDateStr(getTodayWib(), 2);
    setTargetDate(nextDate);
    loadTargetSchedule(nextDate);
  }

  async function handleConfirmReschedule() {
    if (!rescheduleTarget || !selectedCourtId) return;
    setBusy(true);
    const res = await fetch(`/api/bookings/${rescheduleTarget.bookingCode}/reschedule`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetCourtId: selectedCourtId,
        targetDate,
        targetStartHours: selectedHours,
      }),
    });
    const json = await res.json();
    if (json.ok) {
      const diff = json.data.priceDifference;
      setFeedback({
        type: "ok",
        text: `Reschedule ${rescheduleTarget.bookingCode} berhasil!${
          diff > 0 ? ` Selisih tarif +${formatRupiah(diff)} ditambahkan ke sisa tagihan kasir.` : ""
        }`,
      });
      setRescheduleTarget(null);
      loadBookings(phoneLookup || undefined);
    } else {
      setFeedback({ type: "err", text: json.error ?? "Gagal melakukan reschedule." });
    }
    setBusy(false);
  }

  async function handleCancel(b: MyBooking) {
    if (
      !window.confirm(
        `Batalkan booking ${b.bookingCode}? Slot akan dilepas ke Tersedia (Hijau). Jika sudah DP, dana DP mengikuti kebijakan GOR (Hangus).`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/bookings/${b.bookingCode}/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Dibatalkan mandiri oleh pelanggan" }),
    });
    const json = await res.json();
    if (json.ok) {
      setFeedback({ type: "ok", text: `Booking ${b.bookingCode} berhasil dibatalkan.` });
      loadBookings(phoneLookup || undefined);
    } else {
      setFeedback({ type: "err", text: json.error ?? "Gagal membatalkan booking." });
    }
  }

  const activeTargetCourt = availableCourts.find((c) => c.id === selectedCourtId);
  const requiredCount = rescheduleTarget?.slots.length ?? 1;
  const newPricePreview =
    activeTargetCourt?.slots
      .filter((s) => selectedHours.includes(s.startHour))
      .reduce((sum, s) => sum + s.pricePerHour, 0) ?? 0;

  return (
    <div className="min-h-screen bg-[#F7F8FA]">
      <Navbar />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-2xl font-bold text-zinc-900">Jadwal &amp; Riwayat Booking</h1>
            <p className="mt-1 text-sm text-zinc-500">
              Cek nota digital, lanjutkan pembayaran QRIS, atau ajukan reschedule mandiri (maks 1x,
              H-1).
            </p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadBookings(phoneLookup);
            }}
            className="flex gap-2"
          >
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="tel"
                value={phoneLookup}
                onChange={(e) => setPhoneLookup(e.target.value)}
                placeholder="Cari via No. WhatsApp"
                className="rounded-lg border border-zinc-200 bg-white py-2 pr-3 pl-9 text-xs outline-none focus:border-zinc-900"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
            >
              Cari
            </button>
          </form>
        </div>

        {feedback && (
          <div
            className={`mt-5 rounded-xl border px-4 py-3 text-sm font-medium ${
              feedback.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-red-200 bg-red-50 text-red-800"
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="mt-6 space-y-3">
          {loading ? (
            <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
              Memuat riwayat booking...
            </div>
          ) : bookings.length === 0 ? (
            <div className="rounded-xl border border-zinc-200 bg-white p-10 text-center">
              <p className="text-sm font-medium text-zinc-700">
                Belum ada data booking ditemukan.
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Masuk dengan akun Anda atau masukkan nomor WhatsApp pemesan di atas.
              </p>
              <Link
                href="/"
                className="mt-4 inline-flex rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white"
              >
                Pesan Lapangan Sekarang
              </Link>
            </div>
          ) : (
            bookings.map((b) => {
              const first = b.slots[0];
              const last = b.slots[b.slots.length - 1];
              const canManage = ["LOCKED_DP", "PAID", "UNPAID_HOLD"].includes(b.status);

              return (
                <div
                  key={b.id}
                  className="rounded-xl border border-zinc-200 bg-white p-5 transition-colors hover:border-zinc-300"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums text-sm font-bold text-zinc-900">
                          {b.bookingCode}
                        </span>
                        <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-700">
                          {b.status}
                        </span>
                        {b.rescheduleCount > 0 && (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                            Reschedule {b.rescheduleCount}x
                          </span>
                        )}
                      </div>
                      {first && (
                        <p className="mt-1.5 text-sm font-medium text-zinc-800">
                          {first.court.name} · {formatFullDateId(first.playDate)} ·{" "}
                          <span className="tabular-nums">
                            {formatHourRange(first.startHour, last.endHour)}
                          </span>
                        </p>
                      )}
                      <p className="tabular-nums mt-1 text-xs text-zinc-500">
                        Total {formatRupiah(b.totalAmount)} · Dibayar {formatRupiah(b.paidAmount)} ·
                        Sisa di kasir{" "}
                        <strong className="text-zinc-900">{formatRupiah(b.remainingBalance)}</strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/booking/${b.bookingCode}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        {b.status === "PAYMENT_PENDING" ? "Bayar QRIS" : "Nota"}
                      </Link>
                      {canManage && (
                        <>
                          <button
                            type="button"
                            onClick={() => openReschedule(b)}
                            className="inline-flex items-center gap-1 rounded-lg border border-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-900 hover:bg-zinc-50"
                          >
                            <CalendarClock className="h-3.5 w-3.5" />
                            Reschedule
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCancel(b)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Batalkan
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </main>

      {/* Self-Service Reschedule Modal (Modul 3) */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-zinc-900">
                  Reschedule Jadwal ({rescheduleTarget.bookingCode})
                </h3>
                <p className="text-xs text-zinc-500">
                  Pilih tepat {requiredCount} slot Tersedia (Hijau). Maksimal 1x dan H-1 sebelum
                  bermain.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700">
                    Tanggal Baru
                  </label>
                  <input
                    type="date"
                    min={getTodayWib()}
                    value={targetDate}
                    onChange={(e) => {
                      setTargetDate(e.target.value);
                      loadTargetSchedule(e.target.value);
                    }}
                    className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700">
                    Lapangan Tujuan
                  </label>
                  <select
                    value={selectedCourtId}
                    onChange={(e) => {
                      setSelectedCourtId(e.target.value);
                      setSelectedHours([]);
                    }}
                    className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-xs"
                  >
                    {availableCourts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                  Slot Kosong (Pilih {requiredCount} jam)
                </label>
                <div className="grid max-h-48 grid-cols-3 gap-2 overflow-y-auto">
                  {activeTargetCourt?.slots
                    .filter((s) => s.status === "AVAILABLE")
                    .map((s) => {
                      const active = selectedHours.includes(s.startHour);
                      return (
                        <button
                          key={s.startHour}
                          type="button"
                          onClick={() => {
                            setSelectedHours((prev) =>
                              prev.includes(s.startHour)
                                ? prev.filter((h) => h !== s.startHour)
                                : prev.length < requiredCount
                                  ? [...prev, s.startHour].sort((a, b) => a - b)
                                  : prev
                            );
                          }}
                          className={`rounded-lg border px-2 py-2 text-center text-xs ${
                            active
                              ? "border-emerald-700 bg-emerald-50 font-semibold text-emerald-900"
                              : "border-zinc-200 hover:border-zinc-900"
                          }`}
                        >
                          <div className="tabular-nums">
                            {formatHourRange(s.startHour, s.endHour)}
                          </div>
                          <div className="tabular-nums text-[11px] text-zinc-500">
                            {formatRupiah(s.pricePerHour)}
                          </div>
                        </button>
                      );
                    })}
                </div>
              </div>

              {selectedHours.length === requiredCount && (
                <div className="rounded-lg bg-[#F7F8FA] p-3 text-xs">
                  <div className="flex justify-between">
                    <span>Tarif Jadwal Awal</span>
                    <span className="tabular-nums">
                      {formatRupiah(rescheduleTarget.courtSubtotal)}
                    </span>
                  </div>
                  <div className="mt-1 flex justify-between font-semibold text-zinc-900">
                    <span>Tarif Jadwal Baru</span>
                    <span className="tabular-nums">{formatRupiah(newPricePreview)}</span>
                  </div>
                  {newPricePreview > rescheduleTarget.courtSubtotal && (
                    <p className="mt-1.5 text-amber-800">
                      Selisih +{formatRupiah(newPricePreview - rescheduleTarget.courtSubtotal)}{" "}
                      otomatis ditambahkan ke sisa tagihan kasir.
                    </p>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRescheduleTarget(null)}
                  className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-600"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={busy || selectedHours.length !== requiredCount}
                  onClick={handleConfirmReschedule}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {busy ? "Menyimpan..." : "Konfirmasi Pindah Jadwal"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
