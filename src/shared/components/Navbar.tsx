"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  CalendarCheck,
  LayoutDashboard,
  LogOut,
  ShoppingBag,
  Store,
  User,
} from "lucide-react";

export interface ClientUser {
  userId: string;
  name: string;
  email: string;
  phone: string;
  role: "CUSTOMER" | "ADMIN" | "OWNER";
}

interface NavbarProps {
  cartCount?: number;
  onCartClick?: () => void;
}

export function Navbar({ cartCount = 0, onCartClick }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<ClientUser | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((res) => {
        if (res.ok) setUser(res.data.user);
      })
      .catch(() => {});
  }, [pathname]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setMenuOpen(false);
    router.push("/");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        {/* Brand + Left Nav (AYO-style restraint) */}
        <div className="flex items-center gap-7">
          <Link href="/" className="flex items-center gap-2.5">
            <img
              src="/images/logo-gor.png"
              alt="Logo GOR Cahaya Kendal"
              className="h-9 w-9 rounded-full object-cover ring-1 ring-zinc-200"
            />
            <div className="leading-tight">
              <span className="block text-sm font-bold tracking-tight text-zinc-900">
                GOR Cahaya Kendal
              </span>
              <span className="block text-[11px] font-medium text-zinc-500">
                Badminton · 4 Lapangan
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 md:flex">
            <Link
              href="/#pilih-lapangan"
              className={`text-sm font-medium transition-colors ${
                pathname === "/"
                  ? "text-zinc-900"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              Booking Lapangan
            </Link>
            <Link
              href="/my-bookings"
              className={`text-sm font-medium transition-colors ${
                pathname === "/my-bookings"
                  ? "text-emerald-700"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              Jadwal Saya
            </Link>
            {(user?.role === "ADMIN" || user?.role === "OWNER") && (
              <Link
                href="/admin"
                className={`flex items-center gap-1.5 text-sm font-medium transition-colors ${
                  pathname.startsWith("/admin")
                    ? "text-emerald-700"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                <Store className="h-4 w-4" />
                Kasir & POS
              </Link>
            )}
            {user?.role === "OWNER" && (
              <Link
                href="/owner"
                className={`flex items-center gap-1.5 text-sm font-medium transition-colors ${
                  pathname.startsWith("/owner")
                    ? "text-emerald-700"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                <LayoutDashboard className="h-4 w-4" />
                Dashboard Owner
              </Link>
            )}
          </nav>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-3">
          {onCartClick && (
            <button
              type="button"
              onClick={onCartClick}
              aria-label="Keranjang jadwal dipilih"
              className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-700 transition-colors hover:bg-zinc-50"
            >
              <ShoppingBag className="h-4 w-4" />
              {cartCount > 0 && (
                <span className="tabular-nums absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-700 px-1 text-[11px] font-semibold text-white">
                  {cartCount}
                </span>
              )}
            </button>
          )}

          {user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                className="flex items-center gap-2 rounded-full border border-zinc-200 bg-white py-1.5 pr-3 pl-2 text-sm font-medium text-zinc-800 transition-colors hover:bg-zinc-50"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-zinc-900 text-xs font-semibold text-white">
                  {user.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden max-w-[120px] truncate sm:inline">
                  {user.name}
                </span>
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-lg">
                  <div className="border-b border-zinc-100 px-3 py-2">
                    <p className="truncate text-sm font-semibold text-zinc-900">
                      {user.name}
                    </p>
                    <p className="truncate text-xs text-zinc-500">
                      {user.role === "OWNER"
                        ? "Pemilik GOR (Owner)"
                        : user.role === "ADMIN"
                          ? "Admin / Kasir GOR"
                          : "Pelanggan"}
                    </p>
                  </div>
                  <Link
                    href="/my-bookings"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
                  >
                    <CalendarCheck className="h-4 w-4 text-zinc-400" />
                    Riwayat Booking
                  </Link>
                  {(user.role === "ADMIN" || user.role === "OWNER") && (
                    <Link
                      href="/admin"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
                    >
                      <Store className="h-4 w-4 text-zinc-400" />
                      Panel Admin & POS
                    </Link>
                  )}
                  {user.role === "OWNER" && (
                    <Link
                      href="/owner"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
                    >
                      <LayoutDashboard className="h-4 w-4 text-zinc-400" />
                      Dashboard Owner
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50"
                  >
                    <LogOut className="h-4 w-4" />
                    Keluar
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-800"
            >
              <User className="h-3.5 w-3.5" />
              Masuk
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
