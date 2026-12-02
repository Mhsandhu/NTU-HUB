import type { Metadata } from "next";
import { Suspense } from "react";
import { ArrowDownRight, BookOpen, GraduationCap } from "lucide-react";
import { StudyPlanViewer } from "@/components/study-plan-viewer";

export const metadata: Metadata = {
  title: "Study Plan",
  description:
    "Browse the NTU BS Computer Science 2023–27 study plan by semester, course, and credit hours.",
};

export default function StudyPlanPage() {
  return (
    <main className="mx-auto w-full max-w-7xl px-4 pb-24 pt-7 md:pb-14 sm:px-6 sm:pt-10 lg:px-8">
      <section className="portal-hero relative mb-7 overflow-hidden rounded-[26px] border border-[#761626] px-5 py-7 text-white sm:px-8 sm:py-9">
        <div className="pointer-events-none absolute -right-20 -top-32 size-80 rounded-full border border-[#ead7aa]/15" />
        <div className="pointer-events-none absolute -right-8 -top-20 size-56 rounded-full border border-[#ead7aa]/10" />
        <div className="relative flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-blue-100">
              <GraduationCap size={14} /> NTU academic catalog
            </span>
            <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
              Your study plan, one semester at a time.
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-blue-100/85">
              Choose your department and batch to browse the latest curriculum,
              courses, and credit hours.
            </p>
          </div>
        </div>
        <ArrowDownRight
          className="pointer-events-none absolute bottom-7 right-7 hidden text-white/20 lg:block"
          size={36}
          strokeWidth={1.2}
        />
        <BookOpen
          aria-hidden="true"
          className="pointer-events-none absolute -right-5 top-6 hidden size-48 text-white/[0.045] lg:block"
          strokeWidth={0.75}
        />
      </section>
      <Suspense
        fallback={
          <div className="rounded-2xl border border-[#ead9bd] bg-white/85 p-8 text-sm text-[#6E6E73] shadow-sm">
            Loading study plan…
          </div>
        }
      >
        <StudyPlanViewer />
      </Suspense>
    </main>
  );
}
