import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getHubAppUrl } from "@/lib/hub-app-url";
import { escapeHtml, isUuid } from "@/lib/notification-format";
import { fetchWithTimeout } from "@/lib/supabase-fetch";
import { createServiceDatabase } from "@/lib/supabase-service";
import type { Resource } from "@/types/resource";

export const maxDuration = 45;

export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    return Response.json({ message: "Expected an approval request." }, { status: 415 });
  }
  const body = await request.json().catch(() => null);
  if (!isUuid(body?.resourceId)) {
    return Response.json({ message: "Choose a valid resource." }, { status: 400 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) return Response.json({ message: "Approval is awaiting database setup." }, { status: 503 });

  const cookieStore = await cookies();
  const client = createServerClient(url, key, {
    global: { fetch: fetchWithTimeout },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: values => values.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
    },
  });
  const { data: isAdmin, error: accessError } = await client.rpc("is_hub_admin");
  if (accessError || isAdmin !== true) return Response.json({ message: "Admin access is required." }, { status: 403 });

  const id = body.resourceId;
  if (body.retry !== true) {
    const { error } = await client.from("resources").update({ status: "approved" }).eq("id", id).neq("status", "approved");
    if (error) return Response.json({ message: "Could not approve the resource. Try again." }, { status: 503 });
  }
  const { data: resource, error } = await client.from("resources").select("*")
    .eq("id", id).eq("status", "approved").maybeSingle<Resource>();
  if (error) return Response.json({ message: "Could not verify the approved resource. Refresh and check its status." }, { status: 503 });
  if (!resource) return Response.json({ message: "This resource is no longer published." }, { status: 404 });

  let notification: "sent" | "pending" | "skipped" | "already-sent" = "pending";
  try {
    notification = await sendApprovalEmail(resource);
  } catch {
    console.warn("[resource-approved] Approval email can be retried.");
  }
  return Response.json({ resource, notification });
}

async function sendApprovalEmail(resource: Resource) {
  if (!resource.contributor_id) return "skipped";
  const database = createServiceDatabase();
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const sender = process.env.RESEND_FROM_EMAIL?.trim();
  const appUrl = getHubAppUrl();
  if (!database || !resendKey || !sender || !appUrl) return "pending";

  const deliveries = database.from("resource_approval_emails");
  const lease = new Date(Date.now() + 90_000).toISOString();
  const { data: claimed, error } = await deliveries.update({ claim_until: lease })
    .eq("resource_id", resource.id).is("finished_at", null).lt("claim_until", new Date().toISOString())
    .select("resource_id").maybeSingle();
  if (error) return "pending";
  if (!claimed) {
    const { data, error } = await deliveries.select("sent,finished_at").eq("resource_id", resource.id).maybeSingle();
    if (error) return "pending";
    return data?.sent ? "already-sent" : !data || data.finished_at ? "skipped" : "pending";
  }

  let finished = false;
  let sent = false;
  try {
    const { data: { user }, error: lookupError } = await database.auth.admin.getUserById(resource.contributor_id);
    if (lookupError && lookupError.status !== 404) return "pending";
    if (!user?.email || !user.email_confirmed_at) {
      finished = true;
      return "skipped";
    }

    const resourceUrl = new URL("/past-papers", appUrl);
    resourceUrl.searchParams.set("course", resource.title.slice(0, 120));
    const name = resource.contributor_name.trim();
    const greeting = name && name.toLowerCase() !== "anonymous" ? `Hi ${name},` : "Hi there,";
    const message = "Thanks for taking the time to share it. You’ve made it easier for another NTU student to find what they need for their next class or exam.";
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `ntu-resource-approved-${resource.id}`,
      },
      signal: AbortSignal.timeout(12_000),
      body: JSON.stringify({
        from: sender,
        to: [user.email],
        subject: "Your contribution is live. Thank you!",
        text: `${greeting}\n\nGood news! Your resource “${resource.title}” has been approved and is now live on NTU Hub.\n\n${message}\n\nView your contribution: ${resourceUrl.href}\n\nSee you on the Hub,\nThe NTU Student Hub team`,
        html: `<div style="background:#f7f2ef;padding:24px 12px;font-family:Arial,sans-serif;color:#2e2427;line-height:1.6">
          <div style="max-width:560px;margin:auto;background:#fff;border:1px solid #eadde0;border-radius:16px;overflow:hidden">
            <div style="padding:20px 24px;background:#80172a;color:#fff;font-weight:700">NTU Student Hub</div>
            <div style="padding:24px">
              <h1 style="font-size:24px;line-height:1.3;margin:0 0 18px">Your contribution is live!</h1>
              <p>${escapeHtml(greeting)}</p>
              <p>Good news! Your resource <strong>${escapeHtml(resource.title)}</strong> has been approved and is now live on NTU Hub.</p>
              <p>${message}</p>
              <p style="margin:24px 0"><a href="${escapeHtml(resourceUrl.href)}" style="display:inline-block;background:#80172a;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:700">View your contribution</a></p>
              <p>See you on the Hub,<br><strong>The NTU Student Hub team</strong></p>
            </div>
          </div>
        </div>`,
      }),
    });
    if (!response.ok) {
      console.warn("[resource-approved] Resend returned HTTP", response.status);
      return "pending";
    }
    sent = true;
    finished = true;
    return "sent";
  } finally {
    const { error } = await deliveries.update({
      claim_until: "-infinity", finished_at: finished ? new Date().toISOString() : null, sent,
    }).eq("resource_id", resource.id).eq("claim_until", lease);
    if (error) console.warn("[resource-approved] Could not record delivery result:", error.code);
  }
}
