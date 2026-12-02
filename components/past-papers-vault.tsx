"use client";

import { CourseViewToggle, useCourseView } from "@/components/course-view-toggle";

import {
  ArrowDownToLine,
  Bookmark,
  BookOpen,
  Check,
  FileArchive,
  FileImage,
  FileText,
  Link2,
  Search,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { resourceAudience, matchesCourseResources } from "@/lib/resource-collections";
import { getGoogleDriveUrl } from "@/lib/google-drive-url";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import {
  resourceTypes,
  type Resource,
  type ResourceType,
  type ResourceScope,
} from "@/types/resource";
import { ResourcePreviewModal } from "@/components/resource-preview-modal";
import { ResourceUploadModal } from "@/components/resource-upload-modal";

import { ResourceIssueForm } from "@/components/resource-issue-form";
import { ResourceComments, ResourceLikeButton, useResourceLikes, type ResourceLike } from "@/components/resource-interactions";
import { useStudentAccount } from "@/lib/use-student-account";
import { useResourceBookmarks } from "@/lib/use-resource-bookmarks";

const pageSize = 12;

function isResource(value: unknown): value is Resource {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    typeof record.course_code === "string" &&
    typeof record.course_title === "string" &&
    typeof record.department_code === "string" &&
    (typeof record.semester === "number" || (record.scope === "batch" && record.semester === null)) &&
    typeof record.title === "string" &&
    resourceTypes.some((type) => type === record.resource_type) &&
    typeof record.teacher_name === "string" &&
    typeof record.year === "string" &&
    typeof record.file_url === "string" &&
    (record.file_type === "pdf" || record.file_type === "image" || record.file_type === "drive" || record.file_type === "zip") &&
    typeof record.contributor_name === "string" &&
    typeof record.contributor_batch === "string" &&
    (typeof record.contributor_id === "string" ||
      record.contributor_id === null) &&
    (record.status === "approved" ||
      record.status === "pending" ||
      record.status === "rejected") &&
    typeof record.created_at === "string"
  );
}

function ResourceCard({
  resource,
  onPreview,
  onDownload,
  saved,
  onBookmark,
  like,
  canComment,
}: {
  resource: Resource;
  onPreview: () => void;
  onDownload: () => void;
  saved: boolean;
  onBookmark?: () => void;
  like?: ResourceLike;
  canComment: boolean;
}) {
  const isDriveLink = resource.file_type === "drive";
  const driveUrl = isDriveLink ? getGoogleDriveUrl(resource.file_url) : null;
  return (
    <article className="hub-panel flex min-w-0 flex-col rounded-2xl p-4 transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700">
            {isDriveLink ? <Link2 size={19} /> : resource.file_type === "zip" ? <FileArchive size={19} /> : resource.file_type === "pdf" ? (
              <FileText size={19} />
            ) : (
              <FileImage size={19} />
            )}
          </span>
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-semibold tracking-wide text-slate-500">
              {resource.course_code}
            </p>
            <p className="mt-1 break-words text-sm font-semibold leading-5 text-slate-900">
              {resource.course_title}
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-semibold text-blue-700">
          {isDriveLink ? "Google Drive" : resource.file_type === "zip" ? "ZIP" : resource.resource_type}
        </span>
      </div>

      <h2 className="mt-4 min-h-10 break-words text-sm font-semibold leading-5 text-slate-900">
        {resource.title}
      </h2>
      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
        {(isDriveLink || resource.file_type === "zip") && <span>{resource.resource_type}</span>}
        {resource.teacher_name && <span>{resource.teacher_name}</span>}
        {resource.year && <span>{resource.year}</span>}
        <span>{resourceAudience(resource)}</span>
      </div>
      <p className="mt-3 line-clamp-1 text-[11px] text-slate-400">
        Contributed by:{" "}
        <span className="font-medium text-slate-600">
          {resource.contributor_name}
          {resource.contributor_batch ? ` • ${resource.contributor_batch}` : ""}
        </span>
      </p>

      <div className="mt-auto flex gap-2 pt-5">
        {isDriveLink ? (
          driveUrl ? (
            <a href={driveUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-[#a51c30] px-3 text-xs font-semibold text-white hover:bg-[#8f182a]">
              <Link2 size={15} aria-hidden="true" /> Open in Drive
            </a>
          ) : <span className="text-sm text-rose-700">Invalid Drive link</span>
        ) : (
          <>
            {resource.file_type !== "zip" && <button
              type="button"
              onClick={onPreview}
              className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-blue-500"
            >
              <BookOpen size={15} /> Preview
            </button>}
            <button
              type="button"
              onClick={onDownload}
              className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-[#a51c30] px-3 text-xs font-semibold text-white transition hover:bg-[#8f182a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a51c30]"
            >
              <ArrowDownToLine size={15} /> {resource.file_type === "zip" ? "Download ZIP" : "Download"}
            </button>
          </>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-start gap-3 border-t border-slate-100 pt-3">
        <ResourceLikeButton resourceId={resource.id} value={like} canLike={canComment} />
        <ResourceComments resourceId={resource.id} canPost={canComment} />
      </div>
      <div className="mt-3 flex flex-wrap items-start gap-3">
        {onBookmark && <button type="button" aria-pressed={saved} className="inline-flex items-center gap-1 text-xs font-semibold text-[#8f182a]" onClick={onBookmark}>
          <Bookmark size={14} fill={saved ? "currentColor" : "none"} aria-hidden="true" /> {saved ? "Saved" : "Save resource"}
        </button>}
        <ResourceIssueForm resourceId={resource.id} />
      </div>
    </article>
  );
}

export function PastPapersVault({
  initialCourseCode = "", initialDepartment, initialBatch, initialSemester, courseId, aliases = [],
}: {
  initialCourseCode?: string; initialDepartment?: string; initialBatch?: string; initialSemester?: number; aliases?: string[]; courseId?:string;
}) {
  const account = useStudentAccount();
  const bookmarks = useResourceBookmarks(account);
  const [savedOnly, setSavedOnly] = useState(false);
  const [courseView, setCourseView] = useCourseView();
  const resourceLayout = courseView === "grid"
    ? "grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
    : "grid grid-cols-1 gap-3";
  const [resources, setResources] = useState<Resource[]>([]);
  const [search, setSearch] = useState(initialCourseCode);
  const [debouncedSearch, setDebouncedSearch] = useState(initialCourseCode.toLowerCase());
  const [resourceType, setResourceType] = useState<ResourceType | "All">("All");
  const [scopeFilter, setScopeFilter] = useState<ResourceScope | "All">("All");
  const [batchFilter, setBatchFilter] = useState("");
  const batches = [...new Set(resources.flatMap(resource => resource.target_batch ? [resource.target_batch] : []))].sort();
  const [semester, setSemester] = useState<number | "All">("All");
  const [pageState, setPageState] = useState({ key: "", count: pageSize });
  const [isLoading, setIsLoading] = useState(isSupabaseConfigured);
  const [loadError, setLoadError] = useState("");
  const [refreshCount, setRefreshCount] = useState(0);
  const [previewResource, setPreviewResource] = useState<Resource | null>(null);
  const [downloadError, setDownloadError] = useState("");
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [submissionNotice, setSubmissionNotice] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedSearch(search.trim().toLowerCase()),
      300,
    );
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    async function loadResources() {
      setIsLoading(true);
      setLoadError("");
      if (!isSupabaseConfigured || !supabase) {
        setResources([]);
        setIsLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from("resources")
        .select("*")
        .eq("status", "approved")
        .order("created_at", { ascending: false });
      if (!active) return;
      if (error) {
        setLoadError(`Could not load approved resources: ${error.message}`);
        setResources([]);
        setIsLoading(false);
        return;
      }
      const records: unknown[] = data ?? [];
      if (!records.every(isResource)) {
        setLoadError(
          "The resources table returned an unexpected record. Check the Supabase schema and try again.",
        );
        setResources([]);
        setIsLoading(false);
        return;
      }
      setResources(records);
      setIsLoading(false);
    }
    void loadResources().catch((error: unknown) => {
      if (!active) return;
      setLoadError(
        error instanceof Error
          ? `Could not load approved resources: ${error.message}`
          : "Could not load approved resources due to an unexpected error.",
      );
      setResources([]);
      setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [refreshCount]);

  const { saved } = bookmarks;
  const filteredResources = useMemo(() => {
    return resources.filter((resource) => {
      const linked = !!initialDepartment && debouncedSearch === initialCourseCode.toLowerCase();
      const matchesQuery = linked ? matchesCourseResources(resource, { department: initialDepartment, batch: initialBatch, semester: initialSemester, id: courseId, codes: [initialCourseCode, ...aliases] }) :
        !debouncedSearch ||
        resource.title.toLowerCase().includes(debouncedSearch) ||
        resource.course_code.toLowerCase().includes(debouncedSearch) ||
        resource.course_title.toLowerCase().includes(debouncedSearch) ||
        resource.teacher_name.toLowerCase().includes(debouncedSearch) ||
        resource.target_batch?.toLowerCase().includes(debouncedSearch);
      const matchesType =
        resourceType === "All" || resource.resource_type === resourceType;
      const matchesSemester =
        semester === "All" || resource.semester === semester || resource.scope === "batch";
      return matchesQuery && matchesType && matchesSemester &&
        (scopeFilter === "All" || (resource.scope ?? "course") === scopeFilter) &&
        (!batchFilter || resource.target_batch === batchFilter) && (!savedOnly || saved.includes(resource.id));
    });
  }, [debouncedSearch, resourceType, resources, semester, initialDepartment, initialCourseCode, initialBatch, initialSemester, aliases, courseId, savedOnly, saved, scopeFilter, batchFilter]);
  const filterKey = `${debouncedSearch}|${resourceType}|${semester}|${savedOnly}|${scopeFilter}|${batchFilter}`;
  const visibleCount =
    pageState.key === filterKey ? pageState.count : pageSize;
  const visibleResources = filteredResources.slice(0, visibleCount);
  const resourceLikes = useResourceLikes(visibleResources.map(resource => resource.id), account);

  async function downloadResource(resource: Resource) {
    setDownloadError("");
    if (!isSupabaseConfigured || !supabase) {
      setDownloadError("Supabase is not configured, so this file is unavailable.");
      return;
    }
    try {
      const { data, error } = await supabase.storage
        .from("past-papers")
        .createSignedUrl(resource.file_url, 300, { download: true });
      if (error) {
        setDownloadError(`Could not prepare the download: ${error.message}`);
        return;
      }
      // Storage sends the file as an attachment. Same-tab navigation avoids
      // popup blockers after the asynchronous signed URL request.
      window.location.assign(data.signedUrl);
    } catch (error) {
      setDownloadError(
        error instanceof Error
          ? `Could not prepare the download: ${error.message}`
          : "Could not prepare the download due to an unexpected error.",
      );
    }
  }

  function clearFilters() {
    setSearch("");
    setDebouncedSearch("");
    setResourceType("All");
    setSemester("All");
    setScopeFilter("All");
    setBatchFilter("");
    setSavedOnly(false);
  }

  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 px-4 pb-28 pt-7 sm:px-6 sm:pt-10 md:pb-16 lg:px-8">
      <section className="portal-hero relative overflow-hidden rounded-[26px] border border-[#761626] px-5 py-7 text-white sm:px-8 sm:py-9">
        <div className="pointer-events-none absolute -right-14 -top-32 size-72 rounded-full border border-[#ead7aa]/15" />
        <div className="pointer-events-none absolute -right-2 -top-16 size-52 rounded-full border border-white/10" />
        <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-blue-100">
              <BookOpen size={14} /> NTU student resources
            </span>
            <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
              Past Papers &amp; Notes Vault
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-blue-100/85">
              Find approved course papers, Drive folders and ZIP collections, or contribute resources
              for an admin to review before they are published.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isSupabaseConfigured && (
              <button
                type="button"
                onClick={() => setIsUploadOpen(true)}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#ead7aa] px-4 text-xs font-semibold text-[#52111b] shadow-sm transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <Upload size={15} /> Upload resources
              </button>
            )}
          </div>
        </div>
        <FileText
          aria-hidden="true"
          className="pointer-events-none absolute -right-5 top-6 hidden size-48 text-white/[0.045] lg:block"
          strokeWidth={0.75}
        />
      </section>

      {submissionNotice && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <Check size={17} className="shrink-0 text-emerald-700" />
          <p className="min-w-0 flex-1">{submissionNotice}</p>
          <button
            type="button"
            onClick={() => setSubmissionNotice("")}
            aria-label="Dismiss submission message"
            className="grid size-8 shrink-0 place-items-center rounded-lg text-emerald-800 transition hover:bg-emerald-100"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {!isSupabaseConfigured && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="font-semibold">Connect Supabase to use real resources</p>
          <ol className="mt-2 list-inside list-decimal space-y-1 text-xs leading-5 text-amber-800">
            <li>Create a Supabase project and copy its Project URL and anon key.</li>
            <li>Add both values to <code>.env.local</code>.</li>
            <li>Run <code>supabase/schema.sql</code> in Supabase SQL Editor, then restart <code>npm run dev</code>.</li>
          </ol>
        </div>
      )}

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white/85 p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-slate-900">Find a resource</h2>
            <p className="mt-1 text-xs text-slate-500">
              Search course code, course title, or teacher name.
            </p>
          </div>
          <div className="relative w-full sm:max-w-sm">
            <Search
              size={17}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="e.g. COC-3071 or Operating Systems"
              aria-label="Search resources"
              className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
            />
          </div>
        </div>

        <div className="space-y-3 border-t border-slate-100 pt-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <span className="w-20 shrink-0 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Type
            </span>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {(["All", ...resourceTypes] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  aria-pressed={resourceType === type}
                  onClick={() => setResourceType(type)}
                  className={`min-h-9 shrink-0 rounded-full px-3.5 text-xs font-semibold transition ${
                    resourceType === type
                      ? "bg-[#8f182a] text-white shadow-sm"
                      : "border border-slate-200 bg-white text-slate-600 hover:border-blue-200 hover:bg-blue-50"
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <span className="w-20 shrink-0 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Semester
            </span>
            <div
              className="flex gap-2 overflow-x-auto pb-1"
              aria-label="Filter by semester"
            >
              {(["All", 1, 2, 3, 4, 5, 6, 7, 8] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={semester === item}
                  onClick={() => setSemester(item)}
                  className={`min-h-9 min-w-10 shrink-0 rounded-full px-3 text-xs font-semibold transition ${
                    semester === item
                      ? "bg-blue-100 text-blue-800"
                      : "border border-slate-200 bg-white text-slate-600 hover:border-blue-200 hover:text-blue-700"
                  }`}
                >
                  {item === "All" ? "All" : `S${item}`}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              Coverage
              <select value={scopeFilter} onChange={event => setScopeFilter(event.target.value as ResourceScope | "All")} className="min-h-9 rounded-lg border border-slate-200 bg-white px-2">
                <option value="All">All resources</option><option value="course">Courses</option>
                <option value="semester">Semester collections</option><option value="batch">Batch collections</option>
              </select>
            </label>
            {batches.length > 0 && <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              Collection batch
              <select value={batchFilter} onChange={event => setBatchFilter(event.target.value)} className="min-h-9 rounded-lg border border-slate-200 bg-white px-2">
                <option value="">All batches</option>
                {batches.map(batch => <option key={batch} value={batch}>{batch}</option>)}
              </select>
            </label>}
          </div>
          {(search || resourceType !== "All" || semester !== "All" || savedOnly || scopeFilter !== "All" || batchFilter) && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-semibold text-blue-700 hover:text-blue-900"
            >
              Clear filters
            </button>
          )}
        </div>
      </section>

      {resourceLikes.error && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <p role="alert">{resourceLikes.error}</p>
          <button type="button" onClick={resourceLikes.retry} className="font-semibold underline underline-offset-4">
            Retry loading likes
          </button>
        </div>
      )}

      {downloadError && (
        <div
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          role="alert"
        >
          {downloadError}
        </div>
      )}

      <section aria-live="polite">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-blue-700">
              Resource library
            </p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-slate-900">
              {isLoading
                ? "Loading resources…"
                : `${filteredResources.length} ${
                    filteredResources.length === 1 ? "resource" : "resources"
                  }`}
            </h2>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {initialCourseCode &&
              search.toLowerCase() === initialCourseCode.toLowerCase() && (
                <span className="max-w-full break-all rounded-full bg-blue-50 px-3 py-1.5 font-mono text-[11px] font-semibold text-blue-700">
                  Course: {initialCourseCode}
                </span>
              )}
            {account && <button type="button" aria-pressed={savedOnly} onClick={() => setSavedOnly(value => !value)} className={`inline-flex min-h-10 items-center gap-2 rounded-xl border px-3 text-xs font-semibold ${savedOnly ? "border-[#8f182a] bg-[#8f182a] text-white" : "border-slate-200 bg-white text-slate-700"}`}>
              <Bookmark size={15} aria-hidden="true" /> Saved
            </button>}
            <CourseViewToggle view={courseView} onChange={setCourseView} label="Resource view" />
          </div>
        </div>

        {bookmarks.error && <p role="alert" className="mb-3 text-sm text-rose-700">{bookmarks.error}</p>}
        {!isSupabaseConfigured ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 px-5 py-12 text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-blue-50 text-blue-700">
              <Search size={20} />
            </span>
            <h3 className="mt-4 font-semibold text-slate-900">
              Live library is not connected yet
            </h3>
            <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-slate-500">
              Once Supabase is configured, approved past papers and notes will
              appear here. No sample resources are shown.
            </p>
          </div>
        ) : loadError ? (
          <div
            className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800"
            role="alert"
          >
            <p>{loadError}</p>
            <button
              type="button"
              onClick={() => setRefreshCount((count) => count + 1)}
              className="mt-3 font-semibold underline underline-offset-2"
            >
              Try again
            </button>
          </div>
        ) : isLoading ? (
          <div className={resourceLayout}>
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="h-52 animate-pulse rounded-2xl border border-slate-200 bg-white/70"
              />
            ))}
          </div>
        ) : visibleResources.length ? (
          <>
            <div className={resourceLayout}>
              {visibleResources.map((resource) => (
                <ResourceCard
                  key={`${account ?? ""}:${resource.id}`}
                  resource={resource}
                  like={resourceLikes.likes?.[resource.id]}
                  canComment={Boolean(account)}
                  saved={saved.includes(resource.id)}
                  onBookmark={account ? () => bookmarks.toggle(resource.id) : undefined}
                  onPreview={() => setPreviewResource(resource)}
                  onDownload={() => void downloadResource(resource)}
                />
              ))}
            </div>
            {visibleCount < filteredResources.length && (
              <div className="mt-6 text-center">
                <button
                  type="button"
                  onClick={() =>
                    setPageState((current) => ({
                      key: filterKey,
                      count:
                        (current.key === filterKey ? current.count : pageSize) +
                        pageSize,
                    }))
                  }
                  className="min-h-11 rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
                >
                  Load more
                  <span className="ml-1 font-normal text-slate-500">
                    ({Math.min(pageSize, filteredResources.length - visibleCount)} more)
                  </span>
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 px-5 py-12 text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-blue-50 text-blue-700">
              <Search size={20} />
            </span>
            <h3 className="mt-4 font-semibold text-slate-900">
              No matching resources
            </h3>
            <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-slate-500">
              Try another course, teacher, semester, or resource type.
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="mt-4 text-sm font-semibold text-blue-700 hover:text-blue-900"
            >
              Clear filters
            </button>
          </div>
        )}
      </section>

      {previewResource && (
        <ResourcePreviewModal
          resource={previewResource}
          onClose={() => setPreviewResource(null)}
        />
      )}
      {isUploadOpen && (
        <ResourceUploadModal
          onClose={() => setIsUploadOpen(false)}
          onSubmitted={setSubmissionNotice}
        />
      )}
    </main>
  );
}
