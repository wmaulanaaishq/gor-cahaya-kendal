import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma, ensureSqlitePragmas } from "@/shared/db/prisma";
import { AppError } from "@/shared/utils/api-response";
import type { SessionPayload, UserRole } from "@/modules/auth/session";

export const loginSchema = z.object({
  email: z.string().email("Format email tidak valid"),
  password: z.string().min(6, "Password minimal 6 karakter"),
});

export const registerSchema = z.object({
  name: z.string().min(2, "Nama minimal 2 karakter").max(80),
  email: z.string().email("Format email tidak valid"),
  phone: z.string().min(9, "Nomor WhatsApp minimal 9 digit").max(20),
  password: z.string().min(6, "Password minimal 6 karakter"),
});

export async function loginUser(input: z.infer<typeof loginSchema>): Promise<SessionPayload> {
  await ensureSqlitePragmas();
  const normalizedEmail = input.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (!user) {
    throw new AppError("Email atau password salah.", 401, "INVALID_CREDENTIALS");
  }
  const valid = await bcrypt.compare(input.password, user.passwordHash);
  if (!valid) {
    throw new AppError("Email atau password salah.", 401, "INVALID_CREDENTIALS");
  }
  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role as UserRole,
  };
}

export async function registerCustomer(input: z.infer<typeof registerSchema>): Promise<SessionPayload> {
  await ensureSqlitePragmas();
  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw new AppError("Email sudah terdaftar. Silakan masuk.", 409, "EMAIL_EXISTS");
  }
  const passwordHash = await bcrypt.hash(input.password, 10);
  const created = await prisma.user.create({
    data: {
      name: input.name.trim(),
      email: normalizedEmail,
      phone: input.phone.trim(),
      passwordHash,
      role: "CUSTOMER",
    },
  });
  return {
    userId: created.id,
    name: created.name,
    email: created.email,
    phone: created.phone,
    role: created.role as UserRole,
  };
}
