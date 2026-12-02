"use client";

import { useState } from "react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { getSafeAdminNext, getSafeStudentNext } from "@/lib/admin-access";

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="size-[18px]">
      <path
        fill="#FFC107"
        d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.6c3.9-3.6 6.1-8.8 6.1-15Z"
      />
      <path
        fill="#FF3D00"
        d="M24 44c5.5 0 10.1-1.8 13.5-4.8l-6.6-5.1c-1.8 1.2-4.1 1.9-6.9 1.9-5.3 0-9.8-3.6-11.4-8.4H5.8v5.2A20.4 20.4 0 0 0 24 44Z"
      />
      <path
        fill="#4CAF50"
        d="M12.6 27.6a12.2 12.2 0 0 1 0-7.2v-5.2H5.8a20.3 20.3 0 0 0 0 17.6l6.8-5.2Z"
      />
      <path
        fill="#1976D2"
        d="M24 12c3 0 5.7 1 7.8 3.1l5.8-5.8A19.4 19.4 0 0 0 24 4 20.4 20.4 0 0 0 5.8 15.2l6.8 5.2C14.2 15.6 18.7 12 24 12Z"
      />
    </svg>
  );
}

export function GoogleSignInButton({
  className = "",
  label = "Continue with Google",
}: {
  className?: string;
  label?: string;
}) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  async function signIn() {
    if (!supabase || !isSupabaseConfigured || isLoading) return;
    setError("");
    setIsLoading(true);

    const callback = new URL("/auth/callback", window.location.origin);
    const requestedPath = new URLSearchParams(window.location.search).get("next");
    const nextPath = getSafeAdminNext(requestedPath) ?? getSafeStudentNext(requestedPath);
    if (nextPath) callback.searchParams.set("next", nextPath);

    try {
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callback.toString(),
          queryParams: { prompt: "select_account" },
        },
      });
      if (authError) {
        setError(`Google sign-in could not start: ${authError.message}`);
      }
    } catch (authError) {
      setError(
        authError instanceof Error
          ? `Google sign-in could not start: ${authError.message}`
          : "Google sign-in could not start. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-stretch gap-2">
      <button
        type="button"
        onClick={() => void signIn()}
        disabled={!isSupabaseConfigured || isLoading}
        className={`inline-flex min-h-12 items-center justify-center gap-3 rounded-xl bg-white px-5 text-sm font-semibold text-slate-800 shadow-[0_8px_24px_rgba(8,22,48,0.12)] ring-1 ring-slate-200/80 transition hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgba(8,22,48,0.17)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
      >
        {!isLoading && <GoogleMark />}
        {isLoading ? "Connecting to Google…" : label}
      </button>
      {error && (
        <p
          className="max-w-md rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-800"
          role="alert"
        >
          {error}
        </p>
      )}
      {!isSupabaseConfigured && (
        <p className="text-xs text-amber-100">
          Google sign-in needs a Supabase connection.
        </p>
      )}
    </div>
  );
}
