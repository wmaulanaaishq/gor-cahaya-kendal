"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BarChart3,
  CalendarDays,
  LogOut,
  Menu,
  Package,
  Receipt,
  Settings2,
  ShoppingCart,
  Tag,
  Users,
  X,
  ArrowLeft,
} from "lucide-react";
import type { ClientUser } from "@/shared/components/Navbar";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  ownerOnly?: boolean;
}

const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Jadwal & Walk-In", icon: CalendarDays },
  { href: "/admin/pos", label: "POS Kasir Satu Pintu", icon: ShoppingCart },
  { href: "/admin/inventory", label: "Stok Raket & Kock", icon: Package },
  { href: "/admin/finance", label: "Kas & Pengeluaran", icon: Receipt },
];

const OWNER_NAV: NavItem[] = [
  { href: "/owner", label: "Laba/Rugi & Okupansi", icon: BarChart3, ownerOnly: true },
  { href: "/owner/pricing", label: "Lapangan & Tarif Dinamis", icon: Settings2, ownerOnly: true },
  { href: "/owner/customers", label: "Pelanggan & Member", icon: Users, ownerOnly: true },
  { href: "/owner/promos", label: "Voucher & Log WA", icon: Tag, ownerOnly: true },
];

export function DashboardShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<ClientUser | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((res) => {
        if (res.ok) setUser(res.data.user);
      })
      .catch(() => {});
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const renderLinks = (items: NavItem[]) =>
    items.map((item) => {
      const Icon = item.icon;
      const active = pathname === item.href;
      return (
        <Link
          key={item.href}
          href={item.href}
          onClick={() => setMobileOpen(false)}
          className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
            active
              ? "bg-zinc-900 text-white"
              : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
          }`}
        >
          <Icon className="h-4 w-4 shrink-0" />
          <span>{item.label}</span>
        </Link>
      );
    });

  return (
    <div className="flex min-h-screen bg-[#F7F8FA]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-zinc-200 bg-white lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-zinc-200 px-5">
          <img
            src="/images/logo-gor.png"
            alt="Logo GOR Cahaya Kendal"
            className="h-9 w-9 rounded-full object-cover ring-1 ring-zinc-200"
          />
          <div className="leading-tight">
            <p className="text-sm font-bold text-zinc-900">GOR Cahaya Kendal</p>
            <p className="text-[11px] text-zinc-500">
              {user?.role === "OWNER" ? "Panel Pemilik (Owner)" : "Operasional & Kasir"}
            </p>
          </div>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
          <div>
            <p className="mb-2 px-3 text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
              Operasional Kasir
            </p>
            <nav className="space-y-1">{renderLinks(ADMIN_NAV)}</nav>
          </div>

          {user?.role === "OWNER" && (
            <div>
              <p className="mb-2 px-3 text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
                Manajerial Owner
              </p>
              <nav className="space-y-1">{renderLinks(OWNER_NAV)}</nav>
            </div>
          )}
        </div>

        <div className="border-t border-zinc-200 p-3 space-y-1">
          <Link
            href="/"
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Lihat Halaman Publik
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar ({user?.name ?? "Akun"})
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/30"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative flex w-64 flex-col bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-zinc-200 px-4">
              <div className="flex items-center gap-2">
                <img
                  src="/images/logo-gor.png"
                  alt="Logo GOR Cahaya Kendal"
                  className="h-8 w-8 rounded-full object-cover ring-1 ring-zinc-200"
                />
                <span className="text-sm font-bold text-zinc-900">GOR Cahaya Kendal</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 space-y-5 overflow-y-auto p-3">
              <nav className="space-y-1">{renderLinks(ADMIN_NAV)}</nav>
              {user?.role === "OWNER" && (
                <div>
                  <p className="mb-2 px-3 text-[11px] font-semibold text-zinc-400 uppercase">
                    Manajerial Owner
                  </p>
                  <nav className="space-y-1">{renderLinks(OWNER_NAV)}</nav>
                </div>
              )}
            </div>
            <div className="border-t border-zinc-200 p-3 space-y-1">
              <Link
                href="/"
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-zinc-600"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Halaman Publik
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-red-600"
              >
                <LogOut className="h-3.5 w-3.5" /> Keluar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-zinc-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-zinc-200 p-2 text-zinc-600 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-base font-bold text-zinc-900 sm:text-lg">{title}</h1>
              {subtitle && (
                <p className="hidden text-xs text-zinc-500 sm:block">{subtitle}</p>
              )}
            </div>
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
