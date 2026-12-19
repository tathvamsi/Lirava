import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/token";
import { REDIRECT_HINT_COOKIE, setAppRedirectHint } from "@/lib/auth/redirect-hint";

/** Pages that need a signed-in user. */
const PROTECTED_PAGES = ["/vakil", "/new", "/matters", "/calendar", "/artifacts", "/knowledge", "/notes", "/settings", "/connections"];
/** API routes that need a signed-in user (each also checks the session itself, with the database). */
const PROTECTED_API = ["/api/conversations", "/api/vakils", "/api/events", "/api/files", "/api/documents", "/api/preferences", "/api/memories", "/api/knowledge-bases", "/api/notes", "/api/automations", "/api/integrations", "/api/auth/profile", "/api/auth/password", "/api/legal", "/api/artifacts", "/api/agent", "/api/backend"];
const AUTH_PAGES = ["/login", "/signup"];
const under = (pathname: string, prefixes: string[]) => prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

/**
 * Optimistic first check: verifies the session token's signature and expiry from the cookie.
 * Pages and route handlers still perform their own database-backed check, which is what
 * makes a logged-out or revoked session stop working. This is for redirects and early 401s.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const secret = process.env.SESSION_SECRET ?? "";
  const session = token && secret ? await verifySessionToken(token, secret) : null;

  let response: NextResponse;

  if (!session && under(pathname, PROTECTED_API)) {
    response = NextResponse.json({ error: "Sign in required." }, { status: 401 });
  } else if (!session && pathname === "/") {
    response = NextResponse.redirect(new URL("/login", request.url));
  } else if (!session && under(pathname, PROTECTED_PAGES)) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", pathname);
    response = NextResponse.redirect(url);
  } else if (session && AUTH_PAGES.includes(pathname)) {
    response = NextResponse.redirect(new URL("/", request.url));
  } else {
    response = NextResponse.next();
  }

  // This parent-domain cookie is only a redirect hint. The app's host-only
  // soli_session cookie remains the sole source of authentication.
  if (request.nextUrl.hostname === "app.lirava.in") {
    if (session) {
      setAppRedirectHint(response, request.url);
    } else if (request.cookies.has(REDIRECT_HINT_COOKIE)) {
      response.cookies.set(REDIRECT_HINT_COOKIE, "", {
        domain: ".lirava.in",
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        path: "/",
        maxAge: 0,
      });
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/",
    "/login",
    "/signup",
    "/vakil/:path*",
    "/new/:path*",
    "/matters/:path*",
    "/calendar/:path*",
    "/artifacts/:path*",
    "/knowledge/:path*",
    "/notes/:path*",
    "/settings/:path*",
    "/connections/:path*",
    "/api/conversations/:path*",
    "/api/vakils/:path*",
    "/api/events/:path*",
    "/api/files/:path*",
    "/api/documents/:path*",
    "/api/preferences/:path*",
    "/api/memories/:path*",
    "/api/knowledge-bases/:path*",
    "/api/notes/:path*",
    "/api/automations/:path*",
    "/api/integrations/:path*",
    "/api/auth/profile",
    "/api/auth/password",
    "/api/legal/:path*",
    "/api/artifacts/:path*",
    "/api/agent/:path*",
    "/api/backend/:path*",
  ],
};
