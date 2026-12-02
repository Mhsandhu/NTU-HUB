import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { hubAdminEmail } from "@/lib/admin-access";
import { fetchWithTimeout } from "@/lib/supabase-fetch";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
const resendApiKey = process.env.RESEND_API_KEY?.trim();
const resendFromEmail =
  process.env.RESEND_FROM_EMAIL?.trim() ||
  "NTU Student Hub <onboarding@resend.dev>";

function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  );
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character] ?? character;
  });
}

export async function POST(request: Request) {
  if (!supabaseUrl || !supabaseAnonKey || !hubAdminEmail) {
    return NextResponse.json(
      { sent: false, reason: "server-not-configured" },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !("resourceId" in body) ||
    !isUuid(body.resourceId)
  ) {
    return NextResponse.json(
      { error: "A valid resource ID is required." },
      { status: 400 },
    );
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

  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (claimsError || typeof userId !== "string") {
    return NextResponse.json({ error: "Sign in before submitting." }, { status: 401 });
  }

  const { data: resource, error: resourceError } = await supabase
    .from("resources")
    .select(
      "id, course_code, course_title, title, resource_type, teacher_name, year, contributor_name, contributor_batch, status",
    )
    .eq("id", body.resourceId)
    .eq("contributor_id", userId)
    .eq("status", "pending")
    .maybeSingle();

  if (resourceError) {
    console.error(
      "[resource-notification] Could not verify the submission:",
      resourceError.message,
    );
    return NextResponse.json(
      { sent: false, reason: "submission-check-failed" },
      { status: 500 },
    );
  }
  if (!resource) {
    return NextResponse.json(
      { error: "Pending submission not found for this account." },
      { status: 404 },
    );
  }
  if (!resendApiKey) {
    return NextResponse.json(
      { sent: false, reason: "email-not-configured" },
      { status: 503 },
    );
  }

  let appUrl: URL;
  try {
    appUrl = new URL(process.env.HUB_APP_URL?.trim() || "http://localhost:3000");
    if (appUrl.protocol !== "http:" && appUrl.protocol !== "https:") {
      throw new Error("HUB_APP_URL must use HTTP or HTTPS.");
    }
  } catch (error) {
    console.error(
      "[resource-notification] Invalid HUB_APP_URL:",
      error instanceof Error ? error.message : "Invalid URL.",
    );
    return NextResponse.json(
      { sent: false, reason: "invalid-app-url" },
      { status: 500 },
    );
  }

  const reviewUrl = new URL("/admin", appUrl);
  reviewUrl.searchParams.set("resource", resource.id);
  const safe = {
    code: escapeHtml(resource.course_code || resource.course_title),
    course: escapeHtml(resource.course_title),
    title: escapeHtml(resource.title),
    type: escapeHtml(resource.resource_type),
    teacher: escapeHtml(resource.teacher_name),
    year: escapeHtml(resource.year),
    contributor: escapeHtml(resource.contributor_name),
    batch: escapeHtml(resource.contributor_batch),
    reviewUrl: escapeHtml(reviewUrl.toString()),
  };
  const html = `
    <div style="font-family:Arial,sans-serif;color:#1d1d1f;line-height:1.6;max-width:600px;margin:auto">
      <p style="color:#0071e3;font-weight:700">NTU STUDENT HUB</p>
      <h1 style="font-size:22px">A resource is waiting for your review</h1>
      <p>A student submitted a resource. It is not public until you approve it.</p>
      <div style="padding:16px;border:1px solid #e5e5ea;border-radius:12px;background:#f8f9fc">
        <p><strong>${safe.title}</strong></p>
        <p>${safe.code} · ${safe.course}</p>
        <p>${safe.type} · ${safe.year} · ${safe.teacher}</p>
        <p>Contributed by ${safe.contributor}${safe.batch ? ` · ${safe.batch}` : ""}</p>
      </div>
      <p style="margin:24px 0">
        <a href="${safe.reviewUrl}" style="display:inline-block;background:#0071e3;color:#fff;text-decoration:none;padding:12px 18px;border-radius:10px;font-weight:700">
          Review submission
        </a>
      </p>
      <p style="font-size:12px;color:#6e6e73">The link opens the admin review page. Sign in with the authorized Google account and approve or reject the submission there.</p>
    </div>`;

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `ntu-resource-submitted-${resource.id}`,
      },
      body: JSON.stringify({
        from: resendFromEmail,
        to: [hubAdminEmail],
        subject: `New NTU Hub submission: ${resource.course_code || resource.title}`,
        html,
      }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      console.error(
        `[resource-notification] Resend rejected the email (HTTP ${response.status}).`,
      );
      return NextResponse.json(
        { sent: false, reason: "email-provider-rejected" },
        { status: 502 },
      );
    }
  } catch (error) {
    console.error(
      "[resource-notification] Resend request failed:",
      error instanceof Error ? error.message : "Unexpected network error.",
    );
    return NextResponse.json(
      { sent: false, reason: "email-provider-unavailable" },
      { status: 502 },
    );
  }

  return NextResponse.json({ sent: true });
}
