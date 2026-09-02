import "server-only";

import { prismaAdapter } from "@better-auth/prisma-adapter";
import { betterAuth } from "better-auth/minimal";
import { nextCookies } from "better-auth/next-js";

import { prisma } from "@/lib/db/prisma";
import { authEnv, dbEnv } from "@/lib/env";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let cached: any;

export function getAuth() {
  if (cached) return cached;

  const { BETTER_AUTH_SECRET, BETTER_AUTH_URL } = authEnv();
  const { DATABASE_URL } = dbEnv();

  // Detect provider from DATABASE_URL: "file:" means SQLite, otherwise PostgreSQL
  const provider = DATABASE_URL.startsWith("file:") ? "sqlite" : "postgresql";

  cached = betterAuth({
    baseURL: BETTER_AUTH_URL,
    secret: BETTER_AUTH_SECRET,
    database: prismaAdapter(prisma, {
      provider,
      usePlural: false,
    }),
    plugins: [nextCookies()],
    session: {
      expiresIn: 60 * 60 * 24 * 30, // 30 days
      updateAge: 60 * 60 * 24, // 1 day
    },
    user: {
      additionalFields: {
        name: {
          type: "string",
          required: true,
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      autoSignIn: true,
    },
  });

  return cached;
}
