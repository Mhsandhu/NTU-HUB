import { Suspense } from "react";
import type { Metadata } from "next";
import { FinalGradePlanner } from "@/components/final-grade-planner";
import { GpaCalculator } from "@/components/gpa-calculator";

export const metadata: Metadata = {
  title: "GPA Calculator",
  description:
    "Calculate semester SGPA and cumulative GPA using your department and batch study plan.",
};

export default function GpaCalculatorPage() {
  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 px-4 pb-28 pt-8 sm:px-6 sm:pt-12 md:pb-16 lg:px-8">
      <Suspense fallback={<p>Loading calculator...</p>}><GpaCalculator /></Suspense>
      <FinalGradePlanner />
    </main>
  );
}
