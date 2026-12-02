"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, BookOpen, ChevronDown, GraduationCap, Info } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo } from "react";
import { getCourseLinks } from "@/lib/course-links";
import { getSemesterCreditHours } from "@/lib/studyPlans";
import { CourseViewToggle, useCourseView } from "@/components/course-view-toggle";
import { useStudyPlanCatalog } from "@/lib/use-study-plan-catalog";

export function StudyPlanViewer() {
  const router = useRouter();
  const [courseView, setCourseView] = useCourseView();
  const searchParams = useSearchParams();
  const paramsKey = searchParams.toString();
  const { plans, departments, isLoading, error: catalogError } =
    useStudyPlanCatalog();
  const requestedSemester = searchParams.get("semester");
  const parsedSemester = Number(requestedSemester);
  const selectedSemester =
    requestedSemester === "all"
      ? null
      : Number.isInteger(parsedSemester) && parsedSemester >= 1 && parsedSemester <= 8
        ? parsedSemester
        : 1;
  const requestedDepartment = searchParams.get("department");
  const department = departments.some((item) => item.id === requestedDepartment)
    ? requestedDepartment ?? ""
    : plans[0]?.department ?? departments[0]?.id ?? "";

  const batches = useMemo(
    () => plans.filter((plan) => plan.department === department),
    [department, plans],
  );
  const requestedBatch = searchParams.get("batch");
  const batch = batches.some((plan) => plan.batch === requestedBatch)
    ? requestedBatch ?? ""
    : batches[0]?.batch ?? "";
  const plan =
    plans.find(
      (item) =>
        item.department === department && item.batch === batch,
    );
  const visibleSemesters = plan?.semesters.filter(
    (semester) => selectedSemester === null || semester.number === selectedSemester,
  );

  const showCourse = useCallback((semester: number, courseIndex: number) => {
    window.setTimeout(
      () =>
        document
          .getElementById(`course-${semester}-${courseIndex}`)
          ?.scrollIntoView({ behavior: "smooth", block: "center" }),
      350,
    );
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(paramsKey);
    const semester = Number(params.get("semester"));
    const courseCode = params.get("course");
    const hasRequestedIndex = params.has("courseIndex");
    const requestedIndex = Number(params.get("courseIndex"));
    if (!Number.isInteger(semester) || semester < 1 || semester > 8) return;

    if (courseCode) {
      const currentPlan = plans.find(
        (item) =>
          item.department === department && item.batch === batch,
      );
      const semesterCourses = currentPlan?.semesters.find(
        (item) => item.number === semester,
      )?.courses;
      const stableIndex = semesterCourses?.findIndex(c=>c.id && c.id === params.get("courseId")) ?? -1;
      const index = stableIndex >= 0 ? stableIndex :
        hasRequestedIndex &&
        Number.isInteger(requestedIndex) &&
        requestedIndex >= 0 && semesterCourses?.[requestedIndex]?.code === courseCode
          ? requestedIndex
          : semesterCourses?.findIndex((course) => course.code === courseCode);
      if (index !== undefined && index >= 0) {
        showCourse(semester, index);
      }
    }
  }, [department, batch, paramsKey, plans, showCourse]);

  useEffect(() => {
    if (paramsKey) return;
    try {
      const saved = localStorage.getItem("ntu-study-selection");
      if (saved) router.replace("/study-plan?" + new URLSearchParams(saved).toString(), { scroll:false });
    } catch { /* Browser storage is optional. */ }
  }, [paramsKey,router]);

  function selectSemester(
    semester: number | null,
    nextDepartment = department,
    nextBatch = batch,
  ) {
    const params = new URLSearchParams({
      department: nextDepartment,
      batch: nextBatch,
      semester: semester === null ? "all" : String(semester),
    });
    try { localStorage.setItem("ntu-study-selection",params.toString()); } catch { /* Private browsing. */ }
    router.replace(`/study-plan?${params.toString()}`);
  }

  return (
    <>
      {catalogError && (
        <p
          className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          role="status"
        >
          {catalogError}
        </p>
      )}
      <section className="hub-panel rounded-2xl p-4 sm:p-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <label className="block">
            <span className="mb-2 block text-xs font-semibold uppercase tracking-[0.12em] text-[#6E6E73]">
              Department
            </span>
            <span className="relative block">
              <select
                value={department}
                onChange={(event) => {
                  const nextDepartment = event.target.value;
                  const nextBatch =
                    plans.find((item) => item.department === nextDepartment)
                      ?.batch ?? "";
                  selectSemester(1, nextDepartment, nextBatch);
                }}
                className="h-12 w-full appearance-none rounded-xl border border-slate-200 bg-white/90 px-4 pr-10 text-sm font-medium text-[#1D1D1F] outline-none transition focus:border-[#a51c30] focus:ring-4 focus:ring-[#a51c30]/10"
              >
                {departments.map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#6E6E73]"
                size={16}
              />
            </span>
          </label>

          <label className="block">
            <span className="mb-2 block text-xs font-semibold uppercase tracking-[0.12em] text-[#6E6E73]">
              Batch
            </span>
            <span className="relative block">
              <select
                value={plan?.batch ?? ""}
                disabled={!plan}
                onChange={(event) => {
                  selectSemester(1, department, event.target.value);
                }}
                className="h-12 w-full appearance-none rounded-xl border border-slate-200 bg-white/90 px-4 pr-10 text-sm font-medium text-[#1D1D1F] outline-none transition focus:border-[#a51c30] focus:ring-4 focus:ring-[#a51c30]/10 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
              >
                {batches.length === 0 ? (
                  <option value="">No batch plan available</option>
                ) : (
                  batches.map((item) => (
                    <option value={item.batch} key={item.batch}>
                      {item.batchLabel}
                    </option>
                  ))
                )}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#6E6E73]"
                size={16}
              />
            </span>
          </label>

          <div className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#F5F5F7] px-4 text-sm font-medium text-[#1D1D1F]">
            <GraduationCap size={17} className="text-[#a51c30]" />
            {plan ? `${plan.totalCreditHours} Credit Hours` : "Plan pending"}
          </div>
        </div>
      </section>

      {plan && visibleSemesters ? (
        <>
      <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-[#1D1D1F]">
            Your semesters
          </h2>
          <p className="mt-1 text-sm text-[#6E6E73]">
            Browse the complete degree plan, one term at a time.
          </p>
        </div>
        <CourseViewToggle view={courseView} onChange={setCourseView} />
        <div
          className="flex w-full min-w-0 gap-1.5 overflow-x-auto pb-2"
          role="tablist"
          aria-label="Filter by semester"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedSemester === null}
            onClick={() => selectSemester(null)}
            className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-medium transition ${
              selectedSemester === null
                ? "bg-[#a51c30] text-white shadow-sm"
                : "bg-white/75 text-[#6E6E73] ring-1 ring-slate-200 hover:bg-white hover:text-[#1D1D1F]"
            }`}
          >
            All Semesters
          </button>
          {plan.semesters.map((semester) => (
            <button
              type="button"
              role="tab"
              aria-selected={selectedSemester === semester.number}
              key={semester.number}
              onClick={() => selectSemester(semester.number)}
              className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-medium transition ${
                selectedSemester === semester.number
                  ? "bg-[#a51c30] text-white shadow-sm"
                  : "bg-white/75 text-[#6E6E73] ring-1 ring-slate-200 hover:bg-white hover:text-[#1D1D1F]"
              }`}
            >
              Semester {semester.number}
            </button>
          ))}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={selectedSemester ?? "all"}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18 }}
          className="mt-5 space-y-8"
        >
          {visibleSemesters.map((semester) => {
            const creditHours = getSemesterCreditHours(semester.courses);
            return (
              <section key={semester.number} aria-labelledby={`semester-${semester.number}`}>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-[#8f182a] to-[#bd4658] text-xs font-bold text-white shadow-sm shadow-[#8f182a]/20">
                      {String(semester.number).padStart(2, "0")}
                    </span>
                    <div>
                      <h3
                        id={`semester-${semester.number}`}
                        className="text-base font-semibold text-[#1D1D1F]"
                      >
                        Semester {semester.number}
                      </h3>
                      <p className="mt-0.5 text-xs text-[#6E6E73]">
                        {semester.courses.length} courses
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full border border-blue-100 bg-blue-50/80 px-3 py-1.5 text-xs font-semibold text-blue-700">
                    {creditHours} credits
                  </span>
                </div>
                <div className={courseView === "grid" ? "grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] gap-3 xl:grid-cols-3" : "grid grid-cols-1 gap-2"}>
                  {semester.courses.map((course, index) => {
                    const links = getCourseLinks(plan, semester.number, course, index);
                    const cardTone =
                      course.category === "lab"
                        ? "border-sky-200/80 from-white to-sky-50/70"
                        : course.category === "elective"
                          ? "border-violet-200/80 from-white to-violet-50/70"
                          : course.category === "non-credit"
                            ? "border-slate-200/80 from-white to-slate-50"
                            : "border-blue-200/80 from-white to-blue-50/60";
                    return (
                      <motion.article
                        id={`course-${semester.number}-${index}`}
                        key={`${semester.number}-${index}-${course.title}`}
                        layout
                        className={`hub-course-card flex min-w-0 flex-col rounded-2xl border bg-gradient-to-br p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${cardTone} ${courseView === "grid" ? "min-h-[164px]" : ""}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <code className="min-w-0 font-mono text-xs [overflow-wrap:anywhere] font-semibold tracking-wide text-slate-500">
                            {course.code}
                          </code>
                          <span className="shrink-0 rounded-full border border-blue-100 bg-white/80 px-2.5 py-1 text-xs font-semibold text-blue-700">
                            {course.creditHours} Cr
                          </span>
                        </div>
                        <h4 className="mt-3 [overflow-wrap:anywhere] text-[15px] font-semibold leading-5 text-[#1D1D1F]">
                          {course.title}
                        </h4>
                        <div className="mt-auto flex min-h-8 flex-wrap items-end gap-2 pt-3">
                          {course.category === "lab" && (
                            <span className="rounded-full bg-sky-100 px-2.5 py-1 text-[11px] font-semibold text-sky-800">
                              Lab
                            </span>
                          )}
                          {course.category === "elective" && (
                            <span className="rounded-full bg-violet-100 px-2.5 py-1 text-[11px] font-semibold text-violet-800">
                              Elective
                            </span>
                          )}
                          {course.category === "non-credit" && (
                            <span className="rounded-full bg-slate-200/80 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                              Non-Credit
                            </span>
                          )}
                          {semester.courses.some(other => other.code === course.code + "L") && <span className="text-xs text-slate-600">Lab: {course.code}L</span>}
                          {course.creditHours > 0 && <Link className="rounded-lg px-2 py-1.5 text-xs font-semibold text-blue-800 hover:underline" href={links.marks}>Enter marks</Link>}
                          <Link
                            href={links.papers}
                            className="ml-auto inline-flex items-center gap-1 rounded-lg bg-white/80 px-2.5 py-1.5 text-xs font-semibold text-[#8f182a] transition hover:bg-[#a51c30] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a51c30]"
                          >
                            View Past Papers <ArrowRight size={13} />
                          </Link>
                        </div>
                      </motion.article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </motion.div>
      </AnimatePresence>

      <div className="mt-8 grid gap-3 sm:grid-cols-[1fr_1.5fr]">
        <section className="flex items-center gap-4 rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50 to-white p-5 shadow-sm">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#f8ecee] text-[#a51c30]">
            <BookOpen size={20} />
          </span>
          <div>
            <p className="text-xs font-medium text-[#6E6E73]">Selected term</p>
            <p className="mt-1 font-semibold text-[#1D1D1F]">
              {selectedSemester === null
                ? "Full degree plan"
                : `${getSemesterCreditHours(plan.semesters.find((semester) => semester.number === selectedSemester)?.courses ?? [])} credit hours`}
            </p>
          </div>
        </section>
        <section className="flex items-start gap-3 rounded-2xl border border-violet-100 bg-gradient-to-br from-violet-50/80 to-white p-5 shadow-sm">
          <span className="mt-0.5 text-[#a51c30]">
            <Info size={19} />
          </span>
          <div>
            <p className="font-semibold text-[#1D1D1F]">
              {plan.internship.title}
              <span className="ml-2 rounded-full bg-[#F5F5F7] px-2.5 py-1 text-xs font-medium text-[#6E6E73]">
                {plan.internship.creditHours} Cr
              </span>
            </p>
            <p className="mt-1 text-sm leading-5 text-[#6E6E73]">
              {plan.internship.description} Counts toward the {plan.totalCreditHours}-credit degree.
            </p>
          </div>
        </section>
      </div>
        </>
      ) : (
        <div
          className="mt-5 rounded-2xl border border-[#ead7aa] bg-white p-6 text-center shadow-sm sm:p-8"
          role="status"
        >
          <h2 className="text-base font-semibold text-[#1D1D1F]">
            {isLoading ? "Loading study plans…" : "No study plan yet"}
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-[#6E6E73]">
            {isLoading
              ? "Please wait while the latest department and batch information loads."
              : `An active batch plan has not been added for ${
                  departments.find((item) => item.id === department)?.label ??
                  "this department"
                } yet. The department is available; an administrator can add its study plan.`}
          </p>
        </div>
      )}
    </>
  );
}
