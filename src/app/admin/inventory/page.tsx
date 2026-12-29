"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Plus, RotateCcw } from "lucide-react";
import { DashboardShell } from "@/shared/components/DashboardShell";
import { formatRupiah } from "@/shared/utils/format";

interface InvItem {
  id: string;
  sku: string;
  name: string;
  category: "RACKET" | "SHUTTLECOCK";
  unit: string;
  price: number;
  totalStock: number;
  availableStock: number;
}

interface BookingRental {
  id: string;
  itemName: string;
  quantity: number;
  rentalStatus: "BORROWED" | "RETURNED";
  booking: { bookingCode: string; customerName: string; customerPhone: string };
}

interface PosRental {
  id: string;
  itemName: string;
  quantity: number;
  rentalStatus: "BORROWED" | "RETURNED";
  posSale: { receiptCode: string; customerName: string };
}

export default function AdminInventoryPage() {
  const [items, setItems] = useState<InvItem[]>([]);
  const [bookingRentals, setBookingRentals] = useState<BookingRental[]>([]);
  const [posRentals, setPosRentals] = useState<PosRental[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  // Add new item form
  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<"RACKET" | "SHUTTLECOCK">("SHUTTLECOCK");
  const [unit, setUnit] = useState("slop");
  const [price, setPrice] = useState(95000);
  const [totalStock, setTotalStock] = useState(20);

  const loadData = useCallback(async () => {
    const [iRes, rRes] = await Promise.all([
      fetch("/api/inventory"),
      fetch("/api/pos/rentals"),
    ]);
    const [iJson, rJson] = await Promise.all([iRes.json(), rRes.json()]);
    if (iJson.ok) setItems(iJson.data.items);
    if (rJson.ok) {
      setBookingRentals(rJson.data.bookingRentals);
      setPosRentals(rJson.data.posRentals);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }

  async function handleReturn(id: string, source: "BOOKING" | "POS") {
    const res = await fetch(`/api/pos/rentals/${id}/return`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source }),
    });
    const json = await res.json();
    if (json.ok) {
      notify("Raket ditandai sudah dikembalikan & stok tersedia bertambah!");
      loadData();
    } else {
      notify(json.error ?? "Gagal memperbarui status raket.");
    }
  }

  async function handleQuickRestock(item: InvItem, delta: number) {
    const res = await fetch(`/api/inventory/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        totalStock: Math.max(0, item.totalStock + delta),
        availableStock: Math.max(0, item.availableStock + delta),
      }),
    });
    if (res.ok) {
      notify(`Stok ${item.name} diperbarui.`);
      loadData();
    }
  }

  async function handleCreateItem(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/inventory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sku, name, category, unit, price, totalStock }),
    });
    const json = await res.json();
    if (json.ok) {
      notify(`Item ${name} berhasil ditambahkan.`);
      setSku("");
      setName("");
      loadData();
    } else {
      notify(json.error ?? "Gagal menambah item.");
    }
  }

  return (
    <DashboardShell
      title="Kasir POS & Stok Alat"
      subtitle="Kontrol stok shuttlecock dan pelacakan status peminjaman raket (Dipinjam / Dikembalikan)."
      tabs={[
        { href: "/admin/pos", label: "POS Kasir" },
        { href: "/admin/inventory", label: "Stok & Pengembalian Raket" },
      ]}
    >
      {toast && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          {toast}
        </div>
      )}

      {/* Racket Rental Tracker (Modul 4) */}
      <section className="rounded-xl border border-zinc-200 bg-white">
        <div className="border-b border-zinc-200 px-5 py-3.5">
          <h2 className="text-sm font-bold text-zinc-900">
            Pelacakan Peminjaman Raket (Dipinjam vs Sudah Dikembalikan)
          </h2>
        </div>
        <div className="divide-y divide-zinc-100">
          {bookingRentals.length === 0 && posRentals.length === 0 ? (
            <p className="p-6 text-center text-xs text-zinc-400">
              Belum ada riwayat peminjaman raket.
            </p>
          ) : (
            <>
              {bookingRentals.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
                >
                  <div>
                    <p className="text-xs font-bold text-zinc-900">
                      {r.itemName} × {r.quantity}{" "}
                      <span className="font-normal text-zinc-500">
                        ({r.booking.bookingCode} · {r.booking.customerName})
                      </span>
                    </p>
                    <p className="text-[11px] text-zinc-500">{r.booking.customerPhone}</p>
                  </div>
                  {r.rentalStatus === "BORROWED" ? (
                    <button
                      type="button"
                      onClick={() => handleReturn(r.id, "BOOKING")}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Tandai Dikembalikan
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Sudah Dikembalikan
                    </span>
                  )}
                </div>
              ))}
              {posRentals.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
                >
                  <div>
                    <p className="text-xs font-bold text-zinc-900">
                      {r.itemName} × {r.quantity}{" "}
                      <span className="font-normal text-zinc-500">
                        ({r.posSale.receiptCode} · {r.posSale.customerName})
                      </span>
                    </p>
                  </div>
                  {r.rentalStatus === "BORROWED" ? (
                    <button
                      type="button"
                      onClick={() => handleReturn(r.id, "POS")}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Tandai Dikembalikan
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Sudah Dikembalikan
                    </span>
                  )}
                </div>
              ))}
            </>
          )}
        </div>
      </section>

      {/* Inventory Stock Table + Add New Item */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-zinc-200 bg-white lg:col-span-8">
          <div className="border-b border-zinc-200 px-5 py-3.5">
            <h2 className="text-sm font-bold text-zinc-900">Daftar Stok Alat Olahraga</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-[#F7F8FA] text-zinc-600">
                  <th className="px-4 py-2.5 font-semibold">Item</th>
                  <th className="px-4 py-2.5 font-semibold">Kategori</th>
                  <th className="px-4 py-2.5 font-semibold">Tarif / Harga</th>
                  <th className="px-4 py-2.5 font-semibold">Tersedia / Total</th>
                  <th className="px-4 py-2.5 font-semibold">Restock Cepat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-zinc-900">{item.name}</p>
                      <p className="text-[11px] text-zinc-400">{item.sku}</p>
                    </td>
                    <td className="px-4 py-3">{item.category}</td>
                    <td className="tabular-nums px-4 py-3 font-semibold">
                      {formatRupiah(item.price)} / {item.unit}
                    </td>
                    <td className="tabular-nums px-4 py-3 font-bold text-zinc-900">
                      {item.availableStock} / {item.totalStock}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleQuickRestock(item, 5)}
                          className="rounded border border-zinc-200 px-2 py-1 text-[11px] font-semibold hover:bg-zinc-50"
                        >
                          +5
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickRestock(item, 10)}
                          className="rounded border border-zinc-200 px-2 py-1 text-[11px] font-semibold hover:bg-zinc-50"
                        >
                          +10
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5 lg:col-span-4">
          <h2 className="text-sm font-bold text-zinc-900">Tambah Item Baru</h2>
          <form onSubmit={handleCreateItem} className="mt-4 space-y-3 text-xs">
            <input
              type="text"
              required
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              placeholder="Kode SKU (mis. KCK-SLP-03)"
              className="w-full rounded-lg border border-zinc-200 px-3 py-2"
            />
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama Raket / Shuttlecock"
              className="w-full rounded-lg border border-zinc-200 px-3 py-2"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as "RACKET" | "SHUTTLECOCK")}
                className="rounded-lg border border-zinc-200 px-2.5 py-2"
              >
                <option value="SHUTTLECOCK">Shuttlecock</option>
                <option value="RACKET">Sewa Raket</option>
              </select>
              <input
                type="text"
                required
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="Satuan (slop/biji)"
                className="rounded-lg border border-zinc-200 px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                required
                min={1000}
                value={price}
                onChange={(e) => setPrice(Number(e.target.value))}
                placeholder="Harga (Rp)"
                className="rounded-lg border border-zinc-200 px-3 py-2"
              />
              <input
                type="number"
                required
                min={0}
                value={totalStock}
                onChange={(e) => setTotalStock(Number(e.target.value))}
                placeholder="Stok Awal"
                className="rounded-lg border border-zinc-200 px-3 py-2"
              />
            </div>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-zinc-900 py-2.5 font-semibold text-white hover:bg-zinc-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Simpan Item
            </button>
          </form>
        </div>
      </div>
    </DashboardShell>
  );
}
