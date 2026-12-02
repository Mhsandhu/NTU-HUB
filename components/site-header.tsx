"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NtuBrand } from "@/components/ntu-brand";
import { SearchLauncher } from "@/components/search-launcher";
import { GetStartedButton } from "@/components/semester-entry";
import { SignOutButton } from "@/components/sign-out-button";
import { supabase } from "@/lib/supabase";

const links = [
  { label: "My Semester", href: "/my-semester" },
  { label: "Study Plan", href: "/study-plan" },
  { label: "Past Papers", href: "/past-papers" },
  { label: "GPA Calculator", href: "/gpa-calculator" },
  { label: "Quick Links", href: "/quick-links" },
  { label: "Lost & Found", href: "/lost-and-found" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [hasSession, setHasSession] = useState(false);
  const [accountId, setAccountId] = useState("");
  const [adminAccountId, setAdminAccountId] = useState("");

  useEffect(() => {
    if (!supabase) return;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setHasSession(Boolean(session));
      setAccountId(session?.user.id ?? "");
    });
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!accountId || !supabase) return;
    let active = true;
    void (async () => {
      try {
        const { data } = await supabase.rpc("is_hub_admin");
        if (active) setAdminAccountId(data === true ? accountId : "");
      } catch {
        if (active) setAdminAccountId("");
      }
    })();
    return () => { active = false; };
  }, [accountId]);
  const isAdmin = !!accountId && accountId === adminAccountId;

  if (pathname === "/" || pathname === "/quick-links") {
    return (
      <header className="sticky top-0 z-50 border-b border-[#751326] bg-hub-chrome text-white">
        <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2 sm:px-8">
          <Link href="/" aria-label="NTU Hub home" className="shrink-0"><NtuBrand compact light /></Link>
          <nav className="flex flex-wrap items-center gap-2 text-xs font-semibold sm:gap-3 sm:text-sm" aria-label="Landing navigation">
            <Link href="/quick-links" aria-current={pathname === "/quick-links" ? "page" : undefined} className="inline-flex min-h-10 items-center rounded-lg px-2 hover:bg-white/15 aria-[current=page]:bg-white/15">Quick Links</Link>
            <a href="https://www.ntu.edu.pk/contact-us.php" className="inline-flex min-h-10 items-center rounded-lg px-2 hover:bg-white/15">Contact Us</a>
            <GetStartedButton signedIn={hasSession} />
            {isAdmin && <Link href="/admin" className="hover:underline">Admin</Link>}
            {hasSession && <SignOutButton compact light />}
          </nav>
        </div>
      </header>
    );
  }

  return (
    <header className="portal-header sticky top-0 z-50 border-t-[3px] border-b border-white/10 bg-hub-chrome text-white">
      <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between gap-2 px-3 sm:gap-5 sm:px-6 lg:px-8">
        <Link href="/" className="shrink-0" aria-label="NTU Hub home">
          <NtuBrand compact light />
        </Link>

        <nav className="hidden items-center gap-0.5 md:flex" aria-label="Main">
          {links.map((link) => {
            const isActive = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={isActive ? "page" : undefined}
                className={`whitespace-nowrap rounded-full px-2 py-2 text-xs font-medium transition lg:px-3 lg:text-[13px] ${
                  isActive
                    ? "bg-white/15 text-white"
                    : "text-white/75 hover:bg-white/10 hover:text-white"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {isAdmin && (
            <Link
              href="/admin"
              className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[#e7d19a]/50 bg-[#e7d19a] px-3 text-xs font-bold text-[#52111b] transition hover:bg-white"
            >
              Admin
            </Link>
          )}
          <SearchLauncher />
          <SignOutButton compact light />
        </div>
      </div>
    </header>
  );
}
