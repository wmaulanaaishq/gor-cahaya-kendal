"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ArrowLeft, Lock, Mail } from "lucide-react";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = searchParams.get("redirect");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submitLogin(targetEmail: string, targetPassword: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail, password: targetPassword }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Gagal masuk");
        setLoading(false);
        return;
      }
      const role = json.data.user.role;
      if (redirect) {
        router.push(redirect);
      } else if (role === "OWNER") {
        router.push("/owner");
      } else if (role === "ADMIN") {
        router.push("/admin");
      } else {
        router.push("/");
      }
      router.refresh();
    } catch {
      setError("Koneksi ke server gagal.");
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F8FA] px-4 py-10">
      <div className="w-full max-w-md">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 hover:text-zinc-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Jadwal GOR
        </Link>

        <div className="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8">
          <div className="mb-6">
            <img
              src="/images/logo-gor.png"
              alt="Logo GOR Cahaya Kendal"
              className="mb-3 h-12 w-12 rounded-full object-cover ring-1 ring-zinc-200"
            />
            <h1 className="text-xl font-bold tracking-tight text-zinc-900">
              Masuk ke GOR Cahaya Kendal
            </h1>
            <p className="mt-1 text-sm text-zinc-500">
              Kelola booking, jadwal reschedule, kasir POS, atau laporan keuangan.
            </p>
          </div>

          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitLogin(email, password);
            }}
            className="space-y-4"
          >
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                  className="w-full rounded-lg border border-zinc-200 py-2.5 pr-3 pl-9 text-sm outline-none focus:border-zinc-900"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-zinc-200 py-2.5 pr-3 pl-9 text-sm outline-none focus:border-zinc-900"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-zinc-900 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-50"
            >
              {loading ? "Memproses..." : "Masuk"}
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-zinc-500">
            Belum punya akun pelanggan?{" "}
            <Link href="/register" className="font-semibold text-emerald-700 hover:underline">
              Daftar Sekarang
            </Link>
          </p>

          {/* Demo Role Quick Login for QA / Mitra / Capstone Demo */}
          <div className="mt-6 border-t border-zinc-100 pt-5">
            <p className="mb-2.5 text-xs font-semibold tracking-wide text-zinc-400 uppercase">
              Akses Cepat Uji Coba (Demo Role)
            </p>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => submitLogin("pelanggan@gor.test", "password123")}
                className="rounded-lg border border-zinc-200 px-2.5 py-2 text-xs font-medium text-zinc-700 hover:border-zinc-900 hover:bg-zinc-50"
              >
                Pelanggan
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => submitLogin("kasir@gor.test", "password123")}
                className="rounded-lg border border-zinc-200 px-2.5 py-2 text-xs font-medium text-zinc-700 hover:border-zinc-900 hover:bg-zinc-50"
              >
                Admin / Kasir
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => submitLogin("owner@gor.test", "password123")}
                className="rounded-lg border border-zinc-200 px-2.5 py-2 text-xs font-medium text-zinc-700 hover:border-zinc-900 hover:bg-zinc-50"
              >
                Owner GOR
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F7F8FA]" />}>
      <LoginFormContent />
    </Suspense>
  );
}
