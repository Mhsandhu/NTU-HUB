import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { getSafeAdminNext, getSafeStudentNext } from "@/lib/admin-access";
import { fetchWithTimeout } from "@/lib/supabase-fetch";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

function redirectToPath(path: string) {
  return new NextResponse(null, {
    status: 307,
    headers: { Location: path },
  });
}

function getErrorRedirect(reason: string, requestedPath: string | null) {
  const query = new URLSearchParams({ authError: reason });
  const nextPath =
    getSafeAdminNext(requestedPath) ?? getSafeStudentNext(requestedPath);
  if (nextPath) query.set("next", nextPath);
  return redirectToPath(`/sign-in?${query.toString()}`);
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const providerError = request.nextUrl.searchParams.get("error");
  const requestedPath = request.nextUrl.searchParams.get("next");

  if (providerError) {
    return getErrorRedirect("provider", requestedPath);
  }
  if (!supabaseUrl || !supabaseAnonKey) {
    return getErrorRedirect("configuration", requestedPath);
  }
  if (!code) {
    return getErrorRedirect("missing-code", requestedPath);
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    global: { fetch: fetchWithTimeout },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) =>
          cookieStore.set(name, value, options),
        );
      },
    },
  });

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    console.error("[auth/callback] Google session exchange failed:", error.message);
    return getErrorRedirect("session", requestedPath);
  }

  const studentDestination = getSafeStudentNext(requestedPath);
  if (studentDestination) return redirectToPath(studentDestination);

  const { data: isAdmin, error: adminCheckError } =
    await supabase.rpc("is_hub_admin");
  if (adminCheckError) {
    console.error(
      "[auth/callback] Could not verify admin access:",
      adminCheckError.message,
    );
    return getErrorRedirect("authorization", requestedPath);
  }
  if (isAdmin === true) {
    const adminDestination =
      getSafeAdminNext(requestedPath) ?? "/admin";
    return redirectToPath(adminDestination);
  }

  return redirectToPath("/my-semester");
}
