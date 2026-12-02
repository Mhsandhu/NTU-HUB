import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { createReminderDatabase, getVapidDetails, isPushEndpoint } from "@/lib/deadline-reminder-server";
import { fetchWithTimeout } from "@/lib/supabase-fetch";

export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return Response.json({ message: "Expected a notification subscription." }, { status: 415 });
  }
  const body = await request.json().catch(() => null);
  const action = body?.action;
  const endpoint = body?.endpoint;
  if (!isPushEndpoint(endpoint) || !["status", "enable", "disable"].includes(action)) {
    return Response.json({ message: "This browser sent an unsupported notification subscription." }, { status: 400 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const database = createReminderDatabase();
  if (!url || !anon || !database || (action === "enable" && !getVapidDetails())) {
    return Response.json({ message: "Mobile reminders are awaiting server setup." }, { status: 503 });
  }
  const cookieStore = await cookies();
  const client = createServerClient(url, anon, {
    global: { fetch: fetchWithTimeout },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: values => values.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
    },
  });
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user) return Response.json({ message: "Sign in to manage mobile reminders." }, { status: 401 });

  const devices = database.from("deadline_push_devices");
  if (action === "enable") {
    const { p256dh, auth } = body.keys ?? {};
    if (typeof p256dh !== "string" || !/^[A-Za-z0-9_-]{87}$/.test(p256dh) ||
        typeof auth !== "string" || !/^[A-Za-z0-9_-]{22}$/.test(auth)) {
      return Response.json({ message: "This browser sent invalid notification keys." }, { status: 400 });
    }
    // Keep the device ID when an already registered browser changes accounts.
    const { error } = await devices.upsert({ student_id: user.id, endpoint, p256dh, auth_key: auth }, { onConflict: "endpoint" });
    if (!error) return Response.json({ enabled: true });
  } else if (action === "disable") {
    const { error } = await devices.delete().eq("student_id", user.id).eq("endpoint", endpoint);
    if (!error) return Response.json({ enabled: false });
  } else {
    const { data, error } = await devices.select("id").eq("student_id", user.id).eq("endpoint", endpoint).maybeSingle();
    if (!error) return Response.json({ enabled: Boolean(data) });
  }
  return Response.json({ message: "Could not update mobile reminders. Try again." }, { status: 503 });
}
