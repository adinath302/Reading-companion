import "server-only";

import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "@/generated/prisma/client";
import { dbEnv, isProduction } from "@/lib/env";

/**
 * Prisma client singleton.
 *
 * Prisma 7 requires an explicit driver adapter. `@prisma/adapter-pg` is used
 * rather than the Neon-specific adapter so the same code runs against Neon,
 * Supabase, or a local Postgres — only `DATABASE_URL` changes.
 *
 * The instance is cached on `globalThis` in development because Next's dev
 * server re-evaluates modules on every edit, and a fresh pool per reload
 * exhausts the database's connection limit within a few minutes.
 */

function createClient(): PrismaClient {
  const adapter = new PrismaPg({
    connectionString: dbEnv().DATABASE_URL,
    // Serverless invocations are short-lived; a small pool avoids exhausting
    // Neon's connection budget across concurrent lambdas.
    max: isProduction() ? 5 : 10,
  });

  return new PrismaClient({
    adapter,
    log: isProduction() ? ["error"] : ["error", "warn"],
  });
}

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma: PrismaClient =
  globalForPrisma.prisma ?? (globalForPrisma.prisma = createClient());

export type { PrismaClient };
