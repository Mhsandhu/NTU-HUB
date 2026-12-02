"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, X } from "lucide-react";
import { GoogleSignInButton } from "@/components/google-sign-in-button";
import { useStudentAccount } from "@/lib/use-student-account";

export function SemesterEntry() {
  const account = useStudentAccount();
  const router = useRouter();
  useEffect(() => {
    const standalone = (navigator as Navigator & { standalone?: boolean }).standalone ||
      window.matchMedia("(display-mode: standalone)").matches;
    if (account && standalone) router.replace("/my-semester");
  }, [account, router]);

  return account ? (
    <Link href="/my-semester" className="hub-landing-cta min-h-14">
      Open My Semester <ArrowUpRight size={17} aria-hidden="true" />
    </Link>
  ) : (
    <div className="w-fit">
      <GoogleSignInButton label="Sign in to NTU Hub" className="min-h-14 px-6 text-base" />
    </div>
  );
}

const startClass = "inline-flex min-h-10 items-center justify-center rounded-lg bg-white px-3 text-[#82162a] transition-colors hover:bg-[#f8e4e6] sm:px-4";

export function GetStartedButton({ signedIn }: { signedIn: boolean }) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  if (signedIn) return <Link href="/my-semester" className={startClass}>Get Started</Link>;

  return (
    <>
      <button type="button" className={startClass} aria-haspopup="dialog" onClick={() => dialogRef.current?.showModal()}>
        Get Started
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby="hub-sign-in-title"
        className="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-sm rounded-2xl border border-[#e8dfd9] bg-white p-6 text-[#2e2427] shadow-xl backdrop:bg-black/50"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="hub-sign-in-title" className="text-xl font-semibold tracking-tight">Sign in to NTU Hub</h2>
          <form method="dialog">
            <button type="submit" aria-label="Close sign-in dialog" className="grid size-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100">
              <X size={19} aria-hidden="true" />
            </button>
          </form>
        </div>
        <div className="mt-4">
          <GoogleSignInButton label="Continue with Google" className="w-full" />
        </div>
      </dialog>
    </>
  );
}
