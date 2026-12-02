"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { FileUp, LoaderCircle, Search, Upload, X } from "lucide-react";
import { getGoogleDriveUrl } from "@/lib/google-drive-url";
import { getAllCourses } from "@/lib/studyPlans";
import { useStudyPlanCatalog } from "@/lib/use-study-plan-catalog";
import {
  isSupabaseConfigured,
  supabase,
} from "@/lib/supabase";
import { SUPABASE_REQUEST_TIMEOUT_MS } from "@/lib/supabase-fetch";
import { resourceTypes, type NewResource, type ResourceType, type ResourceScope } from "@/types/resource";

const maximumFileSize = 10 * 1024 * 1024;
const maximumZipSize = 50 * 1024 * 1024;
const scopeOptions = [
  { value: "course", label: "One course" },
  { value: "semester", label: "Whole semester" },
  { value: "batch", label: "Whole batch" },
] as const;
const allowedTypes = new Map([
  ["application/pdf", { fileType: "pdf" as const, extension: "pdf" }],
  ["image/jpeg", { fileType: "image" as const, extension: "jpg" }],
  ["image/png", { fileType: "image" as const, extension: "png" }],
]);

function getFileKind(file: File) {
  if (file.name.toLowerCase().endsWith(".zip")) return { fileType: "zip" as const, extension: "zip" };
  const byMimeType = allowedTypes.get(file.type);
  if (byMimeType) return byMimeType;
  const extension = file.name.split(".").pop()?.toLowerCase();
  if (extension === "pdf") return { fileType: "pdf" as const, extension };
  if (extension === "jpg" || extension === "jpeg") {
    return { fileType: "image" as const, extension: "jpg" };
  }
  if (extension === "png") return { fileType: "image" as const, extension };
  return null;
}

function createUuidV4() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function ResourceUploadModal({
  onClose,
  onSubmitted,
}: {
  onClose: () => void;
  onSubmitted: (message: string) => void;
}) {
  const { plans, departments } = useStudyPlanCatalog();
  const allCourses = useMemo(() => getAllCourses(plans), [plans]);
  const [courseSearch, setCourseSearch] = useState("");
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [resourceType, setResourceType] = useState<ResourceType>("Midterm");
  const [teacherName, setTeacherName] = useState("");
  const [year, setYear] = useState("");
  const [title, setTitle] = useState("");
  const [contributorName, setContributorName] = useState("Anonymous");
  const [contributorBatch, setContributorBatch] = useState("");
  const [scope, setScope] = useState<ResourceScope>("course");
  const [departmentCode, setDepartmentCode] = useState("");
  const [targetBatchInput, setTargetBatchInput] = useState("");
  const [term, setTerm] = useState("");
  const targetBatch = targetBatchInput.trim().toLowerCase();
  const targetDepartment = departments.find(department => department.id === departmentCode);
  const batchPlans = plans.filter(plan => plan.department === departmentCode);
  const targetPlan = batchPlans.find(plan => plan.batch === targetBatch);
  const terms = targetPlan?.semesters.map(semester => semester.number) ?? [1, 2, 3, 4, 5, 6, 7, 8];
  const [source, setSource] = useState<"file" | "drive">("file");
  const [driveLink, setDriveLink] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionStage, setSubmissionStage] = useState<
    "uploading" | "saving" | "notifying" | null
  >(null);

  const courseOptions = useMemo(() => {
    const query = courseSearch.trim().toLowerCase();
    return allCourses
      .filter(
        (course) =>
          course.code.toLowerCase().includes(query) ||
          course.title.toLowerCase().includes(query),
      )
      .slice(0, 8);
  }, [allCourses, courseSearch]);
  const selectedCourse = allCourses.find(
    (course) =>
      `${course.department}-${course.batch}-${course.semester}-${course.courseIndex}` ===
      selectedCourseId,
  );
  const fileKind = file ? getFileKind(file) : null;
  const requiresExamDetails = scope === "course" && source === "file" && fileKind?.fileType !== "zip";

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && !isSubmitting) onClose();
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isSubmitting, onClose]);

  function chooseFile(nextFile: File | undefined) {
    setError("");
    if (!nextFile) return;
    const kind = getFileKind(nextFile);
    const limit = kind?.fileType === "zip" ? maximumZipSize : maximumFileSize;
    if (nextFile.size > limit) {
      setFile(null);
      setError(`Choose a file no larger than ${limit / 1024 / 1024} MB.`);
      return;
    }
    if (!kind) {
      setFile(null);
      setError("Only PDF, JPG, PNG and ZIP files are supported.");
      return;
    }
    setFile(nextFile);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!isSupabaseConfigured || !supabase) {
      setError(
        "Supabase is not configured. Add its URL and anon key to .env.local before uploading.",
      );
      return;
    }
    const audience = scope === "course" && selectedCourse ? {
      course_id: selectedCourse.id ?? `${selectedCourse.department}-${selectedCourse.batch}-${selectedCourse.semester}-${selectedCourse.courseIndex}`,
      course_code: selectedCourse.code,
      course_title: selectedCourse.title,
      department_code: selectedCourse.department,
      semester: selectedCourse.semester,
    } : scope !== "course" && targetDepartment && /^[a-z0-9][a-z0-9_-]{1,39}$/.test(targetBatch) ? {
      scope,
      target_batch: targetBatch,
      course_code: "",
      course_title: targetDepartment.label,
      department_code: targetDepartment.id,
      semester: scope === "semester" ? Number(term) : null,
    } : null;
    if (!audience || (scope === "semester" && !terms.includes(Number(term)))) {
      setError(scope === "course" ? "Select a course from the course suggestions." : "Select a department, batch and semester as applicable.");
      return;
    }
    const driveUrl = source === "drive" ? getGoogleDriveUrl(driveLink) : null;
    if (source === "drive" && !driveUrl) {
      setError("Paste a Google Drive file or folder sharing link.");
      return;
    }
    if (source === "file" && (!file || !fileKind)) {
      setError("Choose a PDF, JPG, PNG or ZIP file to submit.");
      return;
    }
    if (requiresExamDetails && (!teacherName.trim() || !year.trim())) {
      setError("Add the teacher name and exam year or term.");
      return;
    }

    setIsSubmitting(true);
    let currentStage: "uploading" | "saving" | "notifying" = driveUrl ? "saving" : "uploading";
    setSubmissionStage(currentStage);
    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();
      if (userError || !user) {
        setError("Your sign-in session expired. Sign in again before uploading.");
        return;
      }

      let resourceSource: Pick<NewResource, "file_type" | "file_url">;
      if (driveUrl) {
        resourceSource = { file_type: "drive", file_url: driveUrl };
      } else if (file && fileKind) {
        if (fileKind.fileType === "zip") {
          const header = new Uint8Array(await file.slice(0, 4).arrayBuffer());
          if (header[0] !== 0x50 || header[1] !== 0x4b ||
              !((header[2] === 3 && header[3] === 4) || (header[2] === 5 && header[3] === 6))) {
            setError("Choose a valid ZIP archive.");
            return;
          }
        }
        const path = `${createUuidV4()}.${fileKind.extension}`;
        const { error: uploadError } = await supabase.storage.from("past-papers").upload(path, file, {
          cacheControl: "3600",
          contentType: fileKind.fileType === "zip" ? "application/zip" : file.type || undefined,
          upsert: false,
        });
        if (uploadError) {
          setError(`File upload failed: ${uploadError.message}`);
          return;
        }
        resourceSource = { file_type: fileKind.fileType, file_url: path };
      } else {
        return;
      }

      currentStage = "saving";
      setSubmissionStage("saving");
      const resource: NewResource = {
        ...audience,
        title: title.trim() || [
          audience.course_title,
          scope !== "course" && (targetPlan?.batchLabel ?? `Batch ${targetBatch}`),
          scope === "semester" && `Semester ${audience.semester}`,
          resourceType,
          year.trim(),
        ].filter(Boolean).join(" "),
        resource_type: resourceType,
        teacher_name: teacherName.trim(),
        year: year.trim(),
        ...resourceSource,
        contributor_name: contributorName.trim() || "Anonymous",
        contributor_batch: contributorBatch.trim(),
        contributor_id: user.id,
        status: "pending",
      };
      let response = await supabase
        .from("resources")
        .insert(resource)
        .select("id")
        .single();
      if (response.error?.code === "PGRST204" && response.error.message.includes("course_id")) {
        const legacy = {...resource};
        delete legacy.course_id;
        response = await supabase.from("resources").insert(legacy).select("id").single();
      }
      const {data:savedResource,error:insertError} = response;
      if (insertError) {
        setError(
          ((scope !== "course" || fileKind?.fileType === "zip") && ["PGRST204", "23502", "23514"].includes(insertError.code))
            ? "Collections and ZIP uploads need the latest Supabase migration. Contact the Hub administrator."
            : driveUrl && insertError.code === "23514"
              ? "Drive submissions are unavailable. Ask the Hub administrator to apply the Drive-link migration."
            : `Could not save your submission: ${insertError.message}. Please try again or contact the Hub administrator.`,
        );
        return;
      }
      currentStage = "notifying";
      setSubmissionStage("notifying");
      let notificationSent = false;
      try {
        const response = await fetch("/api/notifications/resource-submitted", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ resourceId: savedResource.id }),
        });
        const result: unknown = await response.json();
        notificationSent =
          response.ok &&
          typeof result === "object" &&
          result !== null &&
          "sent" in result &&
          result.sent === true;
      } catch (notificationError) {
        console.error(
          "[resource-upload] Submission saved, but admin email notification failed:",
          notificationError,
        );
      }

      onSubmitted(
        notificationSent
          ? "Submitted! The admin has been emailed and will review your resource."
          : "Submitted and waiting for admin approval. The email alert could not be sent yet; your request is still saved for review.",
      );
      onClose();
    } catch (submitError) {
      const stageLabel =
        currentStage === "uploading"
          ? "File upload failed"
          : "Saving the submission failed";
      const message =
        submitError instanceof Error
          ? submitError.message
          : "An unexpected error occurred.";
      const timeoutHint =
        submitError instanceof Error && submitError.name === "TimeoutError"
          ? " Check Supabase and your internet connection. Before retrying, check Storage and the resources table so you do not create a duplicate."
          : "";
      setError(`${stageLabel}: ${message}.${timeoutHint}`);
    } finally {
      setIsSubmitting(false);
      setSubmissionStage(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-sm sm:items-center sm:p-5"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="resource-upload-title"
        className="max-h-[94dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-white/70 bg-white shadow-2xl sm:rounded-2xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-slate-100 px-4 py-4 sm:px-6">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-blue-700">
              Community contribution
            </p>
            <h2
              id="resource-upload-title"
              className="mt-1 text-lg font-semibold text-slate-900"
            >
              Upload resources
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              New uploads stay private until an admin approves them.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close upload form"
            className="grid size-9 shrink-0 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 disabled:opacity-40"
          >
            <X size={18} />
          </button>
        </header>

        <form onSubmit={submit} className="space-y-4 p-4 sm:p-6">
          <fieldset className="space-y-3">
            <legend className="mb-2 text-sm font-semibold text-slate-800">Resource source</legend>
            <div className="flex flex-wrap gap-3">
              <label className="flex items-center gap-2 text-sm">
                <input type="radio" name="resource-source" checked={source === "file"} disabled={isSubmitting} onChange={() => { setSource("file"); setError(""); }} />
                Upload a file
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="radio" name="resource-source" checked={source === "drive"} disabled={isSubmitting} onChange={() => { setSource("drive"); setError(""); }} />
                Google Drive link
              </label>
            </div>
          </fieldset>
          <label className="block text-sm font-semibold">
            Who is this resource for?
            <select value={scope} disabled={isSubmitting} onChange={event => setScope(event.target.value as ResourceScope)} className="mt-1 block h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal">
              {scopeOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          {scope === "course" ? (
            <div className="relative">
              <label
                htmlFor="upload-course"
                className="mb-1.5 block text-xs font-medium text-slate-600"
              >
                Course
              </label>
              <div className="relative">
                <Search
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  id="upload-course"
                  type="search"
                  role="combobox"
                  aria-expanded={courseSearch.trim().length > 0}
                  aria-controls="upload-course-options"
                  autoComplete="off"
                  value={courseSearch}
                  onChange={(event) => {
                    setCourseSearch(event.target.value);
                    setSelectedCourseId("");
                  }}
                  placeholder="Search course code or title"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                />
              </div>
              {courseSearch.trim() && !selectedCourse && (
                <div
                  id="upload-course-options"
                  role="listbox"
                  className="absolute inset-x-0 top-full z-10 mt-1 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl"
                >
                  {courseOptions.length ? (
                    courseOptions.map((course) => {
                      const id = `${course.department}-${course.batch}-${course.semester}-${course.courseIndex}`;
                      return (
                        <button
                          key={id}
                          type="button"
                          role="option"
                          aria-selected={selectedCourseId === id}
                          onClick={() => {
                            setSelectedCourseId(id);
                            setCourseSearch(`${course.code} · ${course.title}`);
                          }}
                          className="flex w-full items-start justify-between gap-3 rounded-lg px-3 py-2 text-left transition hover:bg-blue-50"
                        >
                          <span className="min-w-0">
                            <span className="block font-mono text-[11px] font-semibold text-blue-700">
                              {course.code}
                            </span>
                            <span className="mt-0.5 block truncate text-sm text-slate-800">
                              {course.title}
                            </span>
                          </span>
                          <span className="shrink-0 text-[10px] text-slate-400">
                            Sem {course.semester}
                          </span>
                        </button>
                      );
                    })
                  ) : (
                    <p className="px-3 py-3 text-sm text-slate-500">
                      No matching course in the available study plans.
                    </p>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-medium">
                Department
                <select required value={departmentCode} onChange={event => { setDepartmentCode(event.target.value); setTargetBatchInput(""); setTerm(""); }} className="mt-1 block h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm">
                  <option value="">{departments.length ? "Select a department" : "No departments available"}</option>
                  {departments.map(department => <option key={department.id} value={department.id}>{department.label}</option>)}
                </select>
              </label>
              <label className="block text-sm font-medium">
                Batch
                <input required list="resource-batch-options" disabled={!targetDepartment} maxLength={40} pattern="[A-Za-z0-9][A-Za-z0-9_\-]{1,39}" value={targetBatchInput} onChange={event => { setTargetBatchInput(event.target.value); setTerm(""); }} placeholder="e.g. 2026 or 2026-30" className="mt-1 block h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" />
                <datalist id="resource-batch-options">
                  {batchPlans.map(plan => <option key={plan.batch} value={plan.batch}>{plan.batchLabel}</option>)}
                </datalist>
              </label>
              {scope === "semester" && (
                <label className="block text-sm font-medium">
                  Semester
                  <select required disabled={!targetBatch} value={term} onChange={event => setTerm(event.target.value)} className="mt-1 block h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm">
                    <option value="">Select a semester</option>
                    {terms.map(number => <option key={number} value={number}>Semester {number}</option>)}
                  </select>
                </label>
              )}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
                Resource type
              </span>
              <select
                value={resourceType}
                onChange={(event) =>
                  setResourceType(event.target.value as ResourceType)
                }
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
              >
                {resourceTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
                Teacher name{!requiresExamDetails && " (optional)"}
              </span>
              <input
                required={requiresExamDetails}
                value={teacherName}
                onChange={(event) => setTeacherName(event.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                placeholder="Teacher or instructor"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
                Year / term{!requiresExamDetails && " (optional)"}
              </span>
              <input
                required={requiresExamDetails}
                value={year}
                onChange={(event) => setYear(event.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                placeholder="e.g. Fall 2025"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
                Resource title <span className="text-slate-400">(optional)</span>
              </span>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                placeholder="Generated from course, type, and year"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
                Contributor name
              </span>
              <input
                value={contributorName}
                onChange={(event) => setContributorName(event.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                placeholder="Anonymous"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
                Contributor batch <span className="text-slate-400">(optional)</span>
              </span>
              <input
                value={contributorBatch}
                onChange={(event) => setContributorBatch(event.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                placeholder="e.g. 2023–27"
              />
            </label>
          </div>

          {source === "drive" ? (
            <label className="block rounded-xl border border-blue-200 bg-blue-50/40 p-4 text-sm font-medium">
              Google Drive file or folder link
              <input type="url" inputMode="url" required maxLength={2048} disabled={isSubmitting} value={driveLink} onChange={event => setDriveLink(event.target.value)} placeholder="https://drive.google.com/..." className="mt-2 block h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" />
              <span className="mt-2 block text-xs font-normal text-slate-600">Use a sharing link that students can open.</span>
            </label>
          ) : (
            <div
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                chooseFile(event.dataTransfer.files[0]);
              }}
              className="rounded-2xl border border-dashed border-blue-200 bg-blue-50/50 p-4 sm:p-5"
            >
              <label
                htmlFor="upload-file"
                className="flex cursor-pointer flex-col items-center gap-2 text-center"
              >
                <span className="grid size-11 place-items-center rounded-xl bg-white text-blue-700 shadow-sm">
                  {file ? <FileUp size={20} /> : <Upload size={20} />}
                </span>
                <span className="text-sm font-semibold text-slate-800">
                  {file?.name ?? "Drop a file here or browse"}
                </span>
                <span className="text-xs text-slate-500">
                  PDF, JPG or PNG up to 10 MB. For folders, upload a ZIP up to 50 MB.
                </span>
              </label>
              <input
                id="upload-file"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.zip,application/pdf,image/jpeg,image/png,application/zip"
                onChange={(event) => chooseFile(event.target.files?.[0])}
                className="sr-only"
              />
            </div>
          )}

          {error && (
            <p
              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800"
              role="alert"
            >
              {error}
            </p>
          )}
          {isSubmitting && (
            <p className="text-xs leading-5 text-slate-500" role="status">
              {submissionStage === "saving"
                ? (source === "drive" ? "Saving Drive link..." : "File uploaded. Saving submission details...")
                : submissionStage === "notifying"
                  ? "Submission saved. Sending the admin a review email…"
                  : `Uploading file to Supabase Storage. This request times out after ${SUPABASE_REQUEST_TIMEOUT_MS / 1000} seconds.`}
            </p>
          )}
          {!isSupabaseConfigured && (
            <p className="text-xs leading-5 text-amber-700">
              Connect Supabase before submitting. Nothing will be saved while
              the backend is unavailable.
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="min-h-11 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !isSupabaseConfigured}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#a51c30] px-5 text-sm font-semibold text-white transition hover:bg-[#8f182a] disabled:cursor-wait disabled:opacity-70"
            >
              {isSubmitting ? (
                <LoaderCircle size={16} className="animate-spin" />
              ) : (
                <Upload size={16} />
              )}
              {isSubmitting
                ? submissionStage === "saving"
                  ? "Saving details…"
                  : submissionStage === "notifying"
                    ? "Emailing admin…"
                    : "Uploading file…"
                : "Submit for approval"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
