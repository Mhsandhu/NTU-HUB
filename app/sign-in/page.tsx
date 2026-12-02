import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { AuthErrorNotice } from "@/components/auth-error-notice";
import { GoogleSignInButton } from "@/components/google-sign-in-button";
import { NtuBrand } from "@/components/ntu-brand";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to NTU Student Hub to continue to your requested page.",
  robots: { index: false, follow: false },
};

export default function SignInPage() {
  return (
    <main className="mx-auto flex min-h-[65vh] w-full max-w-7xl items-center justify-center px-4 py-10 sm:px-6">
      <section className="w-full max-w-md rounded-3xl border border-[#e5e5ea] bg-white p-6 shadow-sm sm:p-8">
        <NtuBrand />
        <div className="mt-8">
          <div className="grid size-11 place-items-center rounded-2xl bg-[#fbf0f2] text-[#8f182a]">
            <ShieldCheck size={22} aria-hidden="true" />
          </div>
          <h1 className="mt-5 text-2xl font-semibold tracking-tight text-[#292326]">
            Sign in to NTU Hub
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Continue with Google. We&apos;ll take you back to the page you requested.
            Admin pages are available only to authorized accounts.
          </p>
        </div>

        <div className="mt-6">
          <GoogleSignInButton label="Continue with Google" className="w-full" />
        </div>
        <Suspense fallback={null}>
          <AuthErrorNotice />
        </Suspense>

        <p className="mt-5 text-xs leading-5 text-slate-500">
          If Google sign-in does not open inside your email app, use its menu and choose
          <span className="font-semibold text-slate-700"> Open in browser</span>.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-[#8f182a] hover:underline"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Back to NTU Hub
        </Link>
      </section>
    </main>
  );
}
