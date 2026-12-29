import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class AppError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 400, code = "BAD_REQUEST") {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function ok<T>(data: T, status = 200) {
  return NextResponse.json({ ok: true, data }, { status });
}

export function fail(err: unknown) {
  if (err instanceof AppError) {
    return NextResponse.json(
      { ok: false, error: err.message, code: err.code },
      { status: err.statusCode }
    );
  }
  if (err instanceof ZodError) {
    const first = err.errors[0];
    return NextResponse.json(
      {
        ok: false,
        error: first ? `${first.path.join(".")}: ${first.message}` : "Data tidak valid",
        code: "VALIDATION_ERROR",
      },
      { status: 400 }
    );
  }
  const message = err instanceof Error ? err.message : "Terjadi kesalahan pada server";
  // Handle Prisma unique constraint conflict cleanly
  if (typeof err === "object" && err !== null && "code" in err && (err as { code?: string }).code === "P2002") {
    return NextResponse.json(
      {
        ok: false,
        error: "Slot lapangan baru saja diambil oleh pengguna lain. Silakan pilih slot lain.",
        code: "SLOT_CONFLICT",
      },
      { status: 409 }
    );
  }
  return NextResponse.json({ ok: false, error: message, code: "INTERNAL_ERROR" }, { status: 500 });
}
