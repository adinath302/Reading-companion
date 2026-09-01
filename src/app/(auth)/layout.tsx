import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Sign In — Reading Companion",
  description: "Sign in to your reading companion account",
};

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 dark:bg-zinc-950">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <Link href="/" className="text-2xl font-semibold tracking-tight">
            Reading Companion
          </Link>
          <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
            Your voice-first reading tutor
          </p>
        </div>
        {children}
      </div>
    </div>
  );
}
