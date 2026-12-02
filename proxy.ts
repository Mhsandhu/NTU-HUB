import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSafeAdminNext, getSafeStudentNext } from "@/lib/admin-access";
import { fetchWithTimeout } from "@/lib/supabase-fetch";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

function getRequestOrigin(request: NextRequest) {
  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    .trim();
  const host = forwardedHost || request.headers.get("host");
  if (!host) return request.nextUrl.origin;

  const forwardedProtocol = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    .trim();
  const protocol =
    forwardedProtocol || request.nextUrl.protocol.replace(/:$/, "");
  return new URL(`${protocol}://${host}`).origin;
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
  const isSignInRoute = pathname === "/sign-in";
  const isPublicRoute =
    pathname === "/" ||
    pathname === "/quick-links" ||
    pathname === "/auth/callback" ||
    pathname === "/deadline-notifications.js" ||
    pathname === "/api/cron/deadline-reminders" ||
    pathname === "/manifest.json";

  if (isPublicRoute || (isSignInRoute && (!supabaseUrl || !supabaseAnonKey))) {
    return NextResponse.next();
  }

  if (!supabaseUrl || !supabaseAnonKey) {
    const destination = new URL("/sign-in", getRequestOrigin(request));
    const next =
      getSafeAdminNext(pathname + search) ??
      getSafeStudentNext(pathname + search);
    if (next) destination.searchParams.set("next", next);
    return NextResponse.redirect(destination);
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    global: { fetch: fetchWithTimeout },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headers).forEach(([name, value]) =>
          response.headers.set(name, value),
        );
      },
    },
  });

  const { data: claimsData } = await supabase.auth.getClaims();

  if (!claimsData?.claims) {
    if (isSignInRoute) return response;

    const destination = new URL("/sign-in", getRequestOrigin(request));
    const requestedPath = pathname + search;
    const next = getSafeAdminNext(requestedPath) ?? getSafeStudentNext(requestedPath);
    if (next) destination.searchParams.set("next", next);
    const redirectResponse = NextResponse.redirect(destination);

    response.cookies.getAll().forEach((cookie) =>
      redirectResponse.cookies.set(cookie),
    );
    for (const header of ["cache-control", "expires", "pragma"]) {
      const value = response.headers.get(header);
      if (value) redirectResponse.headers.set(header, value);
    }

    return redirectResponse;
  }

  if (isSignInRoute) {
    const { data: adminAccess, error } = await supabase.rpc("is_hub_admin");
    if (error) {
      console.error("[proxy] Could not verify private admin access:", error.message);
      return response;
    }

    const requestedPath = request.nextUrl.searchParams.get("next");
    const destination =
      adminAccess === true
        ? getSafeAdminNext(requestedPath) ?? "/admin"
        : getSafeStudentNext(requestedPath) ?? "/my-semester";
    return NextResponse.redirect(new URL(destination, getRequestOrigin(request)));
  }

  if (isAdminRoute) {
    const { data: adminAccess, error } = await supabase.rpc("is_hub_admin");
    if (error) {
      console.error("[proxy] Could not verify private admin access:", error.message);
      return new NextResponse("Staff access could not be verified. Try again.", {
        status: 503,
      });
    }
    if (adminAccess !== true) return new NextResponse(null, { status: 404 });
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mjs)$).*)",
  ],
};
