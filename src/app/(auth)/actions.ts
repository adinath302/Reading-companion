"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { getAuth } from "@/lib/auth/config";

export type AuthFormState = {
  error: string;
} | null;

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

  const auth = getAuth();
  const cookieStore = await cookies();

  const request = new Request("http://localhost/api/auth/sign-up/email", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie: cookieStore.toString(),
    },
    body: JSON.stringify({ name, email, password }),
  });

  const response = await auth.handler(request);
  const data = await response.json();

  if (!response.ok || data?.error) {
    return { error: data?.error?.message ?? data?.message ?? "Could not create account" };
  }

  // Set session cookies from the auth response
  const setCookie = response.headers.get("set-cookie");
  if (setCookie) {
    const cookieParts = setCookie.split(",");
    for (const part of cookieParts) {
      const [nameVal] = part.split(";");
      const [cookieName, ...valueParts] = nameVal.trim().split("=");
      cookieStore.set(cookieName, valueParts.join("="), { path: "/" });
    }
  }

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

  const auth = getAuth();
  const cookieStore = await cookies();

  const request = new Request("http://localhost/api/auth/sign-in/email", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie: cookieStore.toString(),
    },
    body: JSON.stringify({ email, password }),
  });

  const response = await auth.handler(request);
  const data = await response.json();

  if (!response.ok || data?.error) {
    return { error: data?.error?.message ?? data?.message ?? "Invalid email or password" };
  }

  // Set session cookies from the auth response
  const setCookie = response.headers.get("set-cookie");
  if (setCookie) {
    const cookieParts = setCookie.split(",");
    for (const part of cookieParts) {
      const [nameVal] = part.split(";");
      const [cookieName, ...valueParts] = nameVal.trim().split("=");
      cookieStore.set(cookieName, valueParts.join("="), { path: "/" });
    }
  }

  redirect("/library");
}
