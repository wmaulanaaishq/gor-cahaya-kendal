"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  Printer,
  QrCode,
  XCircle,
} from "lucide-react";
import { Navbar } from "@/shared/components/Navbar";
import { formatFullDateId, formatHourRange, formatRupiah } from "@/shared/utils/format";

interface BookingDetailPayload {
  booking: {
    id: string;
    bookingCode: string;
    customerName: string;
    customerPhone: string;
    status: string;
    paymentOption: string;
    courtSubtotal: number;
    addOnSubtotal: number;
    discountAmount: number;
    totalAmount: number;
    dpRequired: number;
    paidAmount: number;
    remainingBalance: number;
    dpDisposition: string;
    cancelReason: string | null;
    expiredAt: string | null;
    slots: Array<{
      id: string;
      playDate: string;
      startHour: number;
      endHour: number;
      unitPrice: number;
      court: { name: string; surfaceType: string };
    }>;
    addOns: Array<{
      id: string;
      itemName: string;
      quantity: number;
      subtotal: number;
      rentalStatus: string;
    }>;
    payments: Array<{
      id: string;
      orderRef: string;
      type: string;
      method: string;
      amount: number;
      status: string;
      paidAt: string | null;
    }>;
    notifications: Array<{
      id: string;
      eventType: string;
      message: string;
      waLink: string;
    }>;
  };
  pendingPayment: {
    orderRef: string;
    amount: number;
    expiredAt: string | null;
  } | null;
  qrDataUrl: string | null;
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  PAYMENT_PENDING: {
    label: "Menunggu Pembayaran QRIS",
    cls: "bg-amber-50 text-amber-800 border-amber-200",
  },
  UNPAID_HOLD: {
    label: "Menunggu DP / Hold (Kuning)",
    cls: "bg-amber-50 text-amber-800 border-amber-300",
  },
  LOCKED_DP: {
    label: "Terkunci (DP Terbayar)",
    cls: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  PAID: {
    label: "Terkunci (Lunas)",
    cls: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  COMPLETED: {
    label: "Selesai Bermain",
    cls: "bg-zinc-100 text-zinc-700 border-zinc-200",
  },
  CANCELLED: {
    label: "Dibatalkan",
    cls: "bg-red-50 text-red-700 border-red-200",
  },
  EXPIRED: {
    label: "Kedaluwarsa (Timer Habis)",
    cls: "bg-zinc-100 text-zinc-600 border-zinc-200",
  },
  OVERRIDDEN_CANCELLED: {
    label: "Diambil Alih (Override DP)",
    cls: "bg-red-50 text-red-700 border-red-200",
  },
};

export default function BookingDetailPage() {
  const params = useParams<{ code: string }>();
  const code = params.code;
  const [data, setData] = useState<BookingDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [simulating, setSimulating] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadBooking = useCallback(async () => {
    const res = await fetch(`/api/bookings/${code}`);
    const json = await res.json();
    if (json.ok) {
      setData(json.data);
      const exp = json.data.pendingPayment?.expiredAt ?? json.data.booking.expiredAt;
      if (exp && json.data.booking.status === "PAYMENT_PENDING") {
        const diff = Math.max(0, Math.floor((new Date(exp).getTime() - Date.now()) / 1000));
        setSecondsLeft(diff);
      } else {
        setSecondsLeft(0);
      }
    }
    setLoading(false);
  }, [code]);

  useEffect(() => {
    loadBooking();
  }, [loadBooking]);

  // Live 1-second Countdown Timer
  useEffect(() => {
    if (!data || data.booking.status !== "PAYMENT_PENDING") return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          loadBooking();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [data, loadBooking]);

  async function handleSimulateQrisPay() {
    if (!data?.pendingPayment) return;
    setSimulating(true);
    setMessage(null);
    const res = await fetch("/api/payments/qris/webhook", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderRef: data.pendingPayment.orderRef }),
    });
    const json = await res.json();
    if (json.ok) {
      const ovNote =
        json.data.overriddenCount > 0
          ? ` (${json.data.overriddenCount} pesanan tanpa DP sebelumnya otomatis dibatalkan & diberi notifikasi).`
          : "";
      setMessage({
        type: "success",
        text: `Pembayaran QRIS terverifikasi otomatis! Slot kini TERKUNCI.${ovNote}`,
      });
      await loadBooking();
    } else {
      setMessage({
        type: "error",
        text: json.error ?? "Gagal memverifikasi pembayaran",
      });
    }
    setSimulating(false);
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div className="min-h-screen bg-[#F7F8FA]">
      <Navbar />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <div className="mb-5 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 hover:text-zinc-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Jadwal
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak Nota
          </button>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-zinc-200 bg-white p-10 text-center text-sm text-zinc-500">
            Memuat detail booking...
          </div>
        ) : !data ? (
          <div className="rounded-2xl border border-zinc-200 bg-white p-10 text-center text-sm text-red-600">
            Kode booking tidak ditemukan.
          </div>
        ) : (
          <div className="space-y-5">
            {message && (
              <div
                className={`flex items-start gap-2.5 rounded-xl border p-4 text-sm font-medium ${
                  message.type === "error"
                    ? "border-red-200 bg-red-50 text-red-900"
                    : "border-emerald-200 bg-emerald-50 text-emerald-900"
                }`}
              >
                {message.type === "error" ? (
                  <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                )}
                <span>{message.text}</span>
              </div>
            )}

            {/* QRIS Payment Card with Live 10-Min Countdown Timer */}
            {data.booking.status === "PAYMENT_PENDING" && data.pendingPayment && (
              <div className="rounded-2xl border border-zinc-200 bg-white p-6">
                <div className="flex flex-col justify-between gap-3 border-b border-zinc-100 pb-4 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-2.5">
                    <QrCode className="h-5 w-5 text-emerald-700" />
                    <div>
                      <h2 className="text-base font-bold text-zinc-900">
                        Pembayaran QRIS Otomatis
                      </h2>
                      <p className="text-xs text-zinc-500">
                        Scan QRIS sebelum batas waktu habis agar slot terkunci eksklusif
                      </p>
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2">
                    <Clock className="h-4 w-4 text-amber-700" />
                    <span className="tabular-nums text-base font-bold text-amber-900">
                      {mm}:{ss}
                    </span>
                  </div>
                </div>

                <div className="mt-5 flex flex-col items-center gap-4 text-center">
                  {data.qrDataUrl && (
                    <div className="rounded-xl border border-zinc-200 bg-white p-3">
                      <img
                        src={data.qrDataUrl}
                        alt="QRIS GOR Cahaya Kendal"
                        className="h-56 w-56"
                      />
                    </div>
                  )}
                  <div>
                    <p className="text-xs text-zinc-500">Nominal Pembayaran QRIS</p>
                    <p className="tabular-nums text-2xl font-bold text-zinc-900">
                      {formatRupiah(data.pendingPayment.amount)}
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-400">
                      Ref: {data.pendingPayment.orderRef} · GOR CAHAYA KENDAL
                    </p>
                  </div>

                  <div className="w-full max-w-sm rounded-xl border border-dashed border-zinc-300 bg-[#F7F8FA] p-4">
                    <p className="text-xs text-zinc-600">
                      Mode <strong>QRIS Sandbox Simulator</strong> aktif. Klik tombol di bawah untuk
                      mensimulasikan pembayaran QRIS terverifikasi via webhook otomatis:
                    </p>
                    <button
                      type="button"
                      disabled={simulating || secondsLeft === 0}
                      onClick={handleSimulateQrisPay}
                      className="mt-3 w-full rounded-lg bg-emerald-700 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-50"
                    >
                      {simulating ? "Memverifikasi Webhook..." : "Simulasi Scan & Bayar QRIS"}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Warning for UNPAID_HOLD (Kuning) */}
            {data.booking.status === "UNPAID_HOLD" && (
              <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div>
                  <p className="font-semibold">Status Pesanan: Menunggu DP (Kuning)</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-amber-900">
                    Slot Anda belum terkunci penuh. Sesuai aturan GOR Cahaya Kendal, pelanggan lain
                    yang membayar DP via QRIS lebih dulu berhak mengambil alih slot ini secara
                    otomatis.
                  </p>
                </div>
              </div>
            )}

            {/* Overridden / Cancelled Notice */}
            {(data.booking.status === "OVERRIDDEN_CANCELLED" ||
              data.booking.status === "CANCELLED" ||
              data.booking.status === "EXPIRED") && (
              <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                <div>
                  <p className="font-semibold">Pesanan Tidak Aktif</p>
                  <p className="mt-0.5 text-xs">
                    {data.booking.cancelReason ?? "Pesanan dibatalkan atau batas waktu QRIS habis."}
                  </p>
                </div>
              </div>
            )}

            {/* Digital Receipt / Nota Digital */}
            <div className="rounded-2xl border border-zinc-200 bg-white p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-100 pb-4">
                <div className="flex items-center gap-3">
                  <img
                    src="/images/logo-gor.png"
                    alt="Logo GOR Cahaya Kendal"
                    className="h-11 w-11 rounded-full object-cover ring-1 ring-zinc-200"
                  />
                  <div>
                    <p className="text-xs font-medium text-zinc-500">
                      Nota Digital Booking · GOR Cahaya Kendal
                    </p>
                    <h1 className="tabular-nums text-xl font-bold text-zinc-900">
                      {data.booking.bookingCode}
                    </h1>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      {data.booking.customerName} · {data.booking.customerPhone}
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                    STATUS_BADGE[data.booking.status]?.cls ??
                    "bg-zinc-100 text-zinc-700 border-zinc-200"
                  }`}
                >
                  {STATUS_BADGE[data.booking.status]?.label ?? data.booking.status}
                </span>
              </div>

              {/* Slots Breakdown */}
              <div className="mt-4 space-y-2 border-b border-zinc-100 pb-4">
                <p className="text-xs font-semibold tracking-wide text-zinc-400 uppercase">
                  Rincian Jadwal Lapangan
                </p>
                {data.booking.slots.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between text-sm text-zinc-800"
                  >
                    <div>
                      <span className="font-semibold">{s.court.name}</span>
                      <span className="ml-2 text-xs text-zinc-500">
                        {formatFullDateId(s.playDate)} · {formatHourRange(s.startHour, s.endHour)}
                      </span>
                    </div>
                    <span className="tabular-nums font-medium">{formatRupiah(s.unitPrice)}</span>
                  </div>
                ))}
              </div>

              {/* Add-ons Breakdown */}
              {data.booking.addOns.length > 0 && (
                <div className="mt-4 space-y-2 border-b border-zinc-100 pb-4">
                  <p className="text-xs font-semibold tracking-wide text-zinc-400 uppercase">
                    Sewa Raket &amp; Shuttlecock
                  </p>
                  {data.booking.addOns.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between text-sm text-zinc-800"
                    >
                      <span>
                        {a.itemName} × {a.quantity}
                        {a.rentalStatus !== "NA" && (
                          <span className="ml-2 rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] font-medium text-zinc-600">
                            {a.rentalStatus === "BORROWED" ? "Dipinjam" : "Dikembalikan"}
                          </span>
                        )}
                      </span>
                      <span className="tabular-nums font-medium">{formatRupiah(a.subtotal)}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Totals */}
              <div className="mt-4 space-y-1.5 text-sm">
                {data.booking.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Diskon Voucher</span>
                    <span className="tabular-nums">-{formatRupiah(data.booking.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-zinc-900">
                  <span>Total Tagihan</span>
                  <span className="tabular-nums">{formatRupiah(data.booking.totalAmount)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Sudah Dibayar</span>
                  <span className="tabular-nums font-semibold">
                    {formatRupiah(data.booking.paidAmount)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-zinc-100 pt-2 text-base font-bold text-zinc-900">
                  <span>Sisa Tagihan di Kasir GOR</span>
                  <span className="tabular-nums">{formatRupiah(data.booking.remainingBalance)}</span>
                </div>
              </div>

              {/* Actions */}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-4">
                <Link
                  href="/my-bookings"
                  className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
                >
                  Kelola / Reschedule di Jadwal Saya
                </Link>
                {data.booking.notifications[0] && (
                  <a
                    href={data.booking.notifications[0].waLink}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Kirim Bukti ke WhatsApp
                  </a>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
