"use client";

import { useSearchParams } from "next/navigation";

export function AuthErrorNotice() {
  const searchParams = useSearchParams();
  const reason = searchParams.get("authError");
  if (!reason) return null;

  const message =
    reason === "provider"
      ? "Google sign-in was cancelled or declined. Choose your Google account and try again."
      : reason === "session"
        ? "Google verified your account, but NTU Hub could not finish the session. Check the Supabase callback allowlist and try again in the same browser."
        : reason === "configuration"
          ? "Google sign-in is not configured in this app yet. Check the Supabase environment settings."
          : reason === "authorization"
            ? "Google sign-in succeeded, but NTU Hub could not verify your admin access. Please try again or contact the Hub owner."
          : reason === "missing-code"
            ? "Google returned without a sign-in code. Restart sign-in and check the OAuth redirect settings."
            : "Sign-in could not be completed. Please try again or check the Google and Supabase OAuth settings.";

  return (
    <p
      className="mt-5 max-w-md rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
      role="alert"
    >
      {message}
    </p>
  );
}
