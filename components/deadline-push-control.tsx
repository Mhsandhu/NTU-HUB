"use client";

import { Bell } from "lucide-react";
import { useEffect, useState } from "react";

const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();

async function updateSubscription(action: string, subscription: PushSubscription) {
  const response = await fetch("/api/deadline-push", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...subscription.toJSON() }),
    signal: AbortSignal.timeout(10_000),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || typeof result?.enabled !== "boolean") {
    throw new Error(result?.message || "Could not update phone notifications. Try again.");
  }
  return result.enabled as boolean;
}

function decodeKey(key: string) {
  return Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), character => character.charCodeAt(0));
}

export function DeadlinePushControl() {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>();
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");

  useEffect(() => {
    let active = true;
    async function setup() {
      if (!vapidKey) {
        if (active) setHint("Phone notifications are awaiting server setup.");
        return;
      }
      if (!window.isSecureContext || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        if (active) setHint("On iPhone, open NTU Hub from your Home Screen to enable notifications. On Android, use a supported browser.");
        return;
      }
      const worker = await navigator.serviceWorker.register("/deadline-notifications.js", { updateViaCache: "none" });
      const subscription = await worker.pushManager.getSubscription();
      const subscribed = subscription ? await updateSubscription("status", subscription) : false;
      if (active) {
        setRegistration(worker);
        setEnabled(subscribed);
      }
    }
    void setup().catch(() => {
      if (active) setHint("Could not check phone notifications. Reload and try again.");
    });
    return () => { active = false; };
  }, []);

  async function toggle() {
    if (!registration || !vapidKey || busy) return;
    setBusy(true);
    setHint("");
    try {
      if (enabled) {
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) {
          await updateSubscription("disable", subscription);
          setEnabled(false);
          await subscription.unsubscribe();
        } else setEnabled(false);
      } else {
        if (await Notification.requestPermission() !== "granted") {
          setHint("Allow notifications for NTU Hub in your device settings, then try again.");
          return;
        }
        const worker = await navigator.serviceWorker.ready;
        const subscription = await worker.pushManager.getSubscription() ?? await worker.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeKey(vapidKey),
        });
        await updateSubscription("enable", subscription);
        setEnabled(true);
      }
    } catch (error) {
      setHint(error instanceof Error ? error.message : "Could not update phone notifications.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3.5">
      <p className="text-sm text-slate-600">Reminders start at 9 AM Pakistan time on the due date. Turn on phone notifications on each device you want to use.</p>
      {registration && (
        <button type="button" disabled={busy} onClick={() => void toggle()}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-[#8f182a] hover:bg-rose-50 disabled:opacity-50">
          <Bell size={16} aria-hidden="true" />
          {busy ? "Updating…" : enabled ? "Turn off notifications on this device" : "Enable phone notifications"}
        </button>
      )}
      {hint && <p role="status" className="text-sm text-slate-600">{hint}</p>}
    </div>
  );
}
