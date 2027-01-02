import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { envValue, guestCookie, guestIdPattern, loginDisabled, voiceEnabled } from "@/features/learn-ii-drive/server/config";

/** Interactive lesson pages are the only place the microphone may be requested. */
const lessonPage = /^\/learn\/[a-z0-9-]{1,40}\/?$/;

export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV !== "production";
  const { pathname } = request.nextUrl;
  const microphone = lessonPage.test(pathname) && voiceEnabled();
  // The animated coach: the hosts Anam documents for its browser SDK, only where a live call can happen.
  const liveSources = microphone && envValue("ANAM_API_KEY") ? ["https://api.anam.ai", "https://connect.anam.ai", "wss://connect.anam.ai"] : [];
  // Safari loads the animated coach's audio worklet by URL, which 'strict-dynamic' switches off. All of the
  // app's own scripts come from this origin, so 'self' plus the nonce covers them on these pages.
  const trust = liveSources.length ? "" : " 'strict-dynamic'";
  const apiOrigin = process.env.NEXT_PUBLIC_API_URL
    ? new URL(process.env.NEXT_PUBLIC_API_URL).origin
    : "";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'${trust}${isDev ? " 'unsafe-eval'" : ""}`,
    // The iPhone photo converter runs in a worker it builds itself.
    ...(pathname.startsWith("/learn") ? ["worker-src 'self' blob:"] : []),
    // Radix and motion components use inline style attributes.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://img.freepik.com https://res.cloudinary.com https://api.dicebear.com",
    "font-src 'self'",
    // Coach replies play from same-origin blob URLs.
    "media-src 'self' blob:",
    ["connect-src 'self'", apiOrigin, ...liveSources, isDev && "ws: wss:"].filter(Boolean).join(" "),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(!isDev ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
  const requestHeaders = new Headers(request.headers);
  // Demo mode: give every new browser an anonymous id before any page renders.
  const existing = request.cookies.get(guestCookie)?.value;
  const newGuest = loginDisabled() && !(existing && guestIdPattern.test(existing)) ? crypto.randomUUID() : undefined;
  if (newGuest) {
    const rest = request.headers.get("cookie")?.split(";").filter((part) => !part.trim().startsWith(`${guestCookie}=`)) ?? [];
    requestHeaders.set("cookie", [...rest, `${guestCookie}=${newGuest}`].join(";"));
  }
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  let response: NextResponse;
  if (pathname === "/dashboard" || pathname.startsWith("/dashboard/")) {
    const token = await getToken({ req: request, secureCookie: !isDev });
    if (!token || token.error === "RefreshAccessTokenError") {
      const callbackUrl = encodeURIComponent(pathname);
      response = NextResponse.redirect(
        new URL(`/login?callbackUrl=${callbackUrl}`, request.url),
      );
    } else if (token.role?.toUpperCase() !== "ADMIN") {
      response = NextResponse.redirect(new URL("/", request.url));
    } else {
      response = NextResponse.next({ request: { headers: requestHeaders } });
    }
  } else {
    response = NextResponse.next({ request: { headers: requestHeaders } });
  }
  if (newGuest) {
    response.cookies.set(guestCookie, newGuest, { httpOnly: true, sameSite: "lax", secure: !isDev, path: "/", maxAge: 60 * 60 * 24 * 90 });
  }
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set(
    "Permissions-Policy",
    `camera=(), microphone=${microphone ? "(self)" : "()"}, geolocation=()`,
  );
  return response;
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|assets|favicon.ico|sitemap.xml|robots.txt).*)",
  ],
};
