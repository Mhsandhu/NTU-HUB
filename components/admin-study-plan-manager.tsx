"use client";

import {
  Archive,
  BookOpen,
  Check,
  CirclePlus,
  FileUp,
  LoaderCircle,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { compareImport, courseAliases, identifyCourses } from "@/lib/course-identity";
import { extractStudyPlanPdf } from "@/lib/extract-study-plan-pdf";
import { studyPlans } from "@/lib/studyPlans";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { STUDY_PLAN_CATALOG_CHANGED_EVENT } from "@/lib/use-study-plan-catalog";
import type { StudyPlanPdfExtraction } from "@/lib/study-plan-pdf-parser";
import type {
  Course,
  CourseCategory,
  Semester,
  StudyPlan,
} from "@/types/studyPlan";

type DepartmentRow = {
  code: string;
  label: string;
  is_active: boolean;
};

type PlanRow = {
  id: string;
  department_code: string;
  batch: string;
  batch_label: string;
  total_credit_hours: number;
  semesters: Semester[];
  internship: StudyPlan["internship"];
  source: string;
  is_active: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) return error.message;
  if (isRecord(error)) {
    const parts = [error.message, error.details, error.hint, error.code]
      .filter((part): part is string => typeof part === "string" && Boolean(part))
      .join(" · ");
    if (parts) return parts;
  }
  return fallback;
}

function isDepartmentRow(value: unknown): value is DepartmentRow {
  return (
    isRecord(value) &&
    typeof value.code === "string" &&
    typeof value.label === "string" &&
    typeof value.is_active === "boolean"
  );
}

function isCourse(value: unknown): value is Course {
  if (!isRecord(value)) return false;
  const category = value.category;
  return (
    typeof value.code === "string" &&
    typeof value.title === "string" &&
    typeof value.creditHours === "number" &&
    Number.isFinite(value.creditHours) &&
    value.creditHours >= 0 &&
    (category === undefined ||
      category === "lab" ||
      category === "elective" ||
      category === "non-credit")
  );
}

function isCourseCategory(value: string): value is CourseCategory {
  return value === "lab" || value === "elective" || value === "non-credit";
}

function isSemesters(value: unknown): value is Semester[] {
  return (
    Array.isArray(value) &&
    value.every(
      (semester) =>
        isRecord(semester) &&
        typeof semester.number === "number" &&
        Number.isInteger(semester.number) &&
        semester.number >= 1 &&
        semester.number <= 8 &&
        Array.isArray(semester.courses) &&
        semester.courses.every(isCourse),
    )
  );
}

function isInternship(value: unknown): value is StudyPlan["internship"] {
  return (
    isRecord(value) &&
    typeof value.title === "string" &&
    typeof value.description === "string" &&
    typeof value.creditHours === "number" &&
    Number.isFinite(value.creditHours) &&
    value.creditHours >= 0
  );
}

function isPlanRow(value: unknown): value is PlanRow {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.department_code === "string" &&
    typeof value.batch === "string" &&
    typeof value.batch_label === "string" &&
    typeof value.total_credit_hours === "number" &&
    Number.isFinite(value.total_credit_hours) &&
    value.total_credit_hours >= 0 &&
    isSemesters(value.semesters) &&
    isInternship(value.internship) &&
    typeof value.source === "string" &&
    typeof value.is_active === "boolean"
  );
}

function toStudyPlan(row: PlanRow, departmentLabel: string): StudyPlan {
  return {
    department: row.department_code,
    departmentLabel,
    batch: row.batch,
    batchLabel: row.batch_label,
    totalCreditHours: row.total_credit_hours,
    semesters: identifyCourses(row.semesters, row.department_code, row.batch),
    internship: row.internship,
    source: row.source,
  };
}

function cloneSemesters(semesters: Semester[]): Semester[] {
  return semesters.map((semester) => ({
    number: semester.number,
    courses: semester.courses.map((course) => ({ ...course })),
  }));
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  min,
  step,
  placeholder,
}: {
  label: string;
  value: string | number;
  onChange: (value: string) => void;
  type?: "text" | "number";
  min?: number;
  step?: number;
  placeholder?: string;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-xs font-medium text-slate-600">
        {label}
      </span>
      <input
        type={type}
        min={min}
        step={step}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
      />
    </label>
  );
}

export function AdminStudyPlanManager() {
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [draft, setDraft] = useState<StudyPlan | null>(null);
  const [draftDepartment, setDraftDepartment] = useState("");
  const [draftBatch, setDraftBatch] = useState("");
  const [draftBatchLabel, setDraftBatchLabel] = useState("");
  const [draftSource, setDraftSource] = useState("");
  const [draftIsActive, setDraftIsActive] = useState(true);
  const [newDepartmentCode, setNewDepartmentCode] = useState("");
  const [newDepartmentLabel, setNewDepartmentLabel] = useState("");
  const [editingDepartmentCode, setEditingDepartmentCode] = useState("");
  const [editingDepartmentLabel, setEditingDepartmentLabel] = useState("");
  const [newPlanDepartment, setNewPlanDepartment] = useState("");
  const [newPlanBatch, setNewPlanBatch] = useState("");
  const [newPlanBatchLabel, setNewPlanBatchLabel] = useState("");
  const [templatePlanId, setTemplatePlanId] = useState("");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfExtraction, setPdfExtraction] =
    useState<StudyPlanPdfExtraction | null>(null);
  const [pdfError, setPdfError] = useState("");
  const [isParsingPdf, setIsParsingPdf] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const selectedPlanIdRef = useRef("");
  const [review, setReview] = useState<{planId:string; file:File; url:string; changes:string[]} | null>(null);
  const pdfUrl = review?.url;
  useEffect(() => () => { if (pdfUrl) URL.revokeObjectURL(pdfUrl); }, [pdfUrl]);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const pdfParseRunRef = useRef(0);
  const bundledPlan = studyPlans[0];
  const hasBundledPlan = plans.some(
    (plan) =>
      plan.department_code === bundledPlan?.department &&
      plan.batch === bundledPlan?.batch,
  );

  function selectPlan(row: PlanRow, departmentRows = departments) {
    selectedPlanIdRef.current = row.id;
    setSelectedPlanId(row.id);
    const department = departmentRows.find(
      (item) => item.code === row.department_code,
    );
    setDraft(toStudyPlan(row, department?.label ?? row.department_code));
    setDraftDepartment(row.department_code);
    setDraftBatch(row.batch);
    setDraftBatchLabel(row.batch_label);
    setDraftSource(row.source);
    setDraftIsActive(row.is_active);
  }

  const loadCatalog = useCallback(async () => {
    if (!supabase) {
      return;
    }

    try {
      const [departmentResult, planResult] = await Promise.all([
        supabase
          .from("study_plan_departments")
          .select("code,label,is_active")
          .order("label"),
        supabase
          .from("study_plans")
          .select(
            "id,department_code,batch,batch_label,total_credit_hours,semesters,internship,source,is_active",
          )
          .order("department_code")
          .order("batch"),
      ]);
      if (departmentResult.error) throw departmentResult.error;
      if (planResult.error) throw planResult.error;
      if (
        !Array.isArray(departmentResult.data) ||
        !departmentResult.data.every(isDepartmentRow) ||
        !Array.isArray(planResult.data) ||
        !planResult.data.every(isPlanRow)
      ) {
        throw new Error(
          "Supabase returned unexpected study-plan data. Re-run the latest schema.sql.",
        );
      }

      setDepartments(departmentResult.data);
      setPlans(planResult.data);
      const selected =
        planResult.data.find(
          (plan) => plan.id === selectedPlanIdRef.current,
        ) ?? planResult.data[0];
      if (selected) {
        selectedPlanIdRef.current = selected.id;
        setSelectedPlanId(selected.id);
        const department = departmentResult.data.find(
          (item) => item.code === selected.department_code,
        );
        setDraft(toStudyPlan(selected, department?.label ?? selected.department_code));
        setDraftDepartment(selected.department_code);
        setDraftBatch(selected.batch);
        setDraftBatchLabel(selected.batch_label);
        setDraftSource(selected.source);
        setDraftIsActive(selected.is_active);
      } else {
        selectedPlanIdRef.current = "";
        setSelectedPlanId("");
        setDraft(null);
      }
      setError("");
    } catch (loadError) {
      setError(
        `Could not load academic data: ${getErrorMessage(loadError, "Please try again.")}`,
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadCatalog(), 0);
    return () => window.clearTimeout(timer);
  }, [loadCatalog]);

  function updateCourse(
    semesterNumber: number,
    courseIndex: number,
    field: "code" | "title" | "creditHours" | "category",
    value: string,
  ) {
    setDraft((current) => {
      if (!current) return current;
      return {
        ...current,
        semesters: current.semesters.map((semester) =>
          semester.number !== semesterNumber
            ? semester
            : {
                ...semester,
                courses: semester.courses.map((course, index) => {
                  if (index !== courseIndex) return course;
                  if (field === "creditHours") {
                    return { ...course, needsCreditReview: value === "", creditHours: Number(value) || 0 };
                  }
                  if (field === "category") {
                    if (!value) {
                      const courseWithoutCategory = { ...course };
                      delete courseWithoutCategory.category;
                      return courseWithoutCategory;
                    }
                    if (isCourseCategory(value)) {
                      return { ...course, category: value };
                    }
                    return course;
                  }
                  return { ...course, [field]: value };
                }),
              },
        ),
      };
    });
  }

  function addCourse(semesterNumber: number) {
    setDraft((current) =>
      current
        ? {
            ...current,
            semesters: current.semesters.map((semester) =>
              semester.number === semesterNumber
                ? {
                    ...semester,
                    courses: [
                      ...semester.courses,
                      { id: crypto.randomUUID(), code: "", title: "", creditHours: 3 },
                    ],
                  }
                : semester,
            ),
          }
        : current,
    );
  }

  function removeCourse(semesterNumber: number, courseIndex: number) {
    setDraft((current) =>
      current
        ? {
            ...current,
            semesters: current.semesters.map((semester) =>
              semester.number === semesterNumber
                ? {
                    ...semester,
                    courses: semester.courses.filter(
                      (_, index) => index !== courseIndex,
                    ),
                  }
                : semester,
            ),
          }
        : current,
    );
  }

  async function addDepartment() {
    if (!supabase || isSaving) return;
    const code = newDepartmentCode.trim().toLowerCase();
    const label = newDepartmentLabel.trim();
    if (!/^[a-z0-9][a-z0-9_-]{1,39}$/.test(code) || !label) {
      setError("Enter a department code (2–40 letters/numbers) and a name.");
      return;
    }

    setIsSaving(true);
    setError("");
    setNotice("");
    try {
      const { error: insertError } = await supabase
        .from("study_plan_departments")
        .insert({ code, label });
      if (insertError) throw insertError;
      setNewDepartmentCode("");
      setNewDepartmentLabel("");
      setNotice(`${label} department added.`);
      await loadCatalog();
      window.dispatchEvent(new Event(STUDY_PLAN_CATALOG_CHANGED_EVENT));
    } catch (saveError) {
      setError(`Could not add department: ${getErrorMessage(saveError, "Please try again.")}`);
    } finally {
      setIsSaving(false);
    }
  }

  async function saveDepartment(department: DepartmentRow) {
    if (!supabase || isSaving) return;
    const label = editingDepartmentLabel.trim();
    if (!label) {
      setError("A department name cannot be empty.");
      return;
    }

    setIsSaving(true);
    setError("");
    setNotice("");
    try {
      const { data, error: updateError } = await supabase
        .from("study_plan_departments")
        .update({ label, updated_at: new Date().toISOString() })
        .eq("code", department.code)
        .select("code")
        .single();
      if (updateError) throw updateError;
      if (!data) throw new Error("The department update was not confirmed.");
      setEditingDepartmentCode("");
      setNotice(`${label} department updated.`);
      await loadCatalog();
      window.dispatchEvent(new Event(STUDY_PLAN_CATALOG_CHANGED_EVENT));
    } catch (saveError) {
      setError(`Could not update department: ${getErrorMessage(saveError, "Please try again.")}`);
    } finally {
      setIsSaving(false);
    }
  }

  async function toggleDepartment(department: DepartmentRow) {
    if (!supabase || isSaving) return;
    const nextActive = !department.is_active;
    const confirmed = window.confirm(
      nextActive
        ? `Restore ${department.label} and its active study plans?`
        : `Archive ${department.label}? Its plans will be hidden from students and can be restored later.`,
    );
    if (!confirmed) return;

    setIsSaving(true);
    setError("");
    setNotice("");
    try {
      const { data, error: updateError } = await supabase
        .from("study_plan_departments")
        .update({ is_active: nextActive, updated_at: new Date().toISOString() })
        .eq("code", department.code)
        .select("code")
        .single();
      if (updateError) throw updateError;
      if (!data) throw new Error("The department update was not confirmed.");
      setNotice(
        `${department.label} ${nextActive ? "restored" : "archived"}.`,
      );
      await loadCatalog();
      window.dispatchEvent(new Event(STUDY_PLAN_CATALOG_CHANGED_EVENT));
    } catch (saveError) {
      setError(`Could not update department: ${getErrorMessage(saveError, "Please try again.")}`);
    } finally {
      setIsSaving(false);
    }
  }

  async function createPlan() {
    if (!supabase || isSaving) return;
    const department = departments.find(
      (item) => item.code === newPlanDepartment && item.is_active,
    );
    const batch = newPlanBatch.trim().toLowerCase();
    const batchLabel = newPlanBatchLabel.trim();
    if (!department || !/^[a-z0-9][a-z0-9_-]{1,39}$/.test(batch) || !batchLabel) {
      setError("Choose a department and enter a valid batch code and label.");
      return;
    }

    const template = plans.find((plan) => plan.id === templatePlanId);
    const templatePlan = template
      ? toStudyPlan(
          template,
          departments.find((item) => item.code === template.department_code)
            ?.label ?? template.department_code,
        )
      : null;
    const semesters = templatePlan
      ? cloneSemesters(templatePlan.semesters).map(s => ({ ...s, courses: s.courses.map(c => ({ ...c, id: crypto.randomUUID() })) }))
      : Array.from({ length: 8 }, (_, index) => ({
          number: index + 1,
          courses: [],
        }));
    const internship = templatePlan
      ? { ...templatePlan.internship }
      : {
          title: "Industrial Internship",
          description: "",
          creditHours: 1,
        };

    setIsSaving(true);
    setError("");
    setNotice("");
    try {
      const { data, error: insertError } = await supabase
        .from("study_plans")
        .insert({
          department_code: department.code,
          batch,
          batch_label: batchLabel,
          total_credit_hours: templatePlan?.totalCreditHours ?? 0,
          semesters,
          internship,
          source: templatePlan?.source ?? "",
          is_active: false,
        })
        .select("*")
        .single();
      if (insertError) throw insertError;
      if (!isPlanRow(data)) {
        throw new Error("Supabase did not return the saved plan.");
      }
      setNotice(
        `${batchLabel} created as a draft. Edit its courses, then enable “Visible to students” and save when ready.`,
      );
      setNewPlanBatch("");
      setNewPlanBatchLabel("");
      setTemplatePlanId("");
      await loadCatalog();
      selectPlan(data);
      window.dispatchEvent(new Event(STUDY_PLAN_CATALOG_CHANGED_EVENT));
    } catch (saveError) {
      setError(`Could not create study plan: ${getErrorMessage(saveError, "Please try again.")}`);
    } finally {
      setIsSaving(false);
    }
  }

  async function readStudyPlanPdf(file: File | undefined) {
    const parseRun = ++pdfParseRunRef.current;
    setPdfFile(file ?? null);
    setPdfExtraction(null);
    setPdfError("");
    setIsParsingPdf(Boolean(file));
    if (!file) return;

    try {
      const extraction = await extractStudyPlanPdf(file);
      if (parseRun === pdfParseRunRef.current) {
        setPdfExtraction(extraction);
        if (newPlanDepartment && /^[a-z0-9][a-z0-9_-]{1,39}$/.test(newPlanBatch.trim().toLowerCase()) && newPlanBatchLabel.trim()) {
          await createPlanFromPdf(file, extraction);
        }
      }
    } catch (parseError) {
      if (parseRun === pdfParseRunRef.current) {
        setPdfError(
          getErrorMessage(
            parseError,
            "Could not read this PDF. Try another text-based study-plan PDF.",
          ),
        );
      }
    } finally {
      if (parseRun === pdfParseRunRef.current) {
        setIsParsingPdf(false);
        if (pdfInputRef.current) pdfInputRef.current.value = "";
      }
    }
  }

  async function createPlanFromPdf(file = pdfFile, extraction = pdfExtraction) {
    if (!supabase || isSaving || !file || !extraction) return;
    const department = departments.find(
      (item) => item.code === newPlanDepartment && item.is_active,
    );
    const batch = newPlanBatch.trim().toLowerCase();
    const batchLabel = newPlanBatchLabel.trim();
    if (!department || !/^[a-z0-9][a-z0-9_-]{1,39}$/.test(batch) || !batchLabel) {
      setPdfError("Choose a department and enter a valid batch code and label.");
      return;
    }

    const totalCreditHours =
      extraction.semesters.reduce(
        (total, semester) =>
          total +
          semester.courses.reduce(
            (semesterTotal, course) => semesterTotal + course.creditHours,
            0,
          ),
        0,
      ) + extraction.internship.creditHours;

    setIsSaving(true);
    setError("");
    setNotice("");
    setPdfError("");
    try {
      const { data, error: insertError } = await supabase
        .from("study_plans")
        .insert({
          department_code: department.code,
          batch,
          batch_label: batchLabel,
          total_credit_hours: totalCreditHours,
          semesters: identifyCourses(extraction.semesters, department.code, batch),
          internship: extraction.internship,
          source: `Imported from PDF: ${file.name}`,
          is_active: false,
        })
        .select("*")
        .single();
      if (insertError?.code === "23505") throw new Error("This batch already exists in the department. Open its plan or choose another batch code.");
      if (insertError) throw insertError;
      if (!isPlanRow(data)) {
        throw new Error("Supabase did not return the imported study plan.");
      }

      setNotice(
        `${batchLabel} created as a draft from ${file.name}. ${extraction.warnings.length ? extraction.warnings.join(" ") : "Review the extracted subjects."} Then enable “Visible to students” and save when ready.`,
      );
      setNewPlanBatch("");
      setNewPlanBatchLabel("");
      setTemplatePlanId("");
      setReview({planId:data.id, file, url:URL.createObjectURL(file), changes:[]});
      setPdfFile(null);
      setPdfExtraction(null);
      if (pdfInputRef.current) pdfInputRef.current.value = "";
      await loadCatalog();
      selectPlan(data);
      window.dispatchEvent(new Event(STUDY_PLAN_CATALOG_CHANGED_EVENT));
    } catch (saveError) {
      setPdfError(
        `Could not create study plan from PDF: ${getErrorMessage(saveError, "Please try again.")}`,
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function importBundledPlan() {
    if (!supabase || isSaving || hasBundledPlan) return;
    const plan = bundledPlan;
    if (!plan) return;

    setIsSaving(true);
    setError("");
    setNotice("");
    try {
      const { error: departmentError } = await supabase
        .from("study_plan_departments")
        .upsert(
          { code: plan.department, label: plan.departmentLabel },
          { onConflict: "code", ignoreDuplicates: true },
        );
      if (departmentError) throw departmentError;

      const { data, error: planError } = await supabase
        .from("study_plans")
        .insert({
          department_code: plan.department,
          batch: plan.batch,
          batch_label: plan.batchLabel,
          total_credit_hours: plan.totalCreditHours,
          semesters: plan.semesters,
          internship: plan.internship,
          source: plan.source,
          is_active: true,
        })
        .select("*")
        .single();
      if (planError) throw planError;
      if (!isPlanRow(data)) {
        throw new Error("Supabase did not return the imported plan.");
      }
      setNotice("The BSCS Batch 2023–27 plan is now editable here.");
      await loadCatalog();
      selectPlan(data, [
        ...departments.filter((department) => department.code !== plan.department),
        {
          code: plan.department,
          label: plan.departmentLabel,
          is_active: true,
        },
      ]);
      window.dispatchEvent(new Event(STUDY_PLAN_CATALOG_CHANGED_EVENT));
    } catch (saveError) {
      setError(`Could not import the starter plan: ${getErrorMessage(saveError, "Please try again.")}`);
    } finally {
      setIsSaving(false);
    }
  }

  async function reviewReplacement(file: File, planId: string, current: StudyPlan) {
    setIsParsingPdf(true);
    setError("");
    try {
      const extraction = await extractStudyPlanPdf(file);
      if (selectedPlanIdRef.current !== planId) return;
      const { semesters, changes } = compareImport(current.semesters, extraction.semesters);
      setDraft({...current, semesters, internship: extraction.internship, totalCreditHours: semesters.reduce((sum,s)=>sum+s.courses.reduce((n,c)=>n+c.creditHours,0),extraction.internship.creditHours)});
      setReview({planId,file,url:URL.createObjectURL(file),changes});
      setDraftSource(`Imported from PDF: ${file.name}`);
      setNotice(["Review the proposed changes below before saving.", ...extraction.warnings].join(" "));
    } catch (err) {
      setError(getErrorMessage(err,"Could not read the replacement PDF."));
    } finally {
      setIsParsingPdf(false);
    }
  }

  async function savePlan() {
    if (!supabase || !draft || !selectedPlanId || isSaving) return;
    const department = departments.find(
      (item) => item.code === draftDepartment && item.is_active,
    );
    const batch = draftBatch.trim().toLowerCase();
    const batchLabel = draftBatchLabel.trim();
    if (draftIsActive && draft.semesters.some(s => s.courses.some(c=>c.needsCreditReview) || (s.reportedCredits !== undefined && s.reportedCredits !== s.courses.reduce((n,c)=>n+c.creditHours,0)))) {
      setError("Resolve flagged credit hours and semester totals before publishing.");
      return;
    }
    const semesterNumbers = draft.semesters.map((semester) => semester.number);
    const hasInvalidCourse = draft.semesters.some((semester) =>
      semester.courses.some(
        (course) =>
          !course.code.trim() ||
          !course.title.trim() ||
          !Number.isFinite(course.creditHours) ||
          course.creditHours < 0,
      ),
    );
    if (
      !department ||
      !/^[a-z0-9][a-z0-9_-]{1,39}$/.test(batch) ||
      !batchLabel ||
      new Set(semesterNumbers).size !== semesterNumbers.length ||
      hasInvalidCourse
    ) {
      setError(
        "Check the department, batch details, semester numbers, and every course code, title, and credit value.",
      );
      return;
    }

    setIsSaving(true);
    setError("");
    setNotice("");
    try {
      const { data, error: updateError } = await supabase
        .from("study_plans")
        .update({
          department_code: department.code,
          batch,
          batch_label: batchLabel,
          total_credit_hours: draft.totalCreditHours,
          semesters: draft.semesters.map(s=>({...s,courses:s.courses.map(c=>{
            const original = plans.find(p=>p.id===selectedPlanId);
            const old = original && identifyCourses(original.semesters,original.department_code,original.batch).find(term=>term.number===s.number)?.courses.find(row=>row.id===c.id);
            return {...c,previousCodes:courseAliases(old ?? c,c.code)};
          })})),
          internship: draft.internship,
          source: draftSource.trim(),
          is_active: draftIsActive,
          updated_at: new Date().toISOString(),
        })
        .eq("id", selectedPlanId)
        .select("id")
        .single();
      if (updateError) throw updateError;
      if (!data) throw new Error("The plan update was not confirmed.");
      setNotice(`${batchLabel} study plan saved.`);
      await loadCatalog();
      window.dispatchEvent(new Event(STUDY_PLAN_CATALOG_CHANGED_EVENT));
    } catch (saveError) {
      setError(`Could not save study plan: ${getErrorMessage(saveError, "Please try again.")}`);
    } finally {
      setIsSaving(false);
    }
  }

  async function deletePlan(plan: PlanRow) {
    if (!supabase || isSaving) return;
    const name = `${plan.department_code.toUpperCase()} ? ${plan.batch_label}`;
    if (!window.confirm(`Permanently delete ${name} and its semester courses? This cannot be undone.`)) return;

    setIsSaving(true);
    setError("");
    setNotice("");
    try {
      const { error } = await supabase.from("study_plans")
        .delete()
        .eq("id", plan.id)
        .select("id")
        .single();
      if (error) throw error;
      setNotice(`${name} deleted.`);
      await loadCatalog();
      window.dispatchEvent(new Event(STUDY_PLAN_CATALOG_CHANGED_EVENT));
    } catch (error) {
      setError(`Could not delete study plan: ${getErrorMessage(error, "Please try again.")}`);
    } finally {
      setIsSaving(false);
    }
  }

  if (!isSupabaseConfigured || !supabase) {
    return (
      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
        Connect Supabase before managing academic plans.
      </section>
    );
  }

  return (
    <div className="space-y-5">
      <header className="hub-panel admin-workspace-header rounded-3xl p-5 sm:p-7">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">
          Academic setup
        </p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          Departments & study plans
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Add departments and batches, edit every subject, and delete old plans.
          Saved changes appear in the student study plan, course search, GPA
          calculator, and upload form.
        </p>
      </header>

      {error && (
        <p
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          role="alert"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          role="status"
        >
          {notice}
        </p>
      )}

      {isLoading ? (
        <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-slate-500">
          <LoaderCircle size={18} className="animate-spin" />
          Loading academic data…
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              ["Departments", departments.length],
              ["Study plans", plans.length],
              [
                "Courses",
                plans.reduce(
                  (count, plan) =>
                    count +
                    plan.semesters.reduce(
                      (semesterCount, semester) =>
                        semesterCount + semester.courses.length,
                      0,
                    ),
                  0,
                ),
              ],
            ].map(([label, count]) => (
              <article
                key={label}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <p className="text-sm text-slate-500">{label}</p>
                <p className="mt-2 text-2xl font-semibold text-slate-900">
                  {count}
                </p>
              </article>
            ))}
          </div>

          <section className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div>
                <h3 className="font-semibold text-slate-900">Departments</h3>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Departments with active plans are available to students.
                  Archiving hides them without deleting their data.
                </p>
              </div>
              <div className="space-y-2">
                {departments.map((department) => (
                  <div
                    key={department.code}
                    className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                  >
                    {editingDepartmentCode === department.code ? (
                      <>
                        <input
                          value={editingDepartmentLabel}
                          onChange={(event) =>
                            setEditingDepartmentLabel(event.target.value)
                          }
                          aria-label={`Edit ${department.label} name`}
                          className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-sm outline-none focus:border-blue-500"
                        />
                        <button
                          type="button"
                          onClick={() => void saveDepartment(department)}
                          disabled={isSaving}
                          className="grid size-9 place-items-center rounded-lg bg-blue-700 text-white disabled:opacity-50"
                          aria-label="Save department name"
                        >
                          <Check size={16} />
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-slate-800">
                            {department.label}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500">
                            {department.code}
                            {!department.is_active && " · archived"}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDepartmentCode(department.code);
                            setEditingDepartmentLabel(department.label);
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleDepartment(department)}
                          disabled={isSaving}
                          className="grid size-9 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                          aria-label={
                            department.is_active
                              ? `Archive ${department.label}`
                              : `Restore ${department.label}`
                          }
                        >
                          {department.is_active ? (
                            <Archive size={15} />
                          ) : (
                            <RotateCcw size={15} />
                          )}
                        </button>
                      </>
                    )}
                  </div>
                ))}
                {!departments.length && (
                  <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">
                    No departments yet. Add one below.
                  </p>
                )}
              </div>
              <div className="grid gap-2 border-t border-slate-100 pt-4 sm:grid-cols-[0.8fr_1.2fr_auto]">
                <input
                  value={newDepartmentCode}
                  onChange={(event) => setNewDepartmentCode(event.target.value)}
                  placeholder="Code (e.g. bsee)"
                  aria-label="New department code"
                  className="h-10 min-w-0 rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-blue-500"
                />
                <input
                  value={newDepartmentLabel}
                  onChange={(event) => setNewDepartmentLabel(event.target.value)}
                  placeholder="Department name"
                  aria-label="New department name"
                  className="h-10 min-w-0 rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => void addDepartment()}
                  disabled={isSaving}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  <CirclePlus size={15} /> Add
                </button>
              </div>
            </div>

            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div>
                <h3 className="font-semibold text-slate-900">New batch plan</h3>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Create the plan manually or import courses from a searchable
                  PDF. Both methods create a draft for review.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-slate-600">
                    Department
                  </span>
                  <select
                    value={newPlanDepartment}
                    onChange={(event) =>
                      setNewPlanDepartment(event.target.value)
                    }
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-500"
                  >
                    <option value="">Select department</option>
                    {departments
                      .filter((department) => department.is_active)
                      .map((department) => (
                        <option key={department.code} value={department.code}>
                          {department.label}
                        </option>
                      ))}
                  </select>
                </label>
                <Field
                  label="Batch code"
                  value={newPlanBatch}
                  onChange={setNewPlanBatch}
                  placeholder="e.g. 2024-28"
                />
                <Field
                  label="Batch label"
                  value={newPlanBatchLabel}
                  onChange={setNewPlanBatchLabel}
                  placeholder="e.g. Batch 2024–28"
                />
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-slate-600">
                    Copy curriculum from
                  </span>
                  <select
                    value={templatePlanId}
                    onChange={(event) => setTemplatePlanId(event.target.value)}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-500"
                  >
                    <option value="">Start with empty semesters</option>
                    {plans.map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {plan.department_code.toUpperCase()} · {plan.batch_label}
                        {!plan.is_active ? " (hidden)" : ""}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <button
                type="button"
                onClick={() => void createPlan()}
                disabled={isSaving || isParsingPdf || !departments.some((item) => item.is_active)}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                <CirclePlus size={16} /> Create study plan
              </button>

              <div className="space-y-3 border-t border-slate-100 pt-4">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    Or import a study plan from PDF
                  </h4>
                  <p className="mt-1 text-xs leading-5 text-slate-500">
                    Enter the department and batch first to create a draft automatically. Choose a text-based PDF with semester headings, course
                    codes, titles, and credit hours. Scanned/image-only PDFs
                    need OCR. This file is read in your browser and is not
                    uploaded.
                  </p>
                </div>
                <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-blue-300 bg-blue-50/60 px-3 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-50">
                  {isParsingPdf ? (
                    <LoaderCircle size={16} className="animate-spin" />
                  ) : (
                    <FileUp size={16} />
                  )}
                  {isParsingPdf
                    ? "Reading PDF…"
                    : pdfFile
                      ? "Choose a different PDF"
                      : "Choose PDF"}
                  <input
                    ref={pdfInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    disabled={isParsingPdf || isSaving}
                    onChange={(event) =>
                      void readStudyPlanPdf(event.target.files?.[0])
                    }
                    className="sr-only"
                  />
                </label>
                {pdfFile && (
                  <p className="truncate text-xs text-slate-600">
                    Selected: {pdfFile.name}
                  </p>
                )}
                {pdfError && (
                  <p
                    className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-800"
                    role="alert"
                  >
                    {pdfError}
                  </p>
                )}
                {pdfExtraction && (
                  <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                    <p className="text-sm font-semibold text-emerald-900">
                      Found {pdfExtraction.courseCount} subjects across{" "}
                      {
                        pdfExtraction.semesters.filter(
                          (semester) => semester.courses.length > 0,
                        ).length
                      }{" "}
                      semesters ·{" "}
                      {pdfExtraction.semesters.reduce(
                        (total, semester) =>
                          total +
                          semester.courses.reduce(
                            (semesterTotal, course) =>
                              semesterTotal + course.creditHours,
                            0,
                          ),
                        0,
                      ) + pdfExtraction.internship.creditHours}{" "}
                      credit hours
                    </p>
                    {pdfExtraction.warnings.length > 0 && (
                      <ul className="list-inside list-disc space-y-1 text-xs leading-5 text-amber-800">
                        {pdfExtraction.warnings.map((warning) => (
                          <li key={warning}>{warning}</li>
                        ))}
                      </ul>
                    )}
                    <details className="text-xs text-slate-700">
                      <summary className="cursor-pointer font-semibold">
                        Review extracted subjects
                      </summary>
                      <div className="mt-2 max-h-64 space-y-2 overflow-y-auto rounded-lg bg-white/80 p-2">
                        {pdfExtraction.semesters
                          .filter((semester) => semester.courses.length > 0)
                          .map((semester) => (
                            <section key={semester.number}>
                              <p className="font-semibold">
                                Semester {semester.number}
                              </p>
                              <ul className="mt-1 space-y-1">
                                {semester.courses.map((course, index) => (
                                  <li
                                    key={`${semester.number}-${course.code}-${index}`}
                                    className="flex flex-wrap justify-between gap-x-3"
                                  >
                                    <span>
                                      <span className="font-mono">
                                        {course.code}
                                      </span>{" "}
                                      {course.title}
                                    </span>
                                    <span className="shrink-0 text-slate-500">
                                      {course.creditHours} Cr
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </section>
                          ))}
                        {pdfExtraction.internship.creditHours > 0 && (
                          <p className="border-t border-slate-200 pt-2">
                            {pdfExtraction.internship.title} ·{" "}
                            {pdfExtraction.internship.creditHours} Cr
                          </p>
                        )}
                      </div>
                    </details>
                    <button
                      type="button"
                      onClick={() => void createPlanFromPdf()}
                      disabled={
                        isSaving ||
                        isParsingPdf ||
                        !departments.some((item) => item.is_active)
                      }
                      className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      {isSaving ? (
                        <LoaderCircle size={16} className="animate-spin" />
                      ) : (
                        <FileUp size={16} />
                      )}
                      Create draft from PDF
                    </button>
                    <p className="text-[11px] leading-4 text-emerald-900/80">
                      Uses the department and batch details above. Review
                      extracted data in the editor before making it visible to
                      students.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </section>

          {!hasBundledPlan && !error && (
            <section className="flex flex-col gap-4 rounded-2xl border border-blue-100 bg-blue-50/70 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-semibold text-slate-900">
                  Bring your current BSCS plan into admin
                </h3>
                <p className="mt-1 text-sm leading-5 text-slate-600">
                  Import the existing Batch 2023–27 curriculum once. After
                  that, all future edits will be saved in Supabase.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void importBundledPlan()}
                disabled={isSaving}
                className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {isSaving ? (
                  <LoaderCircle size={16} className="animate-spin" />
                ) : (
                  <BookOpen size={16} />
                )}
                Import current plan
              </button>
            </section>
          )}

          <section className="grid gap-5 xl:grid-cols-[280px_minmax(0,1fr)]">
            <aside className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="mb-3 font-semibold text-slate-900">Saved plans</h3>
              <div className="space-y-2">
                {plans.map((plan) => {
                  const department = departments.find(
                    (item) => item.code === plan.department_code,
                  );
                  const selected = plan.id === selectedPlanId;
                  return (
                    <div
                      key={plan.id}
                      className={`rounded-xl border p-3 ${
                        selected
                          ? "border-blue-200 bg-blue-50"
                          : "border-slate-100 bg-slate-50/70"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => selectPlan(plan)}
                        className="block w-full text-left"
                      >
                        <span className="block truncate text-sm font-semibold text-slate-900">
                          {plan.batch_label}
                        </span>
                        <span className="mt-1 block truncate text-xs text-slate-500">
                          {department?.label ?? plan.department_code} ·{" "}
                          {plan.total_credit_hours} credits
                        </span>
                        {!plan.is_active && (
                          <span className="mt-1 inline-block rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            Hidden
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void deletePlan(plan)}
                        disabled={isSaving}
                        className="mt-2 inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        <Trash2 size={14} /> Delete
                      </button>
                    </div>
                  );
                })}
                {!plans.length && (
                  <p className="rounded-xl border border-dashed border-slate-300 p-4 text-xs leading-5 text-slate-500">
                    Import your current plan or create a new batch to start.
                  </p>
                )}
              </div>
            </aside>

            {draft ? (
              <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-slate-900">
                      Edit study plan
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Changes become visible to students after you save.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void savePlan()}
                    disabled={isSaving || isParsingPdf}
                    className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {isSaving ? (
                      <LoaderCircle size={16} className="animate-spin" />
                    ) : (
                      <Save size={16} />
                    )}
                    Save changes
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-slate-600">
                      Department
                    </span>
                    <select
                      value={draftDepartment}
                      onChange={(event) =>
                        setDraftDepartment(event.target.value)
                      }
                      className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-500"
                    >
                      {departments
                        .filter(
                          (department) =>
                            department.is_active ||
                            department.code === draftDepartment,
                        )
                        .map((department) => (
                          <option key={department.code} value={department.code}>
                            {department.label}
                            {!department.is_active ? " (archived)" : ""}
                          </option>
                        ))}
                    </select>
                  </label>
                  <Field
                    label="Batch code"
                    value={draftBatch}
                    onChange={setDraftBatch}
                  />
                  <Field
                    label="Batch label"
                    value={draftBatchLabel}
                    onChange={setDraftBatchLabel}
                  />
                  <Field
                    label="Total credit hours"
                    type="number"
                    min={0}
                    step={0.5}
                    value={draft.totalCreditHours}
                    onChange={(value) =>
                      setDraft((current) =>
                        current
                          ? {
                              ...current,
                              totalCreditHours: Number(value) || 0,
                            }
                          : current,
                      )
                    }
                  />
                  <Field
                    label="Source / official URL"
                    value={draftSource}
                    onChange={setDraftSource}
                  />
                  <label className="flex min-h-10 items-center gap-2 self-end rounded-lg border border-slate-200 px-3 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={draftIsActive}
                      onChange={(event) =>
                        setDraftIsActive(event.target.checked)
                      }
                      className="size-4 accent-blue-700"
                    />
                    Visible to students
                  </label>
                </div>

                <section className="rounded-xl border border-violet-100 bg-violet-50/40 p-4">
                  <h4 className="font-semibold text-slate-900">
                    Industrial internship
                  </h4>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <Field
                      label="Title"
                      value={draft.internship.title}
                      onChange={(value) =>
                        setDraft((current) =>
                          current
                            ? {
                                ...current,
                                internship: {
                                  ...current.internship,
                                  title: value,
                                },
                              }
                            : current,
                        )
                      }
                    />
                    <Field
                      label="Credit hours"
                      type="number"
                      min={0}
                      value={draft.internship.creditHours}
                      onChange={(value) =>
                        setDraft((current) =>
                          current
                            ? {
                                ...current,
                                internship: {
                                  ...current.internship,
                                  creditHours: Number(value) || 0,
                                },
                              }
                            : current,
                        )
                      }
                    />
                    <label className="block sm:col-span-2">
                      <span className="mb-1.5 block text-xs font-medium text-slate-600">
                        Description
                      </span>
                      <textarea
                        value={draft.internship.description}
                        onChange={(event) =>
                          setDraft((current) =>
                            current
                              ? {
                                  ...current,
                                  internship: {
                                    ...current.internship,
                                    description: event.target.value,
                                  },
                                }
                              : current,
                          )
                        }
                        rows={2}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
                      />
                    </label>
                  </div>
                </section>

                <label className="block rounded-xl border border-dashed border-slate-300 p-4 text-sm font-semibold">
                  Compare a revised PDF with this plan
                  <input type="file" accept=".pdf" disabled={isSaving || isParsingPdf} className="mt-2 block max-w-full text-xs" onChange={event=>{
                    const file=event.target.files?.[0];
                    event.target.value="";
                    if(file) void reviewReplacement(file,selectedPlanId,draft);
                  }}/>
                </label>
                {review?.planId === selectedPlanId && review && <details open className="rounded-xl border p-3">
                  <summary className="cursor-pointer text-sm font-semibold">{review.file.name} - PDF review</summary>
                  {review.changes.length > 0 && <ul className="max-h-40 overflow-auto p-2 text-xs">{review.changes.map((change,i)=><li key={i}>{change}</li>)}</ul>}
                </details>}
                {draft.semesters.some(semester => semester.courses.some(course => course.needsCreditReview) ||
                  (semester.reportedCredits !== undefined && semester.reportedCredits !== semester.courses.reduce((sum, course) => sum + course.creditHours, 0))) && (
                  <section aria-label="PDF review issues" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
                    <h4 className="text-sm font-semibold">Review required</h4>
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {draft.semesters.flatMap(semester => {
                        const missing = semester.courses.flatMap((course, index) => course.needsCreditReview ? [{ course, index }] : []);
                        const mismatch = semester.reportedCredits !== undefined && semester.reportedCredits !== semester.courses.reduce((sum, course) => sum + course.creditHours, 0);
                        return [
                          ...(mismatch ? [<li key={`semester-${semester.number}`}><a className="review-link" href={`#review-semester-${semester.number}`}>Semester {semester.number} total</a></li>] : []),
                          ...missing.map(({ course, index }) => <li key={`${semester.number}-${index}`}><a className="review-link" href={`#review-credit-${semester.number}-${index}`}>{course.code || course.title || "Subject"} credits</a></li>),
                        ];
                      })}
                    </ul>
                  </section>
                )}
                <div className={review?.planId===selectedPlanId ? "grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]" : ""}>
                {review?.planId===selectedPlanId && pdfUrl && <iframe src={pdfUrl} title="Original study plan PDF" className="h-80 w-full rounded-xl border xl:sticky xl:top-20 xl:h-[75vh]"/>}
                <div className="@container min-w-0 space-y-4">
                  {draft.semesters
                    .slice()
                    .sort((left, right) => left.number - right.number)
                    .map((semester) => {
                      const credits = semester.courses.reduce((sum,c)=>sum+c.creditHours,0);
                      const difference = semester.reportedCredits === undefined ? null : credits - semester.reportedCredits;
                      return (
                      <section
                        key={semester.number}
                        id={`review-semester-${semester.number}`}
                        className="hub-panel review-target rounded-xl p-3 sm:p-4"
                      >
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h4 className="font-semibold text-slate-900">
                              Semester {semester.number}
                            </h4>
                            <p className="text-xs text-slate-500">
                              {semester.courses.length} subjects / {credits} Cr
                              {difference !== null && <strong className={difference === 0 ? "text-green-700" : "text-red-700"}>
                                {" / "}PDF total {semester.reportedCredits} Cr{difference !== 0 && ` / Review: ${Math.abs(difference)} Cr ${difference > 0 ? "over" : "short"}`}
                              </strong>}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => addCourse(semester.number)}
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                            >
                              <CirclePlus size={14} /> Add subject
                            </button>
                            {!semester.courses.length &&
                              draft.semesters.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraft((current) =>
                                      current
                                        ? {
                                            ...current,
                                            semesters:
                                              current.semesters.filter(
                                                (item) =>
                                                  item.number !==
                                                  semester.number,
                                              ),
                                          }
                                        : current,
                                    )
                                  }
                                  className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-rose-200 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                                >
                                  <Trash2 size={13} /> Remove empty term
                                </button>
                              )}
                          </div>
                        </div>

                        <div className="space-y-2">
                          {semester.courses.map((course, index) => (
                            <div
                              key={course.id ?? `${semester.number}-${index}`}
                              className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-start gap-2 rounded-lg bg-slate-50 p-2 @md:grid-cols-[minmax(0,1fr)_6rem_8rem_auto]"
                            >
                              <textarea
                                rows={2}
                                value={course.title}
                                onChange={(event) =>
                                  updateCourse(
                                    semester.number,
                                    index,
                                    "title",
                                    event.target.value.replace(/\r?\n/g, " "),
                                  )
                                }
                                placeholder="Subject title"
                                aria-label={`Semester ${semester.number} subject ${index + 1} title`}
                                className="col-span-full row-start-1 field-sizing-content min-h-9 min-w-0 resize-y rounded-md border border-slate-200 bg-white px-2 py-2 text-sm leading-5 [overflow-wrap:anywhere] outline-none focus:border-blue-500"
                              />
                              <textarea
                                rows={2}
                                value={course.code}
                                onChange={(event) =>
                                  updateCourse(
                                    semester.number,
                                    index,
                                    "code",
                                    event.target.value.replace(/\r?\n/g, " "),
                                  )
                                }
                                placeholder="Course code"
                                aria-label={`Semester ${semester.number} subject ${index + 1} code`}
                                className="col-span-full row-start-2 field-sizing-content min-h-9 min-w-0 resize-y rounded-md border border-slate-200 bg-white px-2 py-2 font-mono text-xs [overflow-wrap:anywhere] outline-none focus:border-blue-500 @md:col-span-1"
                              />
                              <input
                                id={`review-credit-${semester.number}-${index}`}
                                type="number"
                                min={0}
                                step={0.5}
                                placeholder="Check PDF"
                                value={course.needsCreditReview ? "" : course.creditHours}
                                onChange={(event) =>
                                  updateCourse(
                                    semester.number,
                                    index,
                                    "creditHours",
                                    event.target.value,
                                  )
                                }
                                aria-label={`Semester ${semester.number} subject ${index + 1} credit hours`}
                                className={`review-target h-9 min-w-0 rounded-md border bg-white px-2 text-xs outline-none focus:border-blue-500 ${course.needsCreditReview ? "border-amber-400 bg-amber-50" : "border-slate-200"}`}
                              />
                              <select
                                value={course.category ?? ""}
                                onChange={(event) =>
                                  updateCourse(
                                    semester.number,
                                    index,
                                    "category",
                                    event.target.value,
                                  )
                                }
                                aria-label={`Semester ${semester.number} subject ${index + 1} category`}
                                className="h-9 min-w-0 rounded-md border border-slate-200 bg-white px-2 text-xs outline-none focus:border-blue-500"
                              >
                                <option value="">Regular</option>
                                <option value="lab">Lab</option>
                                <option value="elective">Elective</option>
                                <option value="non-credit">Non-credit</option>
                              </select>
                              <button
                                type="button"
                                onClick={() =>
                                  removeCourse(semester.number, index)
                                }
                                aria-label={`Remove ${course.title || "subject"}`}
                                className="grid size-9 place-items-center rounded-md text-rose-700 hover:bg-rose-100"
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          ))}
                          {!semester.courses.length && (
                            <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-500">
                              No subjects in this semester yet.
                            </p>
                          )}
                        </div>
                      </section>
                    ); })}
                </div>

                </div>
                {draft.semesters.length < 8 && (
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((current) => {
                        if (!current) return current;
                        const existing = new Set(
                          current.semesters.map((semester) => semester.number),
                        );
                        const nextNumber = Array.from(
                          { length: 8 },
                          (_, index) => index + 1,
                        ).find((number) => !existing.has(number));
                        return nextNumber
                          ? {
                              ...current,
                              semesters: [
                                ...current.semesters,
                                { number: nextNumber, courses: [] },
                              ].sort((a, b) => a.number - b.number),
                            }
                          : current;
                      })
                    }
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    <CirclePlus size={14} /> Add semester
                  </button>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <p className="text-xs text-slate-500">
                    {draft.semesters.reduce(
                      (count, semester) => count + semester.courses.length,
                      0,
                    )}{" "}
                    subjects · {draft.totalCreditHours} total credits
                  </p>
                  <button
                    type="button"
                    onClick={() => void savePlan()}
                    disabled={isSaving || isParsingPdf}
                    className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {isSaving ? (
                      <LoaderCircle size={16} className="animate-spin" />
                    ) : (
                      <Save size={16} />
                    )}
                    Save changes
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid min-h-64 place-items-center rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
                <div>
                  <BookOpen className="mx-auto text-blue-600" size={28} />
                  <p className="mt-3 font-medium text-slate-800">
                    Select a study plan to edit
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    Or create a new batch plan above.
                  </p>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
