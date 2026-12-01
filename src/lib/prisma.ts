import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function withConnectionLimit(url: string | undefined): string | undefined {
  if (!url) return url;
  const separator = url.includes("?") ? "&" : "?";
  // Prisma's default pool size scales with the host's reported CPU count, which on
  // Render is the physical host's core count, not the 1 vCPU the Standard plan is
  // actually billed for. Each pooled connection adds client-side buffer overhead,
  // so keep the cap modest even with the Standard plan's larger 2048MB budget.
  return `${url}${separator}connection_limit=5`;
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
