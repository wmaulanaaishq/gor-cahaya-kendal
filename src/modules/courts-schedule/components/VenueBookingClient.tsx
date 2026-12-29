"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Calendar,
  Car,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Coffee,
  Grid2x2,
  Layers,
  LayoutList,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Wifi,
  X,
} from "lucide-react";
import { Navbar, type ClientUser } from "@/shared/components/Navbar";
import {
  addDaysToDateStr,
  formatFullDateId,
  formatHourRange,
  formatRupiah,
  formatShortDateTab,
  getTodayWib,
} from "@/shared/utils/format";

interface VenueSetting {
  venueName: string;
  address: string;
  city: string;
  description: string;
  rules: string;
  openHour: number;
  closeHour: number;
  dpPercent: number;
  holdMinutes: number;
  rescheduleMinHours: number;
  maxRescheduleCount: number;
  whatsappAdmin: string;
}

interface SlotItem {
  courtId: string;
  playDate: string;
  startHour: number;
  endHour: number;
  pricePerHour: number;
  normalPrice: number;
  isPeak: boolean;
  ruleLabel: string;
  status: "AVAILABLE" | "UNPAID_HOLD" | "PAYMENT_PENDING" | "LOCKED" | "CLOSED" | "MAINTENANCE";
  color: "GREEN" | "YELLOW" | "RED" | "GRAY";
  canBook: boolean;
  canOverride: boolean;
  bookingCode?: string;
  customerName?: string;
  paymentExpiredAt?: string | null;
}

interface CourtSchedule {
  id: string;
  code: string;
  name: string;
  surfaceType: string;
  isIndoor: boolean;
  description: string;
  imageUrl: string;
  status: string;
  displayOrder: number;
  availableCount: number;
  overridableCount: number;
  slots: SlotItem[];
}

interface SchedulePayload {
  playDate: string;
  openHour: number;
  closeHour: number;
  minPrice: number;
  venue: VenueSetting | null;
  courts: CourtSchedule[];
}

interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  category: "RACKET" | "SHUTTLECOCK";
  unit: string;
  price: number;
  availableStock: number;
}

const FACILITIES = [
  { label: "Parkir Mobil & Motor", icon: Car },
  { label: "4 Lapangan Indoor", icon: Layers },
  { label: "Lampu LED Merata", icon: Sparkles },
  { label: "Kantin & Minuman", icon: Coffee },
  { label: "Wi-Fi Gratis", icon: Wifi },
  { label: "Sewa Raket & Kock", icon: ShieldCheck },
  { label: "Toilet & Ruang Ganti", icon: Check },
  { label: "Pembayaran QRIS", icon: Tag },
];

export function VenueBookingClient({
  initialSchedule,
  initialInventory,
}: {
  initialSchedule: SchedulePayload;
  initialInventory: InventoryItem[];
}) {
  const router = useRouter();
  const today = useMemo(() => getTodayWib(), []);
  const dateTabs = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysToDateStr(today, i)),
    [today]
  );

  const [schedule, setSchedule] = useState<SchedulePayload>(initialSchedule);
  const [selectedDate, setSelectedDate] = useState<string>(initialSchedule.playDate);
  const [loadingDate, setLoadingDate] = useState(false);
  const [sessionFilter, setSessionFilter] = useState<"ALL" | "DAY" | "PEAK">("ALL");
  const [viewMode, setViewMode] = useState<"CARDS" | "MATRIX">("CARDS");
  const [expandedCourtId, setExpandedCourtId] = useState<string | null>(
    initialSchedule.courts[0]?.id ?? null
  );
  const [showFullRules, setShowFullRules] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);

  // Cart / selected slots (constrained to 1 court & 1 date per checkout transaction for atomic booking)
  const [selectedCourtId, setSelectedCourtId] = useState<string | null>(null);
  const [selectedHours, setSelectedHours] = useState<number[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Checkout drawer form state
  const [user, setUser] = useState<ClientUser | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [paymentOption, setPaymentOption] = useState<"QRIS_DP" | "QRIS_FULL" | "PAY_AT_VENUE">(
    "QRIS_DP"
  );
  const [selectedAddOns, setSelectedAddOns] = useState<Record<string, number>>({});
  const [voucherCode, setVoucherCode] = useState("");
  const [appliedVoucher, setAppliedVoucher] = useState<{
    code: string;
    title: string;
    discountAmount: number;
  } | null>(null);
  const [voucherMsg, setVoucherMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((res) => {
        if (res.ok && res.data.user) {
          setUser(res.data.user);
          setCustomerName(res.data.user.name);
          setCustomerPhone(res.data.user.phone);
        }
      })
      .catch(() => {});
  }, []);

  function showToast(text: string, type: "success" | "error" = "success") {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3500);
  }

  async function handleDateChange(newDate: string) {
    setSelectedDate(newDate);
    setSelectedCourtId(null);
    setSelectedHours([]);
    setAppliedVoucher(null);
    setLoadingDate(true);
    try {
      const res = await fetch(`/api/schedule?date=${newDate}`);
      const json = await res.json();
      if (json.ok) {
        setSchedule(json.data);
      }
    } finally {
      setLoadingDate(false);
    }
  }

  function toggleSlot(court: CourtSchedule, slot: SlotItem) {
    if (!slot.canBook) return;

    // Switch court if picking from a different court
    if (selectedCourtId && selectedCourtId !== court.id) {
      setSelectedCourtId(court.id);
      setSelectedHours([slot.startHour]);
      setAppliedVoucher(null);
      if (slot.canOverride && paymentOption === "PAY_AT_VENUE") {
        setPaymentOption("QRIS_DP");
      }
      return;
    }

    setSelectedCourtId(court.id);
    setAppliedVoucher(null);
    setSelectedHours((prev) => {
      const exists = prev.includes(slot.startHour);
      const next = exists
        ? prev.filter((h) => h !== slot.startHour)
        : [...prev, slot.startHour].sort((a, b) => a - b);
      if (next.length === 0) setSelectedCourtId(null);
      return next;
    });

    if (slot.canOverride && paymentOption === "PAY_AT_VENUE") {
      setPaymentOption("QRIS_DP");
    }
  }

  const selectedCourt = useMemo(
    () => schedule.courts.find((c) => c.id === selectedCourtId) ?? null,
    [schedule.courts, selectedCourtId]
  );

  const selectedSlotObjects = useMemo(() => {
    if (!selectedCourt) return [];
    return selectedCourt.slots.filter((s) => selectedHours.includes(s.startHour));
  }, [selectedCourt, selectedHours]);

  const hasOverridableSlot = selectedSlotObjects.some((s) => s.canOverride);
  const hasPeakSlot = selectedSlotObjects.some((s) => s.isPeak);
  const courtSubtotal = selectedSlotObjects.reduce((sum, s) => sum + s.pricePerHour, 0);

  const addOnSubtotal = useMemo(() => {
    return Object.entries(selectedAddOns).reduce((sum, [id, qty]) => {
      const item = initialInventory.find((i) => i.id === id);
      return sum + (item ? item.price * qty : 0);
    }, 0);
  }, [selectedAddOns, initialInventory]);

  const discountAmount = appliedVoucher?.discountAmount ?? 0;
  const grandTotal = Math.max(0, courtSubtotal - discountAmount + addOnSubtotal);
  const dpPercent = schedule.venue?.dpPercent ?? 50;
  const dpAmount = Math.ceil((Math.max(0, courtSubtotal - discountAmount) * dpPercent) / 100);

  useEffect(() => {
    if (hasOverridableSlot && paymentOption === "PAY_AT_VENUE") {
      setPaymentOption("QRIS_DP");
    }
  }, [hasOverridableSlot, paymentOption]);

  async function handleApplyVoucher() {
    if (!voucherCode.trim()) return;
    setVoucherMsg(null);
    const res = await fetch("/api/vouchers/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: voucherCode.trim(),
        courtSubtotal,
        hasPeakHour: hasPeakSlot,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setAppliedVoucher(null);
      setVoucherMsg(json.error ?? "Voucher tidak valid");
      return;
    }
    setAppliedVoucher({
      code: json.data.voucher.code,
      title: json.data.voucher.title,
      discountAmount: json.data.discountAmount,
    });
    setVoucherMsg(`Voucher diterapkan: hemat ${formatRupiah(json.data.discountAmount)}`);
  }

  async function handleConfirmBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCourt || selectedHours.length === 0) return;
    setSubmitting(true);
    try {
      const addOns = Object.entries(selectedAddOns)
        .filter(([, qty]) => qty > 0)
        .map(([inventoryItemId, quantity]) => ({ inventoryItemId, quantity }));

      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courtId: selectedCourt.id,
          playDate: selectedDate,
          startHours: selectedHours,
          customerName,
          customerPhone,
          paymentOption,
          source: "ONLINE",
          voucherCode: appliedVoucher?.code ?? null,
          addOns,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error ?? "Gagal membuat pesanan", "error");
        // Refresh schedule to show latest lock state
        handleDateChange(selectedDate);
        setSubmitting(false);
        return;
      }

      const code = json.data.booking.bookingCode;
      setDrawerOpen(false);
      router.push(`/booking/${code}`);
    } catch {
      showToast("Terjadi gangguan koneksi.", "error");
      setSubmitting(false);
    }
  }

  const venue = schedule.venue;
  const hourColumns = useMemo(() => {
    const arr: number[] = [];
    for (let h = schedule.openHour; h < schedule.closeHour; h++) {
      if (sessionFilter === "DAY" && h >= 18) continue;
      if (sessionFilter === "PEAK" && h < 18) continue;
      arr.push(h);
    }
    return arr;
  }, [schedule.openHour, schedule.closeHour, sessionFilter]);

  return (
    <div className="min-h-screen bg-white pb-24">
      <Navbar
        cartCount={selectedHours.length}
        onCartClick={() => {
          if (selectedHours.length > 0) setDrawerOpen(true);
          else showToast("Pilih slot jadwal lapangan terlebih dahulu.", "error");
        }}
      />

      {/* Floating Toast */}
      {toast && (
        <div className="fixed top-20 left-1/2 z-50 -translate-x-1/2">
          <div
            className={`rounded-lg px-4 py-2.5 text-sm font-medium text-white shadow-lg ${
              toast.type === "error" ? "bg-red-600" : "bg-zinc-900"
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}

      <main className="mx-auto max-w-6xl px-4 pt-5 sm:px-6">
        {/* Breadcrumb (AYO pattern) */}
        <nav className="mb-4 flex items-center gap-2 text-xs text-zinc-500">
          <span>Beranda</span>
          <span>/</span>
          <span>Sewa Lapangan</span>
          <span>/</span>
          <span className="font-medium text-zinc-800">{venue?.venueName ?? "GOR Cahaya Kendal"}</span>
        </nav>

        {/* Asymmetric 3-Photo Bento Gallery — Foto Asli GOR Cahaya Kendal */}
        <section className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <div className="relative col-span-2 h-72 overflow-hidden rounded-xl bg-zinc-100 md:col-span-2 md:h-[420px]">
            <img
              src="/images/gallery/hero-1.jpg"
              alt="Suasana bermain badminton di GOR Cahaya Kendal"
              className="h-full w-full object-cover object-[50%_72%]"
            />
          </div>
          <div className="col-span-2 grid grid-cols-2 gap-3 md:col-span-1 md:flex md:h-[420px] md:flex-col">
            <div className="relative h-40 overflow-hidden rounded-xl bg-zinc-100 md:h-1/2">
              <img
                src="/images/gallery/hero-2.jpg"
                alt="Pertandingan ganda di lapangan karpet GOR Cahaya Kendal"
                className="h-full w-full object-cover object-[50%_10%]"
              />
            </div>
            <div className="relative h-40 overflow-hidden rounded-xl bg-zinc-100 md:h-1/2">
              <img
                src="/images/gallery/hero-3.jpg"
                alt="Komunitas pemain badminton GOR Cahaya Kendal"
                className="h-full w-full object-cover object-[50%_16%]"
              />
              <button
                type="button"
                onClick={() => setGalleryOpen(true)}
                className="absolute right-3 bottom-3 rounded-lg bg-zinc-900/80 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm transition-colors hover:bg-zinc-900"
              >
                Lihat Semua Foto
              </button>
            </div>
          </div>
        </section>

        {/* Venue Info + Sticky Price Sidebar (2:1 Ratio) */}
        <section className="mt-7 grid grid-cols-1 gap-8 lg:grid-cols-3">
          {/* Left Column */}
          <div className="space-y-6 lg:col-span-2">
            <div className="border-b border-zinc-200 pb-6">
              <div className="flex items-center gap-3.5">
                <img
                  src="/images/logo-gor.png"
                  alt="Logo GOR Cahaya Kendal"
                  className="h-12 w-12 shrink-0 rounded-full object-cover ring-1 ring-zinc-200 sm:h-14 sm:w-14"
                />
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
                    {venue?.venueName ?? "GOR Cahaya Kendal"}
                  </h1>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-zinc-600">
                    <span className="inline-flex items-center gap-1 font-semibold text-zinc-900">
                      <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                      4.9
                    </span>
                    <span className="text-zinc-300">·</span>
                    <span>{venue?.city ?? "Kabupaten Kendal, Jawa Tengah"}</span>
                    <span className="text-zinc-300">·</span>
                    <span className="tabular-nums">
                      Buka {String(venue?.openHour ?? 7).padStart(2, "0")}:00 –{" "}
                      {String(venue?.closeHour ?? 23).padStart(2, "0")}:00 WIB
                    </span>
                  </div>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="inline-flex items-center rounded-md bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700">
                  Badminton
                </span>
                <span className="inline-flex items-center rounded-md bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700">
                  4 Lapangan Indoor
                </span>
                <span className="inline-flex items-center rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
                  QRIS Otomatis & Hold Override
                </span>
              </div>
            </div>

            {/* Deskripsi */}
            <div>
              <h2 className="text-base font-semibold text-zinc-900">Deskripsi</h2>
              <p className="mt-2 text-sm leading-relaxed text-zinc-600">
                {venue?.description}
              </p>
            </div>

            {/* Aturan Venue */}
            <div>
              <h2 className="text-base font-semibold text-zinc-900">Aturan Venue</h2>
              <div className="mt-2 whitespace-pre-line text-sm leading-relaxed text-zinc-600">
                {showFullRules
                  ? venue?.rules
                  : venue?.rules.split("\n").slice(0, 2).join("\n")}
              </div>
              <button
                type="button"
                onClick={() => setShowFullRules((s) => !s)}
                className="mt-1.5 text-sm font-semibold text-emerald-700 hover:underline"
              >
                {showFullRules ? "Sembunyikan" : "Baca Selengkapnya"}
              </button>
            </div>

            {/* Lokasi Card */}
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-200 bg-[#F7F8FA] p-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-xs font-semibold text-zinc-900">Lokasi Venue</p>
                <p className="mt-0.5 text-sm text-zinc-600">{venue?.address}</p>
              </div>
              <a
                href={`https://maps.google.com/?q=${encodeURIComponent(venue?.address ?? "GOR Cahaya Kendal")}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-zinc-50"
              >
                <MapPin className="h-3.5 w-3.5" />
                Buka Peta
              </a>
            </div>

            {/* Fasilitas 4-Column Grid */}
            <div>
              <h2 className="text-base font-semibold text-zinc-900">Fasilitas</h2>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {FACILITIES.map((f) => {
                  const Icon = f.icon;
                  return (
                    <div
                      key={f.label}
                      className="flex items-center gap-2 text-xs font-medium text-zinc-700"
                    >
                      <Icon className="h-4 w-4 shrink-0 text-zinc-500" />
                      <span>{f.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Sticky Price Sidebar (AYO flat bordered card) */}
          <div className="space-y-4">
            <div className="sticky top-22 space-y-4">
              <div className="rounded-xl border border-zinc-200 bg-white p-5">
                <p className="text-xs font-medium text-zinc-500">Mulai dari</p>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className="tabular-nums text-2xl font-bold text-zinc-900">
                    {formatRupiah(schedule.minPrice)}
                  </span>
                  <span className="text-xs text-zinc-500">/ Sesi (60 Menit)</span>
                </div>
                <a
                  href="#pilih-lapangan"
                  className="mt-4 flex w-full items-center justify-center rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-zinc-800"
                >
                  Cek Ketersediaan
                </a>
              </div>

              <div className="rounded-xl border border-zinc-200 bg-white p-5">
                <h3 className="text-sm font-semibold text-zinc-900">
                  Booking Mandiri & Transparan
                </h3>
                <ul className="mt-3 space-y-2.5 text-xs text-zinc-600">
                  <li className="flex items-start gap-2">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                    <span>
                      Kunci slot instan via <strong>QRIS DP {dpPercent}%</strong> atau Lunas (Timer{" "}
                      {venue?.holdMinutes ?? 10} menit).
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                      Opsi <strong>Tanpa DP (Kuning)</strong> tetap tersedia, namun bisa diambil alih
                      pelanggan yang membayar DP lebih dulu.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-zinc-600" />
                    <span>
                      <strong>Reschedule mandiri</strong> hingga H-1 + tambah sewa raket &amp;
                      shuttlecock dalam satu nota.
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION: PILIH LAPANGAN (AYO-inspired Date Strip + 4 Courts) */}
        <section id="pilih-lapangan" className="mt-12 border-t border-zinc-200 pt-8">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2.5">
              <span className="h-5 w-1.5 rounded-full bg-emerald-700" />
              <h2 className="text-xl font-bold tracking-tight text-zinc-900">
                Pilih Lapangan &amp; Jadwal Real-Time
              </h2>
            </div>

            {/* View Mode Toggle: AYO Cards vs 4-Court Matrix */}
            <div className="inline-flex rounded-lg border border-zinc-200 bg-[#F7F8FA] p-1">
              <button
                type="button"
                onClick={() => setViewMode("CARDS")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  viewMode === "CARDS"
                    ? "bg-white text-zinc-900 shadow-xs"
                    : "text-zinc-500 hover:text-zinc-800"
                }`}
              >
                <LayoutList className="h-3.5 w-3.5" />
                Per Lapangan
              </button>
              <button
                type="button"
                onClick={() => setViewMode("MATRIX")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  viewMode === "MATRIX"
                    ? "bg-white text-zinc-900 shadow-xs"
                    : "text-zinc-500 hover:text-zinc-800"
                }`}
              >
                <Grid2x2 className="h-3.5 w-3.5" />
                Matriks 4 Lapangan
              </button>
            </div>
          </div>

          {/* Horizontal 7-Day Date Bar + Session Filter Container (AYO pattern) */}
          <div className="mt-4 flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
              {dateTabs.map((d) => {
                const { dayLabel, dateLabel } = formatShortDateTab(d);
                const active = d === selectedDate;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => handleDateChange(d)}
                    className={`flex min-w-[74px] flex-col items-center rounded-lg px-3 py-2 text-center transition-colors ${
                      active
                        ? "bg-emerald-700 text-white"
                        : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                    }`}
                  >
                    <span className={`text-[11px] ${active ? "text-emerald-100" : "text-zinc-400"}`}>
                      {dayLabel}
                    </span>
                    <span className="tabular-nums text-xs font-semibold">{dateLabel}</span>
                  </button>
                );
              })}

              <div className="mx-1 h-8 w-px shrink-0 bg-zinc-200" />
              <label className="relative flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50">
                <Calendar className="h-3.5 w-3.5 text-zinc-500" />
                <input
                  type="date"
                  min={today}
                  value={selectedDate}
                  onChange={(e) => e.target.value && handleDateChange(e.target.value)}
                  className="cursor-pointer bg-transparent text-xs outline-none"
                />
              </label>
            </div>

            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: "ALL", label: "Semua Jam" },
                  { id: "DAY", label: "Pagi–Sore" },
                  { id: "PEAK", label: "Peak Malam" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSessionFilter(f.id)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    sessionFilter === f.id
                      ? "border-zinc-900 bg-zinc-900 text-white"
                      : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* 4-Color Status Legend (PRD Modul 1) */}
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-zinc-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              Tersedia (Hijau)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
              Menunggu DP / Hold (Kuning — Bisa Override via QRIS)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
              Terkunci DP / Lunas (Merah)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-zinc-300" />
              Selesai / Perbaikan (Abu-abu)
            </span>
            {loadingDate && (
              <span className="ml-auto font-medium text-emerald-700">Memuat jadwal...</span>
            )}
          </div>

          {/* MODE 1: AYO-STYLE COURT CARDS + ACCORDION */}
          {viewMode === "CARDS" ? (
            <div className="mt-6 divide-y divide-zinc-200">
              {schedule.courts.map((court) => {
                const isExpanded = expandedCourtId === court.id;
                const visibleSlots = court.slots.filter((s) => {
                  if (sessionFilter === "DAY") return !s.isPeak;
                  if (sessionFilter === "PEAK") return s.isPeak;
                  return true;
                });

                return (
                  <div key={court.id} className="py-6 first:pt-2">
                    <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
                      {/* Left 4 cols: Court Image */}
                      <div className="md:col-span-4">
                        <div className="relative aspect-[16/10] overflow-hidden rounded-xl bg-zinc-100">
                          <img
                            src={court.imageUrl}
                            alt={court.name}
                            className="h-full w-full object-cover"
                          />
                          {court.status === "MAINTENANCE" && (
                            <span className="absolute top-2.5 left-2.5 rounded-md bg-zinc-900/85 px-2.5 py-1 text-[11px] font-semibold text-white">
                              Sedang Perbaikan
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Right 8 cols: Info + Slot Accordion */}
                      <div className="md:col-span-8 md:border-l md:border-zinc-200 md:pl-6">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h3 className="text-lg font-bold text-zinc-900">{court.name}</h3>
                            <p className="mt-0.5 text-sm text-zinc-500">{court.description}</p>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-zinc-600">
                          <span>Badminton</span>
                          <span>·</span>
                          <span>Indoor</span>
                          <span>·</span>
                          <span>{court.surfaceType}</span>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCourtId(isExpanded ? null : court.id)
                            }
                            className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-zinc-800"
                          >
                            <span className="tabular-nums">
                              {court.availableCount} Jadwal Tersedia
                              {court.overridableCount > 0
                                ? ` · ${court.overridableCount} Hold`
                                : ""}
                            </span>
                            {isExpanded ? (
                              <ChevronUp className="h-4 w-4" />
                            ) : (
                              <ChevronDown className="h-4 w-4" />
                            )}
                          </button>

                          {selectedCourtId === court.id && selectedHours.length > 0 && (
                            <span className="rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                              {selectedHours.length} slot dipilih
                            </span>
                          )}
                        </div>

                        {/* 4-Column Slot Grid */}
                        {isExpanded && (
                          <div className="mt-5 grid grid-cols-2 gap-2.5 border-t border-zinc-100 pt-5 sm:grid-cols-4">
                            {visibleSlots.map((slot) => {
                              const isSelected =
                                selectedCourtId === court.id &&
                                selectedHours.includes(slot.startHour);

                              return (
                                <button
                                  key={slot.startHour}
                                  type="button"
                                  disabled={!slot.canBook}
                                  onClick={() => toggleSlot(court, slot)}
                                  className={`relative flex flex-col items-center justify-center rounded-lg border px-2.5 py-3 text-center transition-all ${
                                    isSelected
                                      ? "border-emerald-700 bg-emerald-50/70 text-emerald-900 ring-1 ring-emerald-700"
                                      : slot.status === "AVAILABLE"
                                        ? "border-zinc-200 bg-white text-zinc-900 hover:border-zinc-900"
                                        : slot.status === "UNPAID_HOLD"
                                          ? "border-amber-400 bg-amber-50/80 text-amber-950 hover:border-amber-600"
                                          : slot.status === "PAYMENT_PENDING"
                                            ? "cursor-not-allowed border-amber-200 bg-amber-50/50 text-amber-800"
                                            : slot.status === "LOCKED"
                                              ? "cursor-not-allowed border-red-100 bg-red-50/60 text-zinc-400"
                                              : "cursor-not-allowed border-zinc-100 bg-zinc-100/80 text-zinc-400"
                                  }`}
                                >
                                  {isSelected && (
                                    <span className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-700 text-white">
                                      <Check className="h-2.5 w-2.5" />
                                    </span>
                                  )}

                                  <div className="flex items-center gap-1 text-[10px] font-medium text-zinc-400">
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${
                                        slot.color === "GREEN"
                                          ? "bg-emerald-500"
                                          : slot.color === "YELLOW"
                                            ? "bg-amber-500"
                                            : slot.color === "RED"
                                              ? "bg-red-500"
                                              : "bg-zinc-300"
                                      }`}
                                    />
                                    <span>60 Menit</span>
                                  </div>

                                  <span
                                    className={`tabular-nums mt-0.5 text-xs font-bold ${
                                      slot.status === "LOCKED" ||
                                      slot.status === "CLOSED" ||
                                      slot.status === "MAINTENANCE"
                                        ? "text-zinc-400"
                                        : isSelected
                                          ? "text-emerald-800"
                                          : "text-zinc-900"
                                    }`}
                                  >
                                    {formatHourRange(slot.startHour, slot.endHour)}
                                  </span>

                                  {slot.status === "AVAILABLE" && (
                                    <>
                                      <span className="mt-0.5 text-[10px] text-zinc-400">
                                        {slot.isPeak ? "Peak Hour" : "Tarif Normal"}
                                      </span>
                                      <span className="tabular-nums mt-0.5 text-xs font-semibold text-zinc-900">
                                        {formatRupiah(slot.pricePerHour)}
                                      </span>
                                    </>
                                  )}

                                  {slot.status === "UNPAID_HOLD" && (
                                    <>
                                      <span className="mt-0.5 text-[10px] font-semibold text-amber-800">
                                        Tanpa DP · Bisa Diambil
                                      </span>
                                      <span className="tabular-nums mt-0.5 text-xs font-semibold text-amber-950">
                                        {formatRupiah(slot.pricePerHour)}
                                      </span>
                                    </>
                                  )}

                                  {slot.status === "PAYMENT_PENDING" && (
                                    <span className="mt-1 text-[10px] font-medium text-amber-700">
                                      Hold QRIS (10m)
                                    </span>
                                  )}

                                  {slot.status === "LOCKED" && (
                                    <span className="mt-1 text-[11px] font-medium text-red-500">
                                      Terkunci
                                    </span>
                                  )}

                                  {(slot.status === "CLOSED" || slot.status === "MAINTENANCE") && (
                                    <span className="mt-1 text-[11px] text-zinc-400">
                                      {slot.status === "MAINTENANCE" ? "Perbaikan" : "Selesai"}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* MODE 2: 4-COURT REAL-TIME MATRIX TABLE */
            <div className="mt-6 overflow-x-auto rounded-xl border border-zinc-200 bg-white">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 bg-[#F7F8FA]">
                    <th className="w-28 px-4 py-3 font-semibold text-zinc-600">Jam Sesi</th>
                    {schedule.courts.map((c) => (
                      <th key={c.id} className="px-3 py-3 font-semibold text-zinc-900">
                        <div>{c.name}</div>
                        <div className="text-[11px] font-normal text-zinc-500">
                          {c.surfaceType}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {hourColumns.map((hour) => (
                    <tr key={hour} className="hover:bg-zinc-50/50">
                      <td className="tabular-nums px-4 py-2.5 font-semibold text-zinc-700">
                        {formatHourRange(hour, hour + 1)}
                      </td>
                      {schedule.courts.map((court) => {
                        const slot = court.slots.find((s) => s.startHour === hour);
                        if (!slot) return <td key={court.id} className="px-2 py-2" />;
                        const isSelected =
                          selectedCourtId === court.id &&
                          selectedHours.includes(slot.startHour);

                        return (
                          <td key={court.id} className="px-2 py-2">
                            <button
                              type="button"
                              disabled={!slot.canBook}
                              onClick={() => toggleSlot(court, slot)}
                              className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left transition-colors ${
                                isSelected
                                  ? "border-emerald-700 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-700"
                                  : slot.status === "AVAILABLE"
                                    ? "border-zinc-200 bg-white hover:border-zinc-900"
                                    : slot.status === "UNPAID_HOLD"
                                      ? "border-amber-400 bg-amber-50 text-amber-950 hover:border-amber-600"
                                      : slot.status === "PAYMENT_PENDING"
                                        ? "cursor-not-allowed border-amber-200 bg-amber-50/60 text-amber-800"
                                        : slot.status === "LOCKED"
                                          ? "cursor-not-allowed border-red-100 bg-red-50/70 text-red-500"
                                          : "cursor-not-allowed border-zinc-100 bg-zinc-100 text-zinc-400"
                              }`}
                            >
                              <span className="inline-flex items-center gap-1.5 font-medium">
                                <span
                                  className={`h-2 w-2 rounded-full ${
                                    slot.color === "GREEN"
                                      ? "bg-emerald-500"
                                      : slot.color === "YELLOW"
                                        ? "bg-amber-500"
                                        : slot.color === "RED"
                                          ? "bg-red-500"
                                          : "bg-zinc-300"
                                  }`}
                                />
                                {slot.status === "AVAILABLE"
                                  ? "Tersedia"
                                  : slot.status === "UNPAID_HOLD"
                                    ? "Override"
                                    : slot.status === "PAYMENT_PENDING"
                                      ? "Hold QRIS"
                                      : slot.status === "LOCKED"
                                        ? "Terkunci"
                                        : "Tutup"}
                              </span>
                              {slot.canBook && (
                                <span className="tabular-nums font-semibold text-zinc-900">
                                  {formatRupiah(slot.pricePerHour)}
                                </span>
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {/* AYO-STYLE STICKY BOTTOM BAR */}
      {selectedCourt && selectedHours.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white/95 shadow-[0_-6px_24px_rgba(0,0,0,0.06)] backdrop-blur-sm">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-zinc-900">
                {selectedCourt.name} ·{" "}
                <span className="tabular-nums">{selectedHours.length} jam dipilih</span>
              </p>
              <p className="tabular-nums text-xs text-zinc-500">
                {formatFullDateId(selectedDate)} · Total sementara{" "}
                <strong className="text-zinc-900">{formatRupiah(courtSubtotal)}</strong>
                {hasOverridableSlot && (
                  <span className="ml-2 font-semibold text-amber-700">
                    (Mode Override Slot Tanpa DP)
                  </span>
                )}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedCourtId(null);
                  setSelectedHours([]);
                  setAppliedVoucher(null);
                }}
                className="rounded-lg px-3.5 py-2 text-xs font-semibold text-zinc-600 hover:bg-zinc-100"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="rounded-lg bg-zinc-900 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-zinc-800"
              >
                Lanjut Checkout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AYO-STYLE SLIDE-OVER CHECKOUT DRAWER */}
      {drawerOpen && selectedCourt && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/35"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-zinc-900">Jadwal Dipilih</h3>
                <p className="text-xs text-zinc-500">{selectedCourt.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleConfirmBooking}
              className="flex flex-1 flex-col overflow-hidden"
            >
              <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
                {/* Selected Slots List (AYO left accent bar style) */}
                <div className="space-y-2">
                  {selectedSlotObjects.map((slot) => (
                    <div
                      key={slot.startHour}
                      className="flex items-center justify-between rounded-lg border border-zinc-200 border-l-4 border-l-emerald-700 bg-white px-3.5 py-2.5"
                    >
                      <div>
                        <p className="tabular-nums text-xs font-semibold text-zinc-900">
                          {formatFullDateId(selectedDate)} ·{" "}
                          {formatHourRange(slot.startHour, slot.endHour)}
                        </p>
                        <p className="tabular-nums text-xs text-zinc-500">
                          {formatRupiah(slot.pricePerHour)}
                          {slot.canOverride && (
                            <span className="ml-1.5 font-semibold text-amber-700">
                              · Override Slot Kuning
                            </span>
                          )}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleSlot(selectedCourt, slot)}
                        className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Override Info Banner */}
                {hasOverridableSlot && (
                  <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <p>
                      Anda memilih slot <strong>Menunggu DP (Kuning)</strong>. Selesaikan pembayaran
                      DP/Lunas via QRIS dalam 10 menit untuk mengunci slot secara eksklusif dan
                      mengambil alih pesanan tanpa DP sebelumnya.
                    </p>
                  </div>
                )}

                {/* Optional Add-ons (Sewa Raket & Shuttlecock) */}
                <div>
                  <h4 className="text-xs font-semibold tracking-wide text-zinc-700 uppercase">
                    Tambahan Opsional (Raket / Shuttlecock)
                  </h4>
                  <div className="mt-2 space-y-2">
                    {initialInventory.map((item) => {
                      const qty = selectedAddOns[item.id] ?? 0;
                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between rounded-lg border border-zinc-200 px-3 py-2"
                        >
                          <div className="min-w-0 pr-2">
                            <p className="truncate text-xs font-medium text-zinc-900">
                              {item.name}
                            </p>
                            <p className="tabular-nums text-[11px] text-zinc-500">
                              {formatRupiah(item.price)} / {item.unit} · Stok {item.availableStock}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              disabled={qty === 0}
                              onClick={() =>
                                setSelectedAddOns((prev) => ({
                                  ...prev,
                                  [item.id]: Math.max(0, (prev[item.id] ?? 0) - 1),
                                }))
                              }
                              className="flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 text-zinc-600 disabled:opacity-30"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="tabular-nums w-5 text-center text-xs font-semibold">
                              {qty}
                            </span>
                            <button
                              type="button"
                              disabled={qty >= item.availableStock}
                              onClick={() =>
                                setSelectedAddOns((prev) => ({
                                  ...prev,
                                  [item.id]: Math.min(item.availableStock, (prev[item.id] ?? 0) + 1),
                                }))
                              }
                              className="flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 text-zinc-600 disabled:opacity-30"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Voucher Promo */}
                <div>
                  <label className="block text-xs font-semibold tracking-wide text-zinc-700 uppercase">
                    Kode Voucher Promo
                  </label>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      type="text"
                      value={voucherCode}
                      onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                      placeholder="Contoh: PAGIHEMAT / MEMBER15K"
                      className="flex-1 rounded-lg border border-zinc-200 px-3 py-2 text-xs uppercase outline-none focus:border-zinc-900"
                    />
                    <button
                      type="button"
                      onClick={handleApplyVoucher}
                      className="rounded-lg border border-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-900 hover:bg-zinc-50"
                    >
                      Pakai
                    </button>
                  </div>
                  {voucherMsg && (
                    <p
                      className={`mt-1 text-xs ${
                        appliedVoucher ? "text-emerald-700" : "text-red-600"
                      }`}
                    >
                      {voucherMsg}
                    </p>
                  )}
                </div>

                {/* Customer Info */}
                <div className="space-y-3 border-t border-zinc-100 pt-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold tracking-wide text-zinc-700 uppercase">
                      Data Pemesan
                    </h4>
                    {user && (
                      <span className="text-[11px] font-medium text-emerald-700">
                        Login sebagai {user.name}
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Nama Lengkap / Nama Tim"
                    className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-900"
                  />
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Nomor WhatsApp (08xxxxxxxxxx)"
                    className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-900"
                  />
                </div>

                {/* Payment Option (PRD Modul 2: Opsi A QRIS DP/Lunas vs Opsi B Tanpa DP) */}
                <div className="space-y-2 border-t border-zinc-100 pt-4">
                  <h4 className="text-xs font-semibold tracking-wide text-zinc-700 uppercase">
                    Opsi Pembayaran
                  </h4>

                  <label
                    className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 ${
                      paymentOption === "QRIS_DP"
                        ? "border-emerald-700 bg-emerald-50/40"
                        : "border-zinc-200"
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentOption"
                      checked={paymentOption === "QRIS_DP"}
                      onChange={() => setPaymentOption("QRIS_DP")}
                      className="mt-0.5 accent-emerald-700"
                    />
                    <div className="text-xs">
                      <p className="font-semibold text-zinc-900">
                        Bayar DP {dpPercent}% via QRIS ({formatRupiah(dpAmount)})
                      </p>
                      <p className="text-zinc-500">
                        Langsung kunci slot (Merah). Sisa dilunasi di kasir GOR.
                      </p>
                    </div>
                  </label>

                  <label
                    className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 ${
                      paymentOption === "QRIS_FULL"
                        ? "border-emerald-700 bg-emerald-50/40"
                        : "border-zinc-200"
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentOption"
                      checked={paymentOption === "QRIS_FULL"}
                      onChange={() => setPaymentOption("QRIS_FULL")}
                      className="mt-0.5 accent-emerald-700"
                    />
                    <div className="text-xs">
                      <p className="font-semibold text-zinc-900">
                        Bayar Lunas via QRIS ({formatRupiah(grandTotal)})
                      </p>
                      <p className="text-zinc-500">
                        Terkunci instan &amp; bebas antre pelunasan di kasir.
                      </p>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-2.5 rounded-lg border p-3 ${
                      hasOverridableSlot
                        ? "cursor-not-allowed border-zinc-100 bg-zinc-50 opacity-50"
                        : paymentOption === "PAY_AT_VENUE"
                          ? "cursor-pointer border-amber-500 bg-amber-50/50"
                          : "cursor-pointer border-zinc-200"
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentOption"
                      disabled={hasOverridableSlot}
                      checked={paymentOption === "PAY_AT_VENUE"}
                      onChange={() => setPaymentOption("PAY_AT_VENUE")}
                      className="mt-0.5 accent-amber-600"
                    />
                    <div className="text-xs">
                      <p className="font-semibold text-zinc-900">
                        Pesan Tanpa DP (Bayar di Lapangan)
                      </p>
                      <p className="text-amber-800">
                        Status Kuning (Hold). Slot belum terkunci dan dapat diambil alih pelanggan
                        lain yang membayar DP via QRIS lebih dulu.
                      </p>
                    </div>
                  </label>
                </div>

                {/* Price Breakdown */}
                <div className="space-y-1.5 rounded-xl bg-[#F7F8FA] p-3.5 text-xs">
                  <div className="flex justify-between text-zinc-600">
                    <span>Sewa Lapangan ({selectedHours.length} jam)</span>
                    <span className="tabular-nums">{formatRupiah(courtSubtotal)}</span>
                  </div>
                  {addOnSubtotal > 0 && (
                    <div className="flex justify-between text-zinc-600">
                      <span>Tambahan Raket / Shuttlecock</span>
                      <span className="tabular-nums">{formatRupiah(addOnSubtotal)}</span>
                    </div>
                  )}
                  {discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Diskon Voucher ({appliedVoucher?.code})</span>
                      <span className="tabular-nums">-{formatRupiah(discountAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-zinc-200 pt-2 text-sm font-bold text-zinc-900">
                    <span>Total Tagihan</span>
                    <span className="tabular-nums">{formatRupiah(grandTotal)}</span>
                  </div>
                </div>
              </div>

              <div className="border-t border-zinc-200 bg-white p-4">
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-lg bg-zinc-900 py-3 text-sm font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-50"
                >
                  {submitting
                    ? "Mengunci Slot..."
                    : paymentOption === "PAY_AT_VENUE"
                      ? "Buat Pesanan Tanpa DP"
                      : `Lanjut Bayar QRIS (${formatRupiah(
                          paymentOption === "QRIS_FULL" ? grandTotal : dpAmount
                        )})`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Photo Gallery Modal */}
      {galleryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-zinc-900">
                Galeri GOR Cahaya Kendal (Suasana &amp; 4 Lapangan)
              </h3>
              <button
                type="button"
                onClick={() => setGalleryOpen(false)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                { src: "/images/gallery/hero-1.jpg", title: "Aksi Bermain di Lapangan Karpet" },
                { src: "/images/gallery/hero-2.jpg", title: "Sparing Ganda GOR Cahaya Kendal" },
                { src: "/images/gallery/hero-3.jpg", title: "Komunitas & Sportivitas Pemain" },
              ].map((photo) => (
                <div key={photo.src} className="overflow-hidden rounded-xl border border-zinc-200">
                  <img
                    src={photo.src}
                    alt={photo.title}
                    className="aspect-[4/3] w-full object-cover object-top"
                  />
                  <div className="px-3 py-2">
                    <p className="text-xs font-semibold text-zinc-900">{photo.title}</p>
                  </div>
                </div>
              ))}
            </div>
            <h4 className="mt-5 mb-3 text-xs font-semibold tracking-wide text-zinc-500 uppercase">
              Detail 4 Lapangan Indoor
            </h4>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {schedule.courts.map((c) => (
                <div key={c.id} className="overflow-hidden rounded-xl border border-zinc-200">
                  <img
                    src={c.imageUrl}
                    alt={c.name}
                    className="aspect-[16/10] w-full object-cover"
                  />
                  <div className="px-3 py-2">
                    <p className="text-xs font-semibold text-zinc-900">{c.name}</p>
                    <p className="text-[11px] text-zinc-500">{c.surfaceType}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
