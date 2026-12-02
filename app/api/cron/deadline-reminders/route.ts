import { createHash, timingSafeEqual } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { sendNotification, WebPushError } from "web-push";
import { createReminderDatabase, getVapidDetails, isPushEndpoint } from "@/lib/deadline-reminder-server";
import { getHubAppUrl } from "@/lib/hub-app-url";

export const maxDuration = 60;

type Delivery = {
  delivery_id: string;
  delivery_attempt: number;
  deadline_title: string;
  deadline_date: string;
  recipient: string | null;
  device_id: string | null;
  endpoint: string | null;
  p256dh: string | null;
  auth_key: string | null;
};

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const authorization = request.headers.get("authorization") ?? "";
  if (!secret || !timingSafeEqual(digest(authorization), digest(`Bearer ${secret}`))) {
    return Response.json({ message: "Unauthorized." }, { status: 401 });
  }
  const database = createReminderDatabase();
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const sender = process.env.RESEND_FROM_EMAIL?.trim();
  const appUrl = getHubAppUrl();
  const vapid = getVapidDetails();
  if (!database || !appUrl || !(resendKey && sender || vapid)) {
    return Response.json({ message: "Deadline reminders are awaiting server setup." }, { status: 503 });
  }
  const plannerUrl = new URL("/my-semester#deadlines", appUrl).href;
  const { data, error } = await database.rpc("claim_deadline_deliveries", {
    email_enabled: Boolean(resendKey && sender),
    push_enabled: Boolean(vapid),
  }).returns<Delivery[]>();
  if (error || !Array.isArray(data)) {
    console.error("[deadline-reminders] Could not claim deliveries:", error?.code);
    return Response.json({ message: "Could not claim deadline reminders." }, { status: 503 });
  }

  let emailIndex = 0;
  const deliveries: Delivery[] = data;
  const outcomes = await Promise.all(deliveries.map(async delivery => {
    let finished = false;
    try {
      if (delivery.recipient && resendKey && sender) {
        await delay(emailIndex++ * 550);
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          signal: AbortSignal.timeout(7000),
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
            "Idempotency-Key": `ntu-deadline-${delivery.delivery_id}`,
          },
          body: JSON.stringify({
            from: sender, to: [delivery.recipient],
            subject: "NTU Hub deadline reminder",
            text: `${delivery.deadline_title}\nDue: ${delivery.deadline_date} (Pakistan time)\n\nOpen My Semester: ${plannerUrl}`,
          }),
        });
        finished = response.ok;
        if (!finished) console.warn("[deadline-reminders] Email provider status:", response.status);
      } else if (delivery.device_id && isPushEndpoint(delivery.endpoint) && delivery.p256dh && delivery.auth_key && vapid) {
        await sendNotification({
          endpoint: delivery.endpoint,
          keys: { p256dh: delivery.p256dh, auth: delivery.auth_key },
        }, JSON.stringify({ tag: delivery.delivery_id }), {
          vapidDetails: vapid, timeout: 6500, TTL: 3600,
          topic: delivery.delivery_id.replaceAll("-", ""),
        });
        finished = true;
      }
    } catch (error) {
      if (delivery.device_id && error instanceof WebPushError && [404, 410].includes(error.statusCode)) {
        const { error: removeError } = await database.from("deadline_push_devices").delete()
          .eq("id", delivery.device_id).eq("endpoint", delivery.endpoint).eq("auth_key", delivery.auth_key);
        finished = !removeError;
      } else {
        console.warn("[deadline-reminders] Delivery failed and can be retried.");
      }
    }
    if (!finished) return false;
    const { error } = await database.from("deadline_deliveries").update({ finished_at: new Date().toISOString() })
      .eq("id", delivery.delivery_id).eq("attempts", delivery.delivery_attempt);
    if (error) console.warn("[deadline-reminders] Could not record delivery:", error.code);
    return !error;
  }));
  return Response.json({ claimed: outcomes.length, finished: outcomes.filter(Boolean).length });
}
