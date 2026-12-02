"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CalendarDays, ChevronDown, FileText, GraduationCap } from "lucide-react";
import { PersonalPlanner } from "@/components/personal-planner";
import { OfficialTimetable } from "@/components/official-timetable";
import { getCourseLinks } from "@/lib/course-links";
import { getSemesterCreditHours } from "@/lib/studyPlans";
import { useStudyPlanCatalog } from "@/lib/use-study-plan-catalog";
import { useStudentAccount } from "@/lib/use-student-account";
import { supabase } from "@/lib/supabase";
import { programKey, type Timetable } from "@/lib/timetables";

const selectionKey = "ntu-study-selection";
const field = "mt-1 block w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900";

export function MySemester() {
  const account = useStudentAccount();

  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 px-4 pb-28 pt-7 sm:px-6 md:pb-16 lg:px-8">
      <header className="portal-hero semester-hero rounded-3xl px-6 py-7 text-white sm:px-9 sm:py-9">
        <p className="flex items-center gap-2 text-sm font-medium text-white/85"><CalendarDays size={18} /> NTU Student Hub</p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">My Semester</h1>
          <Link href="/quick-links" className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-white/30 px-3 text-sm font-semibold hover:bg-white/15">
            Quick Links <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </header>
      {account ? <SemesterDashboard key={account} account={account} /> : (
        <p role="status" className="rounded-xl border bg-white p-4 text-sm text-slate-700">
          {account === null || !supabase ? <>Sign in to open your dashboard. <Link href="/" className="font-semibold underline">Go to sign in</Link></> : "Opening your dashboard..."}
        </p>
      )}
    </main>
  );
}

function SemesterDashboard({ account }: { account: string }) {
  const { plans, departments, isLoading, error } = useStudyPlanCatalog();
  const accountSelectionKey = `ntu-current-semester:${account}`;
  const [selection, setSelection] = useState(() => {
    try { return new URLSearchParams(localStorage.getItem(accountSelectionKey) ?? localStorage.getItem(selectionKey) ?? ""); }
    catch { return new URLSearchParams(); }
  });
  const [storageWarning, setStorageWarning] = useState("");
  const official = selection.get("source") === "timetable";
  const department = official
    ? selection.get("department") ?? ""
    : departments.find(item => item.id === selection.get("department"))?.id ?? plans[0]?.department ?? departments[0]?.id ?? "";
  const batches = plans.filter(plan => plan.department === department);
  const plan = batches.find(item => item.batch === selection.get("batch") ||
    (official && (item.batch.match(/20\d{2}/)?.[0] ?? item.batchLabel.match(/20\d{2}/)?.[0]) === selection.get("batch"))) ??
    (official ? undefined : batches[0]);
  const semester = plan?.semesters.find(item => String(item.number) === selection.get("semester")) ?? (official ? undefined : plan?.semesters[0]);

  function select(department: string, batch: string, semester: string, fromTimetable = false) {
    const params = new URLSearchParams({ department, batch, semester });
    if (fromTimetable) params.set("source", "timetable");
    setSelection(params);
    try {
      localStorage.setItem(accountSelectionKey, params.toString());
      setStorageWarning("");
    } catch { setStorageWarning("This browser could not remember your semester selection."); }
  }

  function selectTimetable(row: Timetable) {
    const match = departments.find(item => [programKey(item.id), programKey(item.label)].includes(row.program));
    select(match?.id ?? row.program, row.batch, String(row.semester), true);
  }

  return (
    <>
      <OfficialTimetable account={account} onSelect={selectTimetable} />
      <details className="hub-panel rounded-2xl p-4 sm:px-5">
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 text-sm [&::-webkit-details-marker]:hidden">
          <span className="font-semibold text-slate-900">{plan ? `${plan.departmentLabel} · ${plan.batchLabel}${semester ? ` · Semester ${semester.number}` : ""}` : isLoading ? "Loading your semester..." : "Choose your semester"}</span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-blue-700">Study plan settings <ChevronDown size={16} /></span>
        </summary>
        <section aria-label="Current semester" className="mt-4 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3">
        <label className="text-sm font-semibold">Department
          <select className={field} value={departments.some(item => item.id === department) ? department : ""} disabled={!departments.length} onChange={event => select(event.target.value, "", "")}>
            {!departments.some(item => item.id === department) && <option value="">{departments.length ? "Choose department" : "No departments"}</option>}
            {departments.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold">Batch
          <select className={field} value={plan?.batch ?? ""} disabled={!batches.length} onChange={event => select(department, event.target.value, "")}>
            {!plan && <option value="">{batches.length ? "Choose batch" : "No published batches"}</option>}
            {batches.map(item => <option key={item.batch} value={item.batch}>{item.batchLabel}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold">Current semester
          <select className={field} value={semester?.number ?? ""} disabled={!plan?.semesters.length} onChange={event => select(department, plan?.batch ?? "", event.target.value)}>
            {!semester && <option value="">{plan?.semesters.length ? "Choose semester" : "No semesters"}</option>}
            {plan?.semesters.map(item => <option key={item.number} value={item.number}>Semester {item.number}</option>)}
          </select>
        </label>
        </section>
      </details>
      {(error || storageWarning) && <p role="status" className="text-sm text-amber-800">{[error, storageWarning].filter(Boolean).join(" ")}</p>}
      <PersonalPlanner
        account={account}
        courses={semester?.courses ?? []}
        semesterKey={plan && semester ? `${department}/${plan.batch}/${semester.number}` : undefined}
        semesterLabel={semester ? `Semester ${semester.number}` : undefined}
      />
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">My courses</h2>
            {semester && <p className="text-sm text-slate-600">Semester {semester.number} / {getSemesterCreditHours(semester.courses)} credit hours</p>}
          </div>
          {plan && semester && <Link className="inline-flex items-center gap-1 text-sm font-semibold text-[#8f182a] hover:underline" href={`/study-plan?${new URLSearchParams({department, batch:plan.batch, semester:String(semester.number)})}`}>Study plan <ArrowUpRight size={15} /></Link>}
        </div>
        {plan && semester?.courses.length ? <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {semester.courses.map((course, index) => {
            const links = getCourseLinks(plan, semester.number, course, index);
            return <li className="hub-panel flex min-w-0 flex-col gap-3 rounded-2xl p-4" key={course.id ?? index}>
              <div className="flex justify-between gap-3 text-xs text-slate-600">
                <span className="break-all font-mono">{course.code}</span><span className="shrink-0">{course.creditHours} Cr</span>
              </div>
              <h3 className="font-semibold">{course.title}</h3>
              <div className="mt-auto flex flex-wrap gap-x-4 gap-y-2 border-t border-slate-100 pt-3 text-sm font-semibold text-[#8f182a]">
                <Link className="inline-flex items-center gap-1 hover:underline" href={links.papers}><FileText size={15} /> Papers &amp; notes</Link>
                {course.creditHours > 0 && <Link className="inline-flex items-center gap-1 hover:underline" href={links.marks}><GraduationCap size={16} /> Enter marks</Link>}
              </div>
            </li>;
          })}
        </ul> : <p role="status" className="rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-600">{isLoading ? "Loading courses..." : "No courses are published for this semester yet."}</p>}
      </section>
    </>
  );
}
