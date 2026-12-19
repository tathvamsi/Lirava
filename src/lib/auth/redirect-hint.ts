import type { NextResponse } from "next/server";

export const REDIRECT_HINT_COOKIE = "lirava_app_session_hint";

/** Mark this browser for the marketing-site redirect after successful auth. */
export function setAppRedirectHint(response: NextResponse, requestUrl: string): void {
  if (new URL(requestUrl).hostname !== "app.lirava.in") return;

  response.cookies.set(REDIRECT_HINT_COOKIE, "1", {
    domain: ".lirava.in",
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
  });
}
