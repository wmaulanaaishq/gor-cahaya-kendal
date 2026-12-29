import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  walInitialized?: boolean;
};

function buildDatabaseUrl(): string | undefined {
  const raw = process.env.DATABASE_URL;
  if (!raw || raw.startsWith("file:")) return raw;

  try {
    const url = new URL(raw);
    const isSupabasePooler = url.hostname.endsWith(".pooler.supabase.com");

    // On Vercel serverless, automatically use Supabase Transaction Pooler (port 6543 + PgBouncer)
    // to prevent MaxClientsInSessionMode errors on Free/Nano tier.
    if (process.env.VERCEL && isSupabasePooler && url.port === "5432") {
      url.port = "6543";
      url.searchParams.set("pgbouncer", "true");
      url.searchParams.set("connection_limit", "3");
    } else if (url.port === "6543") {
      url.searchParams.set("pgbouncer", "true");
    }

    if (!url.searchParams.has("sslmode")) {
      url.searchParams.set("sslmode", "require");
    }
    if (!url.searchParams.has("connect_timeout")) {
      url.searchParams.set("connect_timeout", "15");
    }
    if (!url.searchParams.has("pool_timeout")) {
      url.searchParams.set("pool_timeout", "20");
    }
    if (process.env.VERCEL && !url.searchParams.has("connection_limit")) {
      url.searchParams.set("connection_limit", "3");
    }
    return url.toString();
  } catch {
    return raw;
  }
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasources: process.env.DATABASE_URL
      ? { db: { url: buildDatabaseUrl() } }
      : undefined,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

globalForPrisma.prisma = prisma;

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
