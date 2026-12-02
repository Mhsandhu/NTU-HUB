"use client";

import { useState } from "react";
import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export function SignOutButton({
  compact = false,
  light = false,
}: {
  compact?: boolean;
  light?: boolean;
}) {
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    if (!supabase || isSigningOut) return;
    setIsSigningOut(true);
    setError("");
    try {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) {
        setError(`Could not sign out: ${signOutError.message}`);
        return;
      }
      router.replace("/");
      router.refresh();
    } catch (signOutError) {
      setError(
        signOutError instanceof Error
          ? `Could not sign out: ${signOutError.message}`
          : "Could not sign out. Please try again.",
      );
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => void signOut()}
        disabled={isSigningOut}
        className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold transition disabled:opacity-60 ${
          light
            ? "border-white/25 bg-white/10 text-white hover:bg-white/15"
            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
        } ${
          compact ? "size-10 px-0" : ""
        }`}
        aria-label={compact ? "Sign out" : undefined}
      >
        <LogOut size={15} />
        {!compact && (isSigningOut ? "Signing out…" : "Sign out")}
      </button>
      {error && (
        <p className="max-w-48 text-right text-[11px] text-rose-700" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
