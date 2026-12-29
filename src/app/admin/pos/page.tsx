"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { CheckCircle2, Minus, Plus, Printer, Search, ShoppingBag } from "lucide-react";
import { DashboardShell } from "@/shared/components/DashboardShell";
import { formatHourRange, formatRupiah } from "@/shared/utils/format";

interface PosInventoryItem {
  id: string;
  sku: string;
  name: string;
  category: "RACKET" | "SHUTTLECOCK";
  unit: string;
  price: number;
  availableStock: number;
}

interface PosBooking {
  id: string;
  bookingCode: string;
  customerName: string;
  customerPhone: string;
  status: string;
  courtSubtotal: number;
  addOnSubtotal: number;
  discountAmount: number;
  totalAmount: number;
  paidAmount: number;
  remainingBalance: number;
  slots: Array<{
    playDate: string;
    startHour: number;
    endHour: number;
    court: { name: string };
  }>;
  addOns: Array<{
    id: string;
    itemName: string;
    category: string;
    quantity: number;
    subtotal: number;
    rentalStatus: string;
  }>;
}

function AdminPosContent() {
  const searchParams = useSearchParams();
  const initialBookingCode = searchParams.get("booking") ?? "";

  const [tab, setTab] = useState<"BOOKING" | "WALKIN">("BOOKING");
  const [bookings, setBookings] = useState<PosBooking[]>([]);
  const [inventory, setInventory] = useState<PosInventoryItem[]>([]);
  const [search, setSearch] = useState(initialBookingCode);
  const [selectedBooking, setSelectedBooking] = useState<PosBooking | null>(null);

  // Extra add-ons cart for selected booking OR walk-in
  const [cart, setCart] = useState<Record<string, number>>({});
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "QRIS">("CASH");
  const [returnRackets, setReturnRackets] = useState(true);
  const [walkInName, setWalkInName] = useState("Pengunjung Walk-In");
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<{
    code: string;
    customerName: string;
    method: string;
    amountPaid: number;
    summary: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [bRes, iRes] = await Promise.all([
      fetch("/api/bookings"),
      fetch("/api/inventory?active=true"),
    ]);
    const [bJson, iJson] = await Promise.all([bRes.json(), iRes.json()]);
    if (bJson.ok) {
      const activeList = (bJson.data.bookings as PosBooking[]).filter((b) =>
        ["LOCKED_DP", "UNPAID_HOLD", "PAID"].includes(b.status)
      );
      setBookings(activeList);
      if (initialBookingCode) {
        const found = activeList.find((b) => b.bookingCode === initialBookingCode);
        if (found) setSelectedBooking(found);
      }
    }
    if (iJson.ok) setInventory(iJson.data.items);
  }, [initialBookingCode]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filteredBookings = bookings.filter((b) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      b.bookingCode.toLowerCase().includes(q) ||
      b.customerName.toLowerCase().includes(q) ||
      b.customerPhone.includes(q)
    );
  });

  const cartItems = Object.entries(cart)
    .filter(([, qty]) => qty > 0)
    .map(([id, qty]) => {
      const item = inventory.find((i) => i.id === id);
      return item ? { ...item, qty, subtotal: item.price * qty } : null;
    })
    .filter(Boolean) as Array<PosInventoryItem & { qty: number; subtotal: number }>;

  const cartTotal = cartItems.reduce((sum, i) => sum + i.subtotal, 0);
  const bookingDueTotal = (selectedBooking?.remainingBalance ?? 0) + cartTotal;

  async function handleBookingSettle() {
    if (!selectedBooking) return;
    setSubmitting(true);
    setError(null);
    const res = await fetch("/api/pos/booking-checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bookingId: selectedBooking.id,
        paymentMethod,
        extraAddOns: cartItems.map((i) => ({ inventoryItemId: i.id, quantity: i.qty })),
        markCompleted: true,
        returnRackets,
      }),
    });
    const json = await res.json();
    if (json.ok) {
      setReceipt({
        code: selectedBooking.bookingCode,
        customerName: selectedBooking.customerName,
        method: paymentMethod,
        amountPaid: json.data.amountSettled,
        summary: `Pelunasan sisa DP + ${cartItems.length} item tambahan (${
          returnRackets ? "Raket ditandai dikembalikan" : "Raket masih dipinjam"
        }).`,
      });
      setCart({});
      setSelectedBooking(null);
      await loadAll();
    } else {
      setError(json.error ?? "Gagal memproses transaksi kasir.");
    }
    setSubmitting(false);
  }

  async function handleWalkInCheckout() {
    if (cartItems.length === 0) return;
    setSubmitting(true);
    setError(null);
    const res = await fetch("/api/pos/walkin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerName: walkInName || "Pengunjung Walk-In",
        paymentMethod,
        items: cartItems.map((i) => ({ inventoryItemId: i.id, quantity: i.qty })),
      }),
    });
    const json = await res.json();
    if (json.ok) {
      setReceipt({
        code: json.data.sale.receiptCode,
        customerName: json.data.sale.customerName,
        method: paymentMethod,
        amountPaid: json.data.sale.totalAmount,
        summary: `Penjualan walk-in (${cartItems.map((i) => `${i.name} ×${i.qty}`).join(", ")})`,
      });
      setCart({});
      await loadAll();
    } else {
      setError(json.error ?? "Gagal memproses penjualan walk-in.");
    }
    setSubmitting(false);
  }

  return (
    <DashboardShell
      title="Kasir POS & Stok Alat"
      subtitle="Pelunasan sisa DP, sewa raket, dan penjualan shuttlecock dalam satu nota terpadu."
      tabs={[
        { href: "/admin/pos", label: "POS Kasir" },
        { href: "/admin/inventory", label: "Stok & Pengembalian Raket" },
      ]}
      actions={
        <div className="inline-flex rounded-lg border border-zinc-200 bg-white p-1">
          <button
            type="button"
            onClick={() => {
              setTab("BOOKING");
              setCart({});
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === "BOOKING" ? "bg-zinc-900 text-white" : "text-zinc-600"
            }`}
          >
            Checkout Booking
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("WALKIN");
              setSelectedBooking(null);
              setCart({});
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === "WALKIN" ? "bg-zinc-900 text-white" : "text-zinc-600"
            }`}
          >
            Jual Alat (Walk-In)
          </button>
        </div>
      }
    >
      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {receipt && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-700" />
            <div>
              <p className="text-sm font-bold text-emerald-950">
                Nota Terpadu Terbit — {receipt.code} ({formatRupiah(receipt.amountPaid)} ·{" "}
                {receipt.method})
              </p>
              <p className="text-xs text-emerald-900">
                {receipt.customerName} — {receipt.summary}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak Nota
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 7 Cols: Booking Picker (if BOOKING) + Add-on Inventory Catalog */}
        <div className="space-y-5 lg:col-span-7">
          {tab === "BOOKING" && (
            <div className="rounded-xl border border-zinc-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-zinc-900">1. Pilih Booking Aktif</h2>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari kode / nama..."
                    className="rounded-lg border border-zinc-200 py-1.5 pr-3 pl-8 text-xs outline-none focus:border-zinc-900"
                  />
                </div>
              </div>

              <div className="mt-3 max-h-60 space-y-2 overflow-y-auto">
                {filteredBookings.length === 0 ? (
                  <p className="py-4 text-center text-xs text-zinc-400">
                    Tidak ada booking aktif menunggu pelunasan.
                  </p>
                ) : (
                  filteredBookings.map((b) => {
                    const active = selectedBooking?.id === b.id;
                    const first = b.slots[0];
                    const last = b.slots[b.slots.length - 1];
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setSelectedBooking(b)}
                        className={`flex w-full items-center justify-between rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                          active
                            ? "border-emerald-700 bg-emerald-50/50 ring-1 ring-emerald-700"
                            : "border-zinc-200 hover:border-zinc-400"
                        }`}
                      >
                        <div>
                          <p className="text-xs font-bold text-zinc-900">
                            {b.bookingCode} · {b.customerName}
                          </p>
                          <p className="text-[11px] text-zinc-500">
                            {first?.court.name} · {first?.playDate}{" "}
                            {first && formatHourRange(first.startHour, last.endHour)}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="block text-[10px] font-semibold text-zinc-500">
                            Sisa Tagihan
                          </span>
                          <span className="tabular-nums text-xs font-bold text-zinc-900">
                            {formatRupiah(b.remainingBalance)}
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Inventory Catalog for Racket Rental & Shuttlecock Sales */}
          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-sm font-bold text-zinc-900">
              {tab === "BOOKING"
                ? "2. Tambah Sewa Raket / Beli Shuttlecock Saat Bermain"
                : "Katalog Sewa Raket & Penjualan Shuttlecock"}
            </h2>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {inventory.map((item) => {
                const qty = cart[item.id] ?? 0;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-lg border border-zinc-200 p-3"
                  >
                    <div className="min-w-0 pr-2">
                      <span className="inline-block rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-600">
                        {item.category === "RACKET" ? "SEWA RAKET" : "SHUTTLECOCK"}
                      </span>
                      <p className="mt-1 truncate text-xs font-semibold text-zinc-900">
                        {item.name}
                      </p>
                      <p className="tabular-nums text-[11px] text-zinc-500">
                        {formatRupiah(item.price)} · Stok: {item.availableStock}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        disabled={qty === 0}
                        onClick={() =>
                          setCart((p) => ({ ...p, [item.id]: Math.max(0, (p[item.id] ?? 0) - 1) }))
                        }
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 disabled:opacity-30"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="tabular-nums w-5 text-center text-xs font-bold">{qty}</span>
                      <button
                        type="button"
                        disabled={qty >= item.availableStock}
                        onClick={() =>
                          setCart((p) => ({
                            ...p,
                            [item.id]: Math.min(item.availableStock, (p[item.id] ?? 0) + 1),
                          }))
                        }
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 disabled:opacity-30"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Unified Receipt Checkout Panel */}
        <div className="lg:col-span-5">
          <div className="sticky top-22 rounded-xl border border-zinc-200 bg-white p-5">
            <div className="flex items-center gap-2 border-b border-zinc-100 pb-3">
              <ShoppingBag className="h-4 w-4 text-emerald-700" />
              <h2 className="text-sm font-bold text-zinc-900">Nota Kasir Terpadu</h2>
            </div>

            {tab === "BOOKING" ? (
              selectedBooking ? (
                <div className="mt-4 space-y-3 text-xs">
                  <div className="rounded-lg bg-[#F7F8FA] p-3">
                    <p className="font-bold text-zinc-900">
                      {selectedBooking.bookingCode} — {selectedBooking.customerName}
                    </p>
                    <p className="mt-0.5 text-zinc-500">
                      Sewa Lapangan: {formatRupiah(selectedBooking.courtSubtotal)} · Sudah DP:{" "}
                      {formatRupiah(selectedBooking.paidAmount)}
                    </p>
                  </div>

                  {selectedBooking.addOns.length > 0 && (
                    <div className="space-y-1">
                      <p className="font-semibold text-zinc-500">Add-on Tercatat Sebelumnya:</p>
                      {selectedBooking.addOns.map((a) => (
                        <div key={a.id} className="flex justify-between text-zinc-700">
                          <span>
                            {a.itemName} ×{a.quantity} ({a.rentalStatus})
                          </span>
                          <span className="tabular-nums">{formatRupiah(a.subtotal)}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {cartItems.length > 0 && (
                    <div className="space-y-1 border-t border-zinc-100 pt-2">
                      <p className="font-semibold text-zinc-500">Tambahan Kasir Baru:</p>
                      {cartItems.map((i) => (
                        <div key={i.id} className="flex justify-between text-zinc-900">
                          <span>
                            {i.name} ×{i.qty}
                          </span>
                          <span className="tabular-nums font-medium">
                            {formatRupiah(i.subtotal)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-1 border-t border-zinc-200 pt-3">
                    <div className="flex justify-between text-zinc-600">
                      <span>Sisa Tagihan Booking</span>
                      <span className="tabular-nums">
                        {formatRupiah(selectedBooking.remainingBalance)}
                      </span>
                    </div>
                    <div className="flex justify-between text-zinc-600">
                      <span>Tambahan Baru</span>
                      <span className="tabular-nums">{formatRupiah(cartTotal)}</span>
                    </div>
                    <div className="flex justify-between pt-1.5 text-base font-bold text-zinc-900">
                      <span>Total Dibayar Sekarang</span>
                      <span className="tabular-nums">{formatRupiah(bookingDueTotal)}</span>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 rounded-lg border border-zinc-200 p-2.5 text-xs">
                    <input
                      type="checkbox"
                      checked={returnRackets}
                      onChange={(e) => setReturnRackets(e.target.checked)}
                      className="accent-emerald-700"
                    />
                    <span>Tandai semua raket sewaan sudah dikembalikan (stok kembali)</span>
                  </label>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {(["CASH", "QRIS"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setPaymentMethod(m)}
                        className={`rounded-lg border py-2 text-xs font-semibold ${
                          paymentMethod === m
                            ? "border-emerald-700 bg-emerald-50 text-emerald-900"
                            : "border-zinc-200 text-zinc-600"
                        }`}
                      >
                        Bayar {m === "CASH" ? "Tunai" : "QRIS"}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleBookingSettle}
                    className="w-full rounded-lg bg-zinc-900 py-3 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
                  >
                    {submitting ? "Memproses..." : "Selesaikan & Cetak Nota Terpadu"}
                  </button>
                </div>
              ) : (
                <p className="py-10 text-center text-xs text-zinc-400">
                  Pilih salah satu booking aktif di sebelah kiri untuk memproses pelunasan DP &amp;
                  tagihan tambahan.
                </p>
              )
            ) : (
              <div className="mt-4 space-y-3 text-xs">
                <div>
                  <label className="mb-1 block font-semibold text-zinc-700">Nama Pembeli</label>
                  <input
                    type="text"
                    value={walkInName}
                    onChange={(e) => setWalkInName(e.target.value)}
                    className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-xs"
                  />
                </div>

                {cartItems.length === 0 ? (
                  <p className="py-6 text-center text-zinc-400">
                    Pilih raket atau shuttlecock di sebelah kiri.
                  </p>
                ) : (
                  <div className="space-y-1.5 border-t border-zinc-100 pt-2">
                    {cartItems.map((i) => (
                      <div key={i.id} className="flex justify-between">
                        <span>
                          {i.name} ×{i.qty}
                        </span>
                        <span className="tabular-nums font-semibold">
                          {formatRupiah(i.subtotal)}
                        </span>
                      </div>
                    ))}
                    <div className="flex justify-between border-t border-zinc-200 pt-2 text-base font-bold text-zinc-900">
                      <span>Total</span>
                      <span className="tabular-nums">{formatRupiah(cartTotal)}</span>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  {(["CASH", "QRIS"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPaymentMethod(m)}
                      className={`rounded-lg border py-2 text-xs font-semibold ${
                        paymentMethod === m
                          ? "border-emerald-700 bg-emerald-50 text-emerald-900"
                          : "border-zinc-200 text-zinc-600"
                      }`}
                    >
                      Bayar {m === "CASH" ? "Tunai" : "QRIS"}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={submitting || cartItems.length === 0}
                  onClick={handleWalkInCheckout}
                  className="w-full rounded-lg bg-zinc-900 py-3 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  {submitting ? "Memproses..." : "Proses Transaksi Walk-In"}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}

export default function AdminPosPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F7F8FA]" />}>
      <AdminPosContent />
    </Suspense>
  );
}
