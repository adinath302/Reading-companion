"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { getAuth } from "@/lib/auth/config";

const AUTH_URL = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";

export type AuthFormState = {
  error: string;
} | null;

function setCookiesFromResponse(
  response: Response,
  cookieStore: Awaited<ReturnType<typeof cookies>>,
) {
  const setCookie = response.headers.get("set-cookie");
  if (!setCookie) return;

  const parts = setCookie.split(/,(?=\s*\w+=)/);
  for (const part of parts) {
    const [nameValue, ...attrParts] = part.split(";");
    const eqIdx = nameValue.indexOf("=");
    if (eqIdx <= 0) continue;

    const cName = nameValue.substring(0, eqIdx).trim();
    const cValue = nameValue.substring(eqIdx + 1).trim();

    const opts: { path: string; httpOnly?: boolean; secure?: boolean; sameSite?: "lax" | "strict" | "none" } = { path: "/" };
    for (const attr of attrParts) {
      const trimmed = attr.trim().toLowerCase();
      if (trimmed === "httponly") opts.httpOnly = true;
      if (trimmed === "secure") opts.secure = true;
      if (trimmed.startsWith("samesite=")) {
        opts.sameSite = trimmed.split("=")[1] as "lax" | "strict" | "none";
      }
    }

    cookieStore.set(cName, cValue, opts);
  }
}

function authRequest(path: string, body: Record<string, string>, cookieHeader: string) {
  const auth = getAuth();
  const url = new URL(path, AUTH_URL);
  const request = new Request(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie: cookieHeader,
      origin: AUTH_URL,
      "x-forwarded-for": "127.0.0.1",
    },
    body: JSON.stringify(body),
  });
  return auth.handler(request);
}

export async function signUpAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!name) return { error: "Name is required" };
  if (!email || !email.includes("@")) return { error: "Please enter a valid email" };
  if (password.length < 8) return { error: "Password must be at least 8 characters" };

  const cookieStore = await cookies();
  const response = await authRequest("/api/auth/sign-up/email", { name, email, password }, cookieStore.toString());

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    return { error: data?.error?.message ?? data?.message ?? "Could not create account" };
  }

  setCookiesFromResponse(response, cookieStore);
  redirect("/library");
}

export async function signInAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !email.includes("@")) return { error: "Please enter a valid email" };
  if (!password) return { error: "Password is required" };

  const cookieStore = await cookies();
  const response = await authRequest("/api/auth/sign-in/email", { email, password }, cookieStore.toString());

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    return { error: data?.error?.message ?? data?.message ?? "Invalid email or password" };
  }

  setCookiesFromResponse(response, cookieStore);
  redirect("/library");
}
