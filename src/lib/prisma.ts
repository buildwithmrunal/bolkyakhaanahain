import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function withConnectionLimit(url: string | undefined): string | undefined {
  if (!url) return url;
  const separator = url.includes("?") ? "&" : "?";
  // Prisma's default pool size scales with the host's reported CPU count, which on
  // Render's free plan is the physical host's core count, not the 0.1 CPU it's actually
  // billed for. Each pooled connection adds client-side buffer overhead on a 512MB box.
  return `${url}${separator}connection_limit=3`;
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
    datasources: {
      db: { url: withConnectionLimit(process.env.DATABASE_URL) },
    },
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

export default prisma;
