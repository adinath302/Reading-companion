import "server-only";

import { cookies } from "next/headers";

import { getAuth } from "./config";

/**
 * Get the current authenticated session.
 * Returns null if not authenticated.
 */
export async function getSession() {
  const auth = getAuth();
  if (!auth) return null;

  const cookieStore = await cookies();

  // Build a fake request so better-auth can parse the session cookie
  const url = new URL("/api/auth/get-session", process.env.APP_URL ?? "http://localhost:3000");
  const cookieHeader = cookieStore
    .getAll()
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");

  const headers = new Headers();
  if (cookieHeader) headers.set("cookie", cookieHeader);

  const request = new Request(url, { headers });
  const response = await auth.handler(request);
  const data = await response.json().catch(() => null);

  if (!data?.session) return null;

  return {
    session: data.session,
    user: data.user,
  } as {
    session: { id: string; userId: string; expiresAt: Date };
    user: { id: string; name: string; email: string; image?: string | null };
  };
}
