import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { hubAdminEmail } from "@/lib/admin-access";
import { getHubAppUrl } from "@/lib/hub-app-url";
import { parseResourceReport } from "@/lib/resource-reports";
import { fetchWithTimeout } from "@/lib/supabase-fetch";

export async function POST(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!supabaseUrl || !supabaseKey) {
    return NextResponse.json({ message: "Reporting is awaiting database setup." }, { status: 503 });
  }

  const report = parseResourceReport(await request.json().catch(() => null));
  if (!report) {
    return NextResponse.json({ message: "Choose a valid reason and describe the issue if you select Other." }, { status: 400 });
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    global: { fetch: fetchWithTimeout },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: cookiesToSet => cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
    },
  });

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user?.email || !user.email_confirmed_at) {
    return NextResponse.json({ message: "Sign in with a verified email to report an issue." }, { status: 401 });
  }

  const { data: resource, error: resourceError } = await supabase.from("resources")
    .select("id,title").eq("id", report.resourceId).eq("status", "approved").maybeSingle();
  if (resourceError) {
    return NextResponse.json({ message: "Could not check this resource. Try again." }, { status: 503 });
  }
  if (!resource) {
    return NextResponse.json({ message: "This resource is no longer available to report." }, { status: 404 });
  }

  const { error } = await supabase.from("resource_reports").insert({
    resource_id: resource.id,
    reason: report.reason,
    details: report.details,
  });
  if (error?.code === "23505") {
    return NextResponse.json({ saved: true, message: "You already reported this resource." });
  }
  if (error) {
    const message = ["PGRST204", "PGRST205", "42703", "42P01"].includes(error.code)
      ? "Reporting is awaiting database setup."
      : "Could not save your report. Try again.";
    return NextResponse.json({ message }, { status: 503 });
  }

  const emailed = await emailOwner({
    resourceId: resource.id,
    resourceTitle: resource.title,
    reporterId: user.id,
    reporterEmail: user.email,
    reason: report.reason,
    details: report.details,
  });

  return NextResponse.json({
    saved: true,
    emailed,
    message: emailed
      ? "Report saved. The Hub owner was notified by email."
      : "Report saved for the Hub admins. The email notification could not be sent.",
  }, { status: 201 });
}

async function emailOwner(report: {
  resourceId: string;
  resourceTitle: string;
  reporterId: string;
  reporterEmail: string;
  reason: string;
  details: string;
}) {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key || !hubAdminEmail) return false;

  try {
    const appUrl = getHubAppUrl();
    if (!appUrl) {
      console.error("[resource-report] No valid HUB_APP_URL or Vercel deployment URL is configured.");
      return false;
    }
    const reviewUrl = new URL("/admin", appUrl);
    reviewUrl.searchParams.set("resource", report.resourceId);
    const email = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `ntu-resource-report-${report.resourceId}-${report.reporterId}`,
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM_EMAIL?.trim() || "NTU Student Hub <onboarding@resend.dev>",
        to: [hubAdminEmail],
        reply_to: report.reporterEmail,
        subject: "New NTU Hub resource issue report",
        text: [
          `Resource: ${report.resourceTitle}`,
          `Issue: ${report.reason}`,
          `Reported by: ${report.reporterEmail}`,
          report.details ? `Details:\n${report.details}` : "",
          `Review in NTU Hub: ${reviewUrl}`,
        ].filter(Boolean).join("\n\n"),
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!email.ok) console.error(`[resource-report] Resend declined the notification (HTTP ${email.status}).`);
    return email.ok;
  } catch {
    console.error("[resource-report] Email notification failed.");
    return false;
  }
}
