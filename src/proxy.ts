import { type NextRequest, NextResponse } from "next/server";

/**
 * Proxy that checks for an authenticated session.
 *
 * Better Auth uses cookie-based sessions. The proxy checks for the
 * session cookie and redirects unauthenticated users to the sign-in page.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Public paths that don't require authentication
  const publicPaths = ["/api/auth", "/sign-in", "/sign-up", "/"];

  const isPublic = publicPaths.some(
    (p) => pathname === p || pathname.startsWith(p + "/"),
  );

  // Check for session cookie (better-auth uses "session" cookie by default)
  const sessionCookie = request.cookies.get("session");

  if (!isPublic && !sessionCookie) {
    const signInUrl = new URL("/sign-in", request.url);
    signInUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(signInUrl);
  }

  // Redirect authenticated users away from auth pages
  if (
    sessionCookie &&
    (pathname === "/sign-in" || pathname === "/sign-up")
  ) {
    return NextResponse.redirect(new URL("/library", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest\\.json|sw\\.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
