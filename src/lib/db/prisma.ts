import "server-only";

import { PrismaLibSql } from "@prisma/adapter-libsql";

import { PrismaClient } from "@/generated/prisma/client";
import { dbEnv, isProduction } from "@/lib/env";

/**
 * Prisma client singleton.
 *
 * Uses @prisma/adapter-libsql for SQLite in local dev.
 * For production PostgreSQL, switch to @prisma/adapter-pg.
 */

function createClient_(): PrismaClient {
  const adapter = new PrismaLibSql({ url: dbEnv().DATABASE_URL });

  return new PrismaClient({
    adapter,
    log: isProduction() ? ["error"] : ["error", "warn"],
  });
}

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma: PrismaClient =
  globalForPrisma.prisma ?? (globalForPrisma.prisma = createClient_());

export type { PrismaClient };
