import type { Metadata } from "next";
import { Suspense } from "react";
import { PastPapersVault } from "@/components/past-papers-vault";

export const metadata: Metadata = {
  title: "Past Papers",
  description:
    "Search NTU past papers and study notes by course, semester, teacher, or exam session.",
};

async function PastPapersPageContent({
  searchParams,
}: {
  searchParams: Promise<{ course?: string | string[]; department?: string; aliases?: string; courseId?:string; batch?: string; semester?: string }>;
}) {
  const params = await searchParams;
  const course = Array.isArray(params.course) ? params.course[0] : params.course;
  let aliases: string[] = [];
  try {
    const parsed: unknown = JSON.parse(params.aliases ?? "[]");
    if (Array.isArray(parsed)) aliases = parsed.filter((code): code is string => typeof code === "string");
  } catch { /* Older links only include a course code. */ }
  return (
    <PastPapersVault
      key={JSON.stringify([course, params.department, params.courseId, params.batch, params.semester, aliases])}
      initialCourseCode={course ?? ""}
      initialDepartment={params.department}
      initialBatch={params.batch}
      initialSemester={Number(params.semester) || undefined}
      aliases={aliases}
      courseId={params.courseId}
    />
  );
}

export default function PastPapersPage({
  searchParams,
}: {
  searchParams: Promise<{ course?: string | string[]; department?: string; aliases?: string; courseId?:string; batch?: string; semester?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto min-h-96 w-full max-w-7xl px-4 pb-28 pt-12 sm:px-6 md:pb-16 lg:px-8">
          <div className="h-48 animate-pulse rounded-[26px] bg-slate-200/70" />
          <div className="mt-6 h-64 animate-pulse rounded-2xl bg-white/70" />
        </main>
      }
    >
      <PastPapersPageContent searchParams={searchParams} />
    </Suspense>
  );
}
