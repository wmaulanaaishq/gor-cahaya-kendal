"use client";

import { useCallback, useEffect, useState } from "react";
import { Save } from "lucide-react";
import { DashboardShell } from "@/shared/components/DashboardShell";

interface PricingRule {
  id?: string;
  label: string;
  dayType: "WEEKDAY" | "WEEKEND";
  startHour: number;
  endHour: number;
  pricePerHour: number;
  isPeak: boolean;
}

interface CourtItem {
  id: string;
  code: string;
  name: string;
  surfaceType: string;
  description: string;
  status: "ACTIVE" | "MAINTENANCE";
  basePrice: number;
  pricingRules: PricingRule[];
}

interface VenueConfig {
  venueName: string;
  dpPercent: number;
  holdMinutes: number;
  rescheduleMinHours: number;
  maxRescheduleCount: number;
  openHour: number;
  closeHour: number;
}

export default function OwnerPricingPage() {
  const [courts, setCourts] = useState<CourtItem[]>([]);
  const [venue, setVenue] = useState<VenueConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/courts");
    const json = await res.json();
    if (json.ok) {
      setCourts(json.data.courts);
      setVenue(json.data.venue);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }

  async function handleSaveCourt(court: CourtItem) {
    setSavingId(court.id);
    const res = await fetch(`/api/courts/${court.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: court.name,
        surfaceType: court.surfaceType,
        status: court.status,
        pricingRules: court.pricingRules.map((r) => ({
          label: r.label,
          dayType: r.dayType,
          startHour: Number(r.startHour),
          endHour: Number(r.endHour),
          pricePerHour: Number(r.pricePerHour),
          isPeak: r.isPeak,
        })),
      }),
    });
    const json = await res.json();
    if (json.ok) notify(`Pengaturan & Dynamic Pricing ${court.name} disimpan.`);
    else notify(json.error ?? "Gagal menyimpan.");
    setSavingId(null);
  }

  async function handleSaveVenue(e: React.FormEvent) {
    e.preventDefault();
    if (!venue) return;
    setSavingId("venue");
    const res = await fetch("/api/courts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        dpPercent: Number(venue.dpPercent),
        holdMinutes: Number(venue.holdMinutes),
        rescheduleMinHours: Number(venue.rescheduleMinHours),
        maxRescheduleCount: Number(venue.maxRescheduleCount),
      }),
    });
    if (res.ok) notify("Aturan operasional GOR diperbarui.");
    setSavingId(null);
  }

  function updateRulePrice(courtId: string, ruleIdx: number, newPrice: number) {
    setCourts((prev) =>
      prev.map((c) => {
        if (c.id !== courtId) return c;
        const rules = [...c.pricingRules];
        rules[ruleIdx] = { ...rules[ruleIdx], pricePerHour: newPrice };
        return { ...c, pricingRules: rules };
      })
    );
  }

  return (
    <DashboardShell
      title="Pengaturan GOR"
      subtitle="Atur 4 lapangan, tarif dinamis (Normal vs Peak Hour), minimal DP, dan kebijakan reschedule."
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

      {loading && courts.length === 0 && (
        <div className="mb-6 rounded-xl border border-zinc-200 bg-white p-10 text-center text-sm text-zinc-500">
          Memuat pengaturan 4 lapangan &amp; tarif dinamis...
        </div>
      )}

      {/* Global Venue Business Rules */}
      {venue && (
        <form
          onSubmit={handleSaveVenue}
          className="mb-6 rounded-xl border border-zinc-200 bg-white p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
            <h2 className="text-sm font-bold text-zinc-900">
              Kebijakan DP, Timer QRIS &amp; Reschedule GOR
            </h2>
            <button
              type="submit"
              disabled={savingId === "venue"}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
            >
              <Save className="h-3.5 w-3.5" />
              Simpan Kebijakan
            </button>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 text-xs sm:grid-cols-4">
            <div>
              <label className="mb-1 block font-semibold text-zinc-600">Minimal DP (%)</label>
              <input
                type="number"
                min={10}
                max={100}
                value={venue.dpPercent}
                onChange={(e) => setVenue({ ...venue, dpPercent: Number(e.target.value) })}
                className="w-full rounded-lg border border-zinc-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-zinc-600">
                Timer Hold QRIS (Menit)
              </label>
              <input
                type="number"
                min={5}
                max={30}
                value={venue.holdMinutes}
                onChange={(e) => setVenue({ ...venue, holdMinutes: Number(e.target.value) })}
                className="w-full rounded-lg border border-zinc-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-zinc-600">
                Batas Reschedule (Jam sebelum main)
              </label>
              <input
                type="number"
                min={1}
                max={72}
                value={venue.rescheduleMinHours}
                onChange={(e) =>
                  setVenue({ ...venue, rescheduleMinHours: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-zinc-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-zinc-600">
                Maks Kuota Reschedule
              </label>
              <input
                type="number"
                min={1}
                max={5}
                value={venue.maxRescheduleCount}
                onChange={(e) =>
                  setVenue({ ...venue, maxRescheduleCount: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-zinc-200 px-3 py-2"
              />
            </div>
          </div>
        </form>
      )}

      {/* 4 Court Pricing Cards */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {courts.map((court) => (
          <div key={court.id} className="rounded-xl border border-zinc-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-zinc-900">{court.name}</h3>
                <p className="text-xs text-zinc-500">
                  {court.code} · {court.surfaceType}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={court.status}
                  onChange={(e) =>
                    setCourts((prev) =>
                      prev.map((c) =>
                        c.id === court.id
                          ? { ...c, status: e.target.value as "ACTIVE" | "MAINTENANCE" }
                          : c
                      )
                    )
                  }
                  className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="ACTIVE">Aktif</option>
                  <option value="MAINTENANCE">Perbaikan (Abu-abu)</option>
                </select>
                <button
                  type="button"
                  disabled={savingId === court.id}
                  onClick={() => handleSaveCourt(court)}
                  className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
                >
                  <Save className="h-3.5 w-3.5" />
                  Simpan
                </button>
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              {court.pricingRules.map((rule, idx) => (
                <div
                  key={`${court.id}-${idx}`}
                  className="flex items-center justify-between gap-3 rounded-lg bg-[#F7F8FA] px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-zinc-800">{rule.label}</p>
                    <p className="tabular-nums text-[11px] text-zinc-500">
                      {rule.dayType} · {String(rule.startHour).padStart(2, "0")}:00 –{" "}
                      {String(rule.endHour).padStart(2, "0")}:00
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-zinc-400">Rp</span>
                    <input
                      type="number"
                      step={5000}
                      min={10000}
                      value={rule.pricePerHour}
                      onChange={(e) => updateRulePrice(court.id, idx, Number(e.target.value))}
                      className="tabular-nums w-24 rounded-md border border-zinc-200 bg-white px-2 py-1 text-right font-semibold"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </DashboardShell>
  );
}
