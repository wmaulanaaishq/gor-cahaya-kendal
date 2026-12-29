import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  walInitialized?: boolean;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export async function ensureSqlitePragmas() {
  if (globalForPrisma.walInitialized) return;
  if (!process.env.DATABASE_URL?.startsWith("file:")) {
    globalForPrisma.walInitialized = true;
    return;
  }
  try {
    await prisma.$queryRawUnsafe("PRAGMA journal_mode = WAL;");
    await prisma.$queryRawUnsafe("PRAGMA busy_timeout = 5000;");
    globalForPrisma.walInitialized = true;
  } catch {
    globalForPrisma.walInitialized = true;
  }
}
