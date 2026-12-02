"use client";

import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  BadgeCheck,
  Calculator,
  Check,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  calculateGpa,
  calculateProjectedCgpa,
  calculateRequiredSgpa,
  getGradeFromMarks,
  getGradePoints,
  gradeScale,
  type Grade,
} from "@/lib/grading";
import {
  studyPlans as bundledPlans,
} from "@/lib/studyPlans";
import { evaluateCourse, getCourseKey, isValidMarksSnapshot, theoryMarkFields, type CourseMarks } from "@/lib/gpa";
import { CourseViewToggle, useCourseView } from "@/components/course-view-toggle";
import { useStudyPlanCatalog } from "@/lib/use-study-plan-catalog";
import type { Course, StudyPlan } from "@/types/studyPlan";

const STORAGE_KEY = "ntu-hub-gpa-grades-v2";
const LEGACY_STORAGE_KEY = "ntu-hub-bscs-2023-gpa-marks-v1";
const CHANGE_EVENT = "ntu:gpa-grades-changed";
const UNAVAILABLE_SNAPSHOT = "__ntu_hub_storage_unavailable__";

interface CalculatorCourse extends Course {
  id: string;
  grade: Grade | "";
  marks: string;
  assessmentMarks?: CourseMarks;
}

type SavedCourseSets = Record<string, CalculatorCourse[]>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCalculatorCourse(value: unknown): value is CalculatorCourse {
  if (!isRecord(value)) return false;
  const validCategory =
    value.category === undefined ||
    value.category === "lab" ||
    value.category === "elective" ||
    value.category === "non-credit";
  return (
    typeof value.id === "string" &&
    typeof value.code === "string" &&
    typeof value.title === "string" &&
    typeof value.creditHours === "number" &&
    Number.isFinite(value.creditHours) &&
    (value.grade === "" ||
      gradeScale.some((item) => item.value === value.grade)) &&
    typeof value.marks === "string" &&
    (value.assessmentMarks === undefined || isValidMarksSnapshot({ course: value.assessmentMarks })) &&
    validCategory
  );
}

function isSavedCourseSets(value: unknown): value is SavedCourseSets {
  return (
    isRecord(value) &&
    Object.values(value).every(
      (courses) =>
        Array.isArray(courses) && courses.every(isCalculatorCourse),
    )
  );
}

function subscribeToCourseSets(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(CHANGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(CHANGE_EVENT, onStoreChange);
  };
}

function getStoredCourseSnapshot() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved !== null) return saved;
    const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!legacy) return "{}";
    try {
      return JSON.stringify(migrateLegacyMarks(legacy));
    } catch (error) {
      if (error instanceof SyntaxError) return legacy;
      throw error;
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === "SecurityError") {
      return UNAVAILABLE_SNAPSHOT;
    }
    throw error;
  }
}

function getServerCourseSnapshot() {
  return "{}";
}

function readSavedCourseSets(snapshot: string): {
  sets: SavedCourseSets;
  error?: string;
  storageUnavailable?: boolean;
} {
  if (snapshot === UNAVAILABLE_SNAPSHOT) {
    return {
      sets: {},
      error: "Browser storage is blocked. Changes will remain in this session only.",
      storageUnavailable: true,
    };
  }
  try {
    const parsed: unknown = JSON.parse(snapshot);
    if (!isSavedCourseSets(parsed)) {
      return {
        sets: {},
        error: "Saved calculator data has an invalid format. Reset saved data to continue.",
      };
    }
    return { sets: parsed };
  } catch (error) {
    if (error instanceof SyntaxError) {
      return {
        sets: {},
        error: "Saved calculator data could not be read. Reset saved data to continue.",
      };
    }
    throw error;
  }
}

function migrateLegacyMarks(raw: string): SavedCourseSets {
  const legacy: unknown = JSON.parse(raw);
  if (!isRecord(legacy)) return {};
  const migrated: SavedCourseSets = {};
  for (const plan of bundledPlans) {
    for (const semester of plan.semesters) {
      const courses = buildSemesterCourses(plan, semester.number).map((course) => {
        const index = Number(course.id.split("-").pop());
        const oldMarks = legacy[getCourseKey(semester.number, index)];
        if (!isRecord(oldMarks)) return course;
        if (course.category === "lab") {
          return typeof oldMarks.total === "string" ? { ...course, marks: oldMarks.total } : course;
        }
        const assessmentMarks: CourseMarks = {};
        for (const { key } of theoryMarkFields) {
          if (typeof oldMarks[key] === "string") assessmentMarks[key] = oldMarks[key];
        }
        return { ...course, assessmentMarks };
      });
      migrated[`${plan.department}-${plan.batch}-${semester.number}`] = courses;
    }
  }
  return migrated;
}

function buildSemesterCourses(
  plan: StudyPlan,
  semesterNumber: number,
): CalculatorCourse[] {
  const semester = plan.semesters.find((item) => item.number === semesterNumber);
  return (semester?.courses ?? [])
    .map((course, index) => ({ course, index }))
    .filter(({ course }) => course.creditHours > 0)
    .map(({ course, index }) => ({
      ...course,
      id: course.id ?? `${plan.department}-${plan.batch}-${semesterNumber}-${index}`,
      grade: "",
      marks: "",
    }));
}

function readCourseScore(course: CalculatorCourse) {
  if (course.category !== "lab" && course.assessmentMarks !== undefined) {
    const evaluation = evaluateCourse(course, course.assessmentMarks);
    return { score: evaluation?.score ?? null, issue: evaluation?.issue };
  }
  const total = parseNumber(course.marks);
  if (course.marks.trim() && (total === null || total < 0 || total > 100)) {
    return { score: null, issue: "Marks must be between 0 and 100." };
  }
  return { score: total, issue: undefined };
}

function getCourseGrade(course: CalculatorCourse, mode: "grade" | "marks") {
  if (mode === "grade") return course.grade;
  const { score } = readCourseScore(course);
  return score === null ? "" : getGradeFromMarks(score);
}

function parseNumber(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatCredits(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function SelectField({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  const id = label.toLowerCase().replaceAll(" ", "-");
  return (
    <label className="block min-w-0" htmlFor={id}>
      <span className="mb-1.5 block text-xs font-medium text-slate-500">
        {label}
      </span>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
      >
        {children}
      </select>
    </label>
  );
}

function CourseEditor({
  course,
  mode,
  onChange,
  onRemove,
  disabled,
}: {
  course: CalculatorCourse;
  mode: "grade" | "marks";
  onChange: (update: Partial<CalculatorCourse>) => void;
  onRemove: () => void;
  disabled: boolean;
}) {
  const { score, issue } = readCourseScore(course);
  const grade = mode === "marks" ? (score === null ? "" : getGradeFromMarks(score)) : course.grade;
  const gradePoints = getGradePoints(grade);
  const markError = mode === "marks" && !!issue;

  return (
    <article id={"grade-" + course.id} className="hub-panel @container min-w-0 scroll-mt-24 rounded-2xl p-4">
      <div className="grid items-center gap-3 @md:grid-cols-[minmax(0,1fr)_minmax(9rem,12rem)]">
        <div className="min-w-0">
          <p className="break-words font-mono text-xs font-semibold text-blue-700">{course.code || "Course"} / {course.creditHours} Cr</p>
          <h3 className="mt-1 break-words text-base font-semibold text-slate-900">{course.title || "Untitled course"}</h3>
          {course.category && <p className="mt-1 text-xs capitalize text-slate-600">{course.category}</p>}
        </div>
          {mode === "grade" ? (
            <label className="block">
              <span className="mb-1.5 block text-[11px] font-medium text-slate-500">
                Final grade
              </span>
              <select
                value={course.grade}
                disabled={disabled}
                onChange={(event) =>
                  onChange({ grade: event.target.value as Grade | "" })
                }
                aria-label={`${course.title} final grade`}
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
              >
                <option value="">Select grade</option>
                {gradeScale.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label} ({item.points.toFixed(2)})
                  </option>
                ))}
              </select>
            </label>
          ) : course.category === "lab" ? (
            <label className="block">
              <span className="mb-1.5 block text-[11px] font-medium text-slate-500">
                Marks (out of 100)
              </span>
              <input
                type="number"
                data-mark-entry
                min={0}
                max={100}
                step="0.01"
                inputMode="decimal"
                value={course.marks}
                disabled={disabled}
                onChange={(event) => onChange({ marks: event.target.value })}
                aria-label={`${course.title} marks out of 100`}
                aria-invalid={markError}
                className={`h-10 w-full rounded-lg border bg-white px-3 text-sm font-medium text-slate-800 outline-none focus:ring-4 ${
                  markError
                    ? "border-rose-300 focus:border-rose-500 focus:ring-rose-100"
                    : "border-slate-200 focus:border-blue-500 focus:ring-blue-100"
                }`}
                placeholder="0–100"
              />
            </label>
          ) : (
            <fieldset className="min-w-0 @md:col-span-2">
              <legend className="sr-only">{course.title} assessment marks</legend>
              <div className="grid grid-cols-3 gap-2">
                {theoryMarkFields.map(({ key, label, maximum }) => (
                  <label key={key} className="min-w-0 text-[11px] font-medium text-slate-600">
                    {label} / {maximum}
                    <input
                      type="number"
                      data-mark-entry
                      min={0}
                      max={maximum}
                      step="0.01"
                      inputMode="decimal"
                      value={course.assessmentMarks?.[key] ?? ""}
                      onChange={event => onChange({
                        assessmentMarks: { ...course.assessmentMarks, [key]: event.target.value },
                      })}
                      disabled={disabled}
                      aria-label={`${course.title} ${label} marks out of ${maximum}`}
                      className="mt-1 block h-10 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    />
                  </label>
                ))}
              </div>
              {course.assessmentMarks === undefined && score !== null && (
                <p className="mt-2 text-xs text-slate-600">Saved total: {score}/100. Enter all three marks to use the breakdown.</p>
              )}
            </fieldset>
          )}
      </div>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
        {markError ? <p className="font-medium text-rose-700" role="alert">{issue}</p>
          : grade ? <p className="text-slate-600">{mode === "marks" && score !== null && `${score}/100 ? `}{grade} / {gradePoints?.toFixed(2)} points</p>
          : <span />}
        <details className="ml-auto w-fit [&[open]]:w-full">
          <summary className="w-fit cursor-pointer font-semibold text-blue-700">Edit course details</summary>
          <div className="mt-3 space-y-3 rounded-xl bg-slate-50 p-3">
          <div className="grid min-w-0 grid-cols-1 gap-2 @md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <label className="block min-w-0">
              <span className="mb-1 block text-xs text-slate-600">Course code</span>
              <input
                aria-label={`${course.title} course code`}
                disabled={disabled}
                value={course.code}
                onChange={(event) => onChange({ code: event.target.value })}
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs font-semibold text-slate-600 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </label>
            <label className="block min-w-0">
              <span className="mb-1 block text-xs text-slate-600">Course title</span>
              <input
                aria-label={`${course.title} course title`}
                disabled={disabled}
                value={course.title}
                onChange={(event) => onChange({ title: event.target.value })}
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-end gap-3">
          <label className="block w-28">
            <span className="mb-1.5 block text-[11px] font-medium text-slate-500">
              Credit hours
            </span>
            <input
              type="number"
              min={0}
              max={30}
              step="0.5"
              inputMode="decimal"
              value={course.creditHours}
              disabled={disabled}
              onChange={(event) =>
                onChange({
                  creditHours:
                    event.target.value === "" ? 0 : Number(event.target.value),
                })
              }
              aria-label={`${course.title} credit hours`}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
            />
          </label>
            <button type="button" onClick={onRemove} disabled={disabled}
              aria-label={`Remove ${course.title || "course"}`}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50">
              <Trash2 size={15} /> Remove
            </button>
          </div>
          </div>
        </details>
      </div>
    </article>
  );
}

export function GpaCalculator() {
  const params = useSearchParams();
  return <GpaCalculatorContent key={params.toString()} params={params} />;
}

function GpaCalculatorContent({ params }: { params: ReturnType<typeof useSearchParams> }) {
  const { plans, departments, isLoading, error: catalogError } =
    useStudyPlanCatalog();
  const [courseView, setCourseView] = useCourseView();
  const target = params.get("course");
  const initialPlan = plans[0];
  const [department, setDepartment] = useState(
    params.get("department") ?? initialPlan?.department ?? departments[0]?.id ?? "",
  );
  const [batch, setBatch] = useState(params.get("batch") ?? initialPlan?.batch ?? "");
  const [requestedSemester, setSemesterNumber] = useState(Number(params.get("semester")) || 1);
  const [mode, setMode] = useState<"grade" | "marks">(target ? "marks" : "grade");
  const [sessionCourseSets, setSessionCourseSets] =
    useState<SavedCourseSets>({});
  const [storageMessage, setStorageMessage] = useState("");
  const [previousCgpaInput, setPreviousCgpaInput] = useState("");
  const [previousCreditsInput, setPreviousCreditsInput] = useState("");
  const [targetCgpaInput, setTargetCgpaInput] = useState("");
  const [targetCurrentCgpaInput, setTargetCurrentCgpaInput] = useState("");
  const [targetCompletedCreditsInput, setTargetCompletedCreditsInput] =
    useState("");
  const [targetSemesterCreditsInput, setTargetSemesterCreditsInput] =
    useState("");

  const snapshot = useSyncExternalStore(
    subscribeToCourseSets,
    getStoredCourseSnapshot,
    getServerCourseSnapshot,
  );
  const storedState = useMemo(() => readSavedCourseSets(snapshot), [snapshot]);
  const activeDepartment = departments.some(item => item.id === department)
    ? department
    : plans[0]?.department ?? departments[0]?.id ?? "";
  const batches = useMemo(
    () => plans.filter(item => item.department === activeDepartment),
    [plans, activeDepartment],
  );
  const exactPlan = batches.find(item => item.batch === batch);
  const plan = exactPlan ?? batches[0];
  const semester = plan?.semesters.find(item => item.number === requestedSemester) ?? plan?.semesters[0];
  const semesterNumber = semester?.number ?? requestedSemester;
  const defaultCourses = useMemo(
    () => {
      const selectedPlan = batches.find(item => item.batch === batch) ?? batches[0];
      if (!selectedPlan) return [];
      const selectedSemester = selectedPlan.semesters.find(item => item.number === requestedSemester);
      return buildSemesterCourses(
        selectedPlan,
        selectedSemester?.number ?? selectedPlan.semesters[0]?.number ?? requestedSemester,
      );
    },
    [batches, batch, requestedSemester],
  );
  const storageEntryKey = plan
    ? `${plan.department}-${plan.batch}-${semesterNumber}`
    : "";
  const savedCourses =
    sessionCourseSets[storageEntryKey] ??
    storedState.sets[storageEntryKey];
  const linkedCourse = defaultCourses.find(c => c.id === target);
  const courses = useMemo(() => savedCourses && linkedCourse && !savedCourses.some(c => c.id === target)
    ? [...savedCourses, linkedCourse]
    : savedCourses ?? defaultCourses, [savedCourses, linkedCourse, target, defaultCourses]);
  useEffect(() => {
    if (!target || !plan) return;
    const el = document.getElementById("grade-"+target);
    el?.scrollIntoView({block:"center"});
    el?.querySelector<HTMLInputElement>('input[data-mark-entry]')?.focus({preventScroll:true});
  },[target,plan]);
  const storageNotice = storedState.error ?? storageMessage;
  const canEdit = !storedState.error || storedState.storageUnavailable;

  const hasInvalidCredits = courses.some(
    (course) =>
      !Number.isFinite(course.creditHours) ||
      course.creditHours < 0 ||
      course.creditHours > 30,
  );
  const totals = useMemo(
    () =>
      calculateGpa(
        courses.map((course) => ({
          creditHours:
            course.creditHours >= 0 && course.creditHours <= 30
              ? course.creditHours
              : 0,
          grade: getCourseGrade(course, mode),
        })),
      ),
    [courses, mode],
  );
  const totalSemesterCredits = courses.reduce(
    (sum, course) =>
      sum +
      (course.creditHours >= 0 && course.creditHours <= 30
        ? course.creditHours
        : 0),
    0,
  );
  const previousCgpa = parseNumber(previousCgpaInput);
  const previousCredits = parseNumber(previousCreditsInput);
  const projectedCgpa =
    previousCgpa !== null &&
    previousCgpa >= 0 &&
    previousCgpa <= 4 &&
    previousCredits !== null &&
    previousCredits >= 0
      ? calculateProjectedCgpa(
          previousCgpa,
          previousCredits,
          totals.qualityPoints,
          totals.creditHours,
        )
      : null;

  const targetCurrentCgpa = parseNumber(targetCurrentCgpaInput);
  const targetCompletedCredits = parseNumber(targetCompletedCreditsInput);
  const targetCgpa = parseNumber(targetCgpaInput);
  const targetSemesterCredits =
    parseNumber(targetSemesterCreditsInput) ?? totalSemesterCredits;
  const requiredSgpa =
    targetCurrentCgpa !== null &&
    targetCurrentCgpa >= 0 &&
    targetCurrentCgpa <= 4 &&
    targetCompletedCredits !== null &&
    targetCompletedCredits >= 0 &&
    targetCgpa !== null &&
    targetCgpa >= 0 &&
    targetCgpa <= 4 &&
    targetSemesterCredits > 0
      ? calculateRequiredSgpa(
          targetCurrentCgpa,
          targetCompletedCredits,
          targetCgpa,
          targetSemesterCredits,
        )
      : null;

  function updateCourse(id: string, update: Partial<CalculatorCourse>) {
    updateCourses((current) =>
      current.map((course) =>
        course.id === id ? { ...course, ...update } : course,
      ),
    );
  }

  function updateCourses(
    updater: (current: CalculatorCourse[]) => CalculatorCourse[],
  ) {
    if (!storageEntryKey || !canEdit) return;
    const updatedCourses = updater(courses);
    const updatedSets = {
      ...storedState.sets,
      ...sessionCourseSets,
      [storageEntryKey]: updatedCourses,
    };
    try {
      if (storedState.storageUnavailable) {
        setSessionCourseSets(updatedSets);
        setStorageMessage(
          "Browser storage is unavailable. Changes are kept for this session only.",
        );
        return;
      }
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedSets));
      setSessionCourseSets({});
      setStorageMessage("");
      window.dispatchEvent(new Event(CHANGE_EVENT));
    } catch (error) {
      if (
        error instanceof DOMException &&
        (error.name === "SecurityError" || error.name === "QuotaExceededError")
      ) {
        setSessionCourseSets(updatedSets);
        setStorageMessage(
          "Browser storage is unavailable. Changes are kept for this session only.",
        );
        return;
      }
      throw error;
    }
  }

  function addCourse() {
    const nextCustomNumber =
      courses.reduce((maximum, course) => {
        const match = /^custom-(\d+)$/.exec(course.id);
        return match ? Math.max(maximum, Number(match[1])) : maximum;
      }, 0) + 1;
    const id = `custom-${nextCustomNumber}`;
    updateCourses((current) => [
      ...current,
      {
        id,
        code: "CUSTOM",
        title: "Additional course",
        creditHours: 3,
        grade: "",
        marks: "",
      },
    ]);
  }

  function clearSavedCourses() {
    if (!window.confirm("Clear all saved GPA calculator entries?")) return;
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      setSessionCourseSets({});
      setStorageMessage("");
      window.dispatchEvent(new Event(CHANGE_EVENT));
    } catch (error) {
      if (error instanceof DOMException && error.name === "SecurityError") {
        setSessionCourseSets({ [storageEntryKey]: defaultCourses });
        setStorageMessage(
          "Browser storage is blocked. Entries were cleared for this session only.",
        );
        return;
      }
      throw error;
    }
  }

  function changeDepartment(nextDepartment: string) {
    const nextBatch = plans.find(
      (item) => item.department === nextDepartment,
    );
    setDepartment(nextDepartment);
    setBatch(nextBatch?.batch ?? "");
    setSemesterNumber(1);
  }

  if (isLoading && (!plan || (params.has("batch") && (!exactPlan || department !== activeDepartment)))) {
    return <p role="status" className="rounded-xl border bg-white p-5 text-sm text-slate-700">Loading your study plan...</p>;
  }

  if (!plan || !semester) {
    return (
      <div className="space-y-4">
        {catalogError && (
          <p
            className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
            role="status"
          >
            {catalogError}
          </p>
        )}
        <section className="rounded-2xl border border-slate-200 bg-white/85 p-4 shadow-sm sm:p-5">
          <div className="mb-4">
            <h2 className="font-semibold text-slate-900">Your study plan</h2>
            <p className="mt-1 text-xs text-slate-500">
              Choose a department to see whether its batch plan is available.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <SelectField
              label="Department"
              value={activeDepartment}
              onChange={changeDepartment}
            >
              {departments.length === 0 ? (
                <option value="">No departments available</option>
              ) : (
                departments.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))
              )}
            </SelectField>
            <div className="block min-w-0">
              <span className="mb-1.5 block text-xs font-medium text-slate-500">
                Batch
              </span>
              <div className="flex h-11 items-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-500">
                No batch plan available
              </div>
            </div>
          </div>
        </section>
        <div
          className="rounded-2xl border border-[#ead7aa] bg-white p-5 text-sm text-slate-700 shadow-sm"
          role="status"
        >
          {departments.length === 0
            ? "No active departments or study plans are available yet."
            : `An active batch plan has not been added for ${
                departments.find((item) => item.id === activeDepartment)
                  ?.label ?? "this department"
              } yet. An administrator can add its study plan.`}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {catalogError && (
        <p
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
          role="status"
        >
          {catalogError}
        </p>
      )}
      <section className="portal-hero relative overflow-hidden rounded-[26px] border border-[#761626] px-5 py-7 text-white sm:px-8 sm:py-9">
        <div className="pointer-events-none absolute -right-14 -top-32 size-72 rounded-full border border-[#ead7aa]/15" />
        <div className="pointer-events-none absolute -right-2 -top-16 size-52 rounded-full border border-white/10" />
        <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#ead7aa]/25 bg-white/10 px-3 py-1.5 text-xs font-medium text-[#f4e7c7]">
              <Sparkles size={14} /> Smart GPA calculator
            </span>
            <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
              Your grades, in clearer view.
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-white/80">
              Start with your official study plan, then tailor the courses to
              match your semester. Your entries stay on this device.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-xl border border-white/15 bg-white/10 px-3 py-2">
              Instant SGPA
            </span>
            <span className="rounded-xl border border-[#ead7aa]/30 bg-[#ead7aa]/15 px-3 py-2 text-[#f4e7c7]">
              Projected CGPA
            </span>
          </div>
        </div>
        <Calculator
          aria-hidden="true"
          className="pointer-events-none absolute -right-5 top-6 hidden size-48 text-white/[0.045] lg:block"
          strokeWidth={0.75}
        />
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white/85 p-4 shadow-sm sm:p-5">
        <div className="mb-4">
          <h2 className="font-semibold text-slate-900">Your study plan</h2>
          <p className="mt-1 text-xs text-slate-500">
            Semester courses fill automatically. Non-credit courses are left out.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <SelectField
            label="Department"
            value={activeDepartment}
            onChange={changeDepartment}
          >
            {departments.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Batch"
            value={plan.batch}
            onChange={(nextBatch) => setBatch(nextBatch)}
          >
            {batches.map((item) => (
              <option key={item.batch} value={item.batch}>
                {item.batchLabel}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Semester"
            value={String(semesterNumber)}
            onChange={(value) => setSemesterNumber(Number(value))}
          >
            {plan.semesters.map((item) => (
              <option key={item.number} value={item.number}>
                Semester {item.number}
              </option>
            ))}
          </SelectField>
        </div>
      </section>

      {storageNotice && (
        <div
          className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between"
          role="status"
        >
          <p>{storageNotice}</p>
          <button
            type="button"
            onClick={clearSavedCourses}
            className="inline-flex shrink-0 items-center gap-2 font-semibold text-amber-900 hover:text-amber-700"
          >
            <RotateCcw size={14} /> Reset saved data
          </button>
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(280px,0.8fr)]">
        <section className="min-w-0 space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white/80 p-4 shadow-sm sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div>
              <h2 className="font-semibold text-slate-900">
                Semester {semester.number}
                <span className="ml-2 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">
                  {formatCredits(totalSemesterCredits)} total credits
                </span>
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {totals.gradedCourses} of {courses.filter((course) => course.creditHours > 0).length} credit-bearing courses graded
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
            <CourseViewToggle view={courseView} onChange={setCourseView} />
              <div
                className="inline-flex self-start rounded-xl bg-slate-100 p-1"
                role="group"
                aria-label="Grade entry mode"
              >
                <button
                  type="button"
                  aria-pressed={mode === "grade"}
                  onClick={() => setMode("grade")}
                  className={`min-h-9 rounded-lg px-3 text-xs font-semibold transition ${
                    mode === "grade"
                      ? "bg-white text-blue-700 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Enter grades
                </button>
                <button
                  type="button"
                  aria-pressed={mode === "marks"}
                  onClick={() => setMode("marks")}
                  className={`min-h-9 rounded-lg px-3 text-xs font-semibold transition ${
                    mode === "marks"
                      ? "bg-white text-blue-700 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Enter marks
                </button>
              </div>
            </div>
          </div>

          {hasInvalidCredits && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">
              Credit hours must be between 0 and 30.
            </p>
          )}

          <AnimatePresence mode="wait">
            <motion.div
              key={`${plan.department}-${plan.batch}-${semester.number}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
              className={courseView === "grid" ? "grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,19rem),1fr))] gap-3" : "grid min-w-0 grid-cols-1 gap-3"}
              aria-label={`Semester ${semester.number} courses`}
            >
              {courses.map((course) => (
                <CourseEditor
                  key={course.id}
                  course={course}
                  mode={mode}
                  onChange={(update) => updateCourse(course.id, update)}
                  onRemove={() =>
                    updateCourses((current) =>
                      current.filter((item) => item.id !== course.id),
                    )
                  }
                  disabled={!canEdit}
                />
              ))}
            </motion.div>
          </AnimatePresence>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={addCourse}
              disabled={!canEdit}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#a51c30] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#8f182a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a51c30] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus size={16} /> Add course
            </button>
            <button
              type="button"
              onClick={clearSavedCourses}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
            >
              <RotateCcw size={15} /> Reset saved courses
            </button>
          </div>
        </section>

        <aside className="space-y-3 lg:sticky lg:top-24">
          <div
            className="rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50 via-white to-indigo-50 p-4 shadow-sm sm:p-5"
            aria-live="polite"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-blue-700">
                  Live semester result
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {totals.gradedCourses === totals.totalCourses
                    ? "All graded courses included"
                    : "Provisional · graded courses only"}
                </p>
              </div>
              <span className="grid size-10 place-items-center rounded-xl bg-white text-blue-700 shadow-sm">
                <Calculator size={19} />
              </span>
            </div>
            <p className="mt-4 text-5xl font-semibold tracking-tight text-slate-950">
              {totals.sgpa === null ? "—" : totals.sgpa.toFixed(2)}
            </p>
            <p className="mt-1 text-sm font-medium text-slate-600">SGPA / 4.00</p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-white bg-white/80 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  Total semester credits
                </p>
                <p className="mt-1 text-xl font-semibold text-slate-900">
                  {formatCredits(totalSemesterCredits)}
                </p>
              </div>
              <div className="rounded-xl border border-white bg-white/80 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  Quality points
                </p>
                <p className="mt-1 text-xl font-semibold text-slate-900">
                  {totals.qualityPoints.toFixed(2)}
                </p>
              </div>
            </div>
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-center gap-2">
              <BadgeCheck size={17} className="text-violet-700" />
              <h2 className="font-semibold text-slate-900">Projected CGPA</h2>
            </div>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              Combine your previous record with this semester’s graded credits.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-slate-500">
                  Previous CGPA
                </span>
                <input
                  type="number"
                  min={0}
                  max={4}
                  step="0.01"
                  value={previousCgpaInput}
                  onChange={(event) => setPreviousCgpaInput(event.target.value)}
                  placeholder="0.00"
                  className="h-10 w-full rounded-lg border border-slate-200 px-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-slate-500">
                  Completed credits
                </span>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={previousCreditsInput}
                  onChange={(event) => setPreviousCreditsInput(event.target.value)}
                  placeholder="e.g. 34"
                  className="h-10 w-full rounded-lg border border-slate-200 px-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                />
              </label>
            </div>
            <div className="mt-4 flex items-end justify-between gap-3 rounded-xl bg-violet-50 px-3.5 py-3">
              <div>
                <p className="text-[11px] font-medium text-violet-700">
                  New projected CGPA
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Based on {formatCredits(totals.creditHours)} graded credits
                </p>
              </div>
              <p className="text-2xl font-semibold text-slate-900">
                {projectedCgpa === null ? "—" : projectedCgpa.toFixed(2)}
              </p>
            </div>
            {(previousCgpa !== null &&
              (previousCgpa < 0 || previousCgpa > 4)) ||
            (previousCredits !== null && previousCredits < 0) ? (
              <p className="mt-2 text-xs text-rose-600" role="alert">
                CGPA must be 0–4.00 and completed credits cannot be negative.
              </p>
            ) : null}
          </section>
        </aside>
      </div>

      <section className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-sm sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-blue-700">
                Plan ahead
              </p>
              <h2 className="mt-1 text-lg font-semibold text-slate-900">
                What SGPA do you need?
              </h2>
            </div>
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700">
              <ShieldCheck size={18} />
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Enter your current CGPA, completed credits, and target. Current
            semester credits default to {formatCredits(totalSemesterCredits)}.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-500">
                Current CGPA
              </span>
              <input
                type="number"
                min={0}
                max={4}
                step="0.01"
                value={targetCurrentCgpaInput}
                onChange={(event) =>
                  setTargetCurrentCgpaInput(event.target.value)
                }
                placeholder="e.g. 3.20"
                className="h-10 w-full rounded-lg border border-slate-200 px-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-500">
                Completed credits
              </span>
              <input
                type="number"
                min={0}
                step="0.5"
                value={targetCompletedCreditsInput}
                onChange={(event) =>
                  setTargetCompletedCreditsInput(event.target.value)
                }
                placeholder="e.g. 34"
                className="h-10 w-full rounded-lg border border-slate-200 px-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-500">
                Semester credits
              </span>
              <input
                type="number"
                min={0.5}
                step="0.5"
                value={targetSemesterCreditsInput}
                onChange={(event) =>
                  setTargetSemesterCreditsInput(event.target.value)
                }
                placeholder={formatCredits(totalSemesterCredits)}
                className="h-10 w-full rounded-lg border border-slate-200 px-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-500">
                Target CGPA
              </span>
              <input
                type="number"
                min={0}
                max={4}
                step="0.01"
                value={targetCgpaInput}
                onChange={(event) => setTargetCgpaInput(event.target.value)}
                placeholder="e.g. 3.50"
                className="h-10 w-full rounded-lg border border-slate-200 px-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
              />
            </label>
          </div>
          <div
            className={`mt-4 rounded-xl px-4 py-3 text-sm ${
              requiredSgpa === null
                ? "bg-slate-50 text-slate-500"
                : requiredSgpa > 4
                  ? "bg-rose-50 text-rose-800"
                  : requiredSgpa < 0
                    ? "bg-emerald-50 text-emerald-800"
                    : "bg-emerald-50 text-emerald-800"
            }`}
            aria-live="polite"
          >
            {requiredSgpa === null ? (
              <p>Enter valid values to see the SGPA you need this semester.</p>
            ) : requiredSgpa > 4 ? (
              <p>
                <strong>Above the 4.00 limit.</strong> This target is not
                achievable in one semester with these credits.
              </p>
            ) : requiredSgpa < 0 ? (
              <p>
                <strong>Target already secured.</strong> Your current CGPA is
                high enough to meet it after this semester.
              </p>
            ) : (
              <p>
                You need an SGPA of{" "}
                <strong>{requiredSgpa.toFixed(2)}</strong> this semester
                {requiredSgpa === 4 ? " — the maximum possible." : " to reach your target."}
              </p>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-indigo-50/80 to-white p-4 shadow-sm sm:p-5">
          <div className="flex items-center gap-2 text-indigo-700">
            <Check size={17} />
            <h2 className="font-semibold text-slate-900">Grade point guide</h2>
          </div>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Marks convert automatically using the scale below. The A+ / A band
            begins at 85%, as requested.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {gradeScale.map((item, index) => {
              const previous = gradeScale[index - 1];
              const range =
                index === 0
                  ? "85–100"
                  : index === gradeScale.length - 1
                    ? "0–39"
                    : `${item.minimum}–${(previous?.minimum ?? 1) - 1}`;
              return (
                <div
                  key={item.value}
                  className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-xs shadow-sm"
                >
                  <span className="font-bold text-slate-800">{item.label}</span>
                  <span className="text-slate-500">
                    {range} · {item.points.toFixed(2)}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-[11px] leading-5 text-slate-500">
            Confirm conversion bands with your department before using this
            estimate for official academic decisions.
          </p>
        </div>
      </section>

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
        <p>
          SGPA is weighted by credit hours. Non-credit courses are excluded;
          ungraded courses do not contribute until you enter a result.
        </p>
        <p className="inline-flex shrink-0 items-center gap-1.5 font-medium text-emerald-700">
          <Check size={13} /> Saved automatically on this device
        </p>
      </div>
    </div>
  );
}
