import "dotenv/config";
import { defineConfig } from "prisma/config";

/**
 * Prisma CLI configuration.
 *
 * `DIRECT_URL` is preferred for schema work: Neon's pooled endpoint cannot
 * run the advisory locks and DDL that migrations need. At runtime the client
 * still uses the pooled `DATABASE_URL` (see `src/lib/db/prisma.ts`).
 */
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: process.env["DIRECT_URL"] || process.env["DATABASE_URL"],
  },
});
