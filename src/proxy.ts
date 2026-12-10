import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { deskCookie, sessionIsValid } from "@/lib/gate";

// These are requested by Safari even when the desk is locked.
const installAssets = new Set([
  "/manifest.webmanifest",
  "/icon.svg",
  "/apple-touch-icon.png",
  "/orbit-192.png",
  "/orbit-512.png",
]);
const privateHeaders = { "Cache-Control": "private, no-store" };

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/_next/") || installAssets.has(pathname)) {
    return NextResponse.next();
  }

  const unlocked = sessionIsValid(request.cookies.get(deskCookie)?.value);
  const { searchParams } = request.nextUrl;
  if (pathname === "/login" && request.method === "GET" && unlocked && !searchParams.has("reauth") && !searchParams.has("error")) {
    const destination = searchParams.get("next") === "/agents" ? "/agents" : "/";
    return NextResponse.redirect(new URL(destination, request.url), { headers: privateHeaders });
  }

  if (pathname === "/login" || unlocked) {
    return NextResponse.next({ headers: privateHeaders });
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Locked" }, { status: 401, headers: privateHeaders });
  }

  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  if (pathname === "/agents") url.searchParams.set("next", "/agents");
  return NextResponse.redirect(url, { headers: privateHeaders });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
