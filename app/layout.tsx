import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import Link from "next/link";
import { GlobalSearch } from "@/components/global-search";
import { MobileBottomNav } from "@/components/mobile-bottom-nav";
import { NtuBrand } from "@/components/ntu-brand";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

const inter = localFont({
  variable: "--font-inter",
  src: "./inter-latin.woff2",
  weight: "100 900",
});

export const metadata: Metadata = {
  title: {
    default: "NTU Student Hub",
    template: "%s | NTU Hub",
  },
  description:
    "A student-first digital home for NTU study plans, GPA planning, and academic resources.",
  applicationName: "NTU Student Hub",
  icons: {
    icon: "/icon-192.png",
    apple: "/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    title: "NTU Hub",
    statusBarStyle: "default",
  },
  formatDetection: {
    telephone: false,
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${inter.variable} h-full antialiased`}
    >
      <body className="app-shell flex min-h-full flex-col font-sans text-[#1D1D1F]">
        <SiteHeader />
        <div className="flex-1">{children}</div>
        <footer className="relative mt-4 border-t border-[#751326] bg-hub-chrome px-4 pb-24 pt-7 text-white md:pb-7">
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#c7a45b]/60 to-transparent" />
          <div className="mx-auto grid max-w-7xl gap-6 sm:grid-cols-[1fr_auto] sm:items-center">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
              <span className="origin-left scale-90">
                <NtuBrand light />
              </span>
              <p className="max-w-sm text-xs leading-5 text-white/90">
                A thoughtful digital home for the NTU student journey.
              </p>
            </div>
            <nav
              aria-label="Footer"
              className="flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-white"
            >
              <Link className="underline-offset-4 hover:underline" href="/quick-links">Quick Links</Link>
              <Link className="underline-offset-4 hover:underline" href="/study-plan">
                Study plan
              </Link>
              <Link className="underline-offset-4 hover:underline" href="/gpa-calculator">
                GPA calculator
              </Link>
              <Link className="underline-offset-4 hover:underline" href="/past-papers">
                Past papers
              </Link>
            </nav>
          </div>
          <p className="mx-auto mt-5 max-w-7xl border-t border-white/20 pt-4 text-[10px] font-medium tracking-wide text-white/85">
            BUILT FOR NTU STUDENTS
          </p>
        </footer>
        <MobileBottomNav />
        <GlobalSearch />
      </body>
    </html>
  );
}
