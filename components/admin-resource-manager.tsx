"use client";

import {
  BookOpen,
  CalendarDays,
  Check,
  FileArchive,
  FileImage,
  FileText,
  Link2,
  LoaderCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AdminResourceReports } from "@/components/admin-resource-reports";
import { AdminAccessManager } from "@/components/admin-access-manager";
import { AdminStudyPlanManager } from "@/components/admin-study-plan-manager";
import { AdminTimetableManager } from "@/components/admin-timetable-manager";
import { GoogleSignInButton } from "@/components/google-sign-in-button";
import { ResourcePreviewModal } from "@/components/resource-preview-modal";
import { ResourceUploadModal } from "@/components/resource-upload-modal";
import { SignOutButton } from "@/components/sign-out-button";
import { isHubOwnerEmail } from "@/lib/admin-access";
import { resourceAudience } from "@/lib/resource-collections";
import { getGoogleDriveUrl } from "@/lib/google-drive-url";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import {
  resourceTypes,
  type Resource,
  type ResourceStatus,
} from "@/types/resource";
import type { Session } from "@supabase/supabase-js";

const statusFilters: Array<"all" | ResourceStatus> = [
  "pending",
  "approved",
  "rejected",
  "all",
];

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

function formatStatus(status: ResourceStatus) {
  return status[0].toUpperCase() + status.slice(1);
}

export function AdminResourceManager({
  initialResourceId = "",
}: {
  initialResourceId?: string;
}) {
  const [session, setSession] = useState<Session | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [isCheckingAdmin, setIsCheckingAdmin] = useState(false);
  const [resources, setResources] = useState<Resource[]>([]);
  const [statusFilter, setStatusFilter] = useState<
    "all" | ResourceStatus
  >(initialResourceId ? "all" : "pending");
  const [search, setSearch] = useState(initialResourceId);
  const [refreshCount, setRefreshCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [busyResourceId, setBusyResourceId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pendingApprovalEmails, setPendingApprovalEmails] = useState<Set<string>>(() => new Set());
  const [previewResource, setPreviewResource] = useState<Resource | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [adminSection, setAdminSection] = useState<"submissions" | "plans" | "access" | "timetables">(
    "submissions",
  );

  useEffect(() => {
    if (!supabase) return;

    let active = true;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setIsAdmin(false);
      setIsOwner(false);
      setIsCheckingAdmin(Boolean(nextSession));
      setIsCheckingSession(false);
      if (!nextSession) setResources([]);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session || !supabase) {
      return;
    }

    let active = true;
    void (async () => {
      try {
        const [{ data, error: roleError }, owner] = await Promise.all([
          supabase.rpc("is_hub_admin"),
          supabase.rpc("is_hub_owner"),
        ]);
        if (!active) return;
        if (roleError) {
          setError(`Could not verify staff access: ${roleError.message}`);
          setIsAdmin(false);
        } else {
          setIsAdmin(data === true);
          setIsOwner(data === true && (owner.data === true ||
            (owner.error?.code === "PGRST202" && isHubOwnerEmail(session.user.email))));
          if (data === true) setIsLoading(true);
        }
        setIsCheckingAdmin(false);
      } catch (roleError) {
        if (!active) return;
        setError(
          roleError instanceof Error
            ? `Could not verify staff access: ${roleError.message}`
            : "Could not verify staff access due to an unexpected error.",
        );
        setIsAdmin(false);
        setIsCheckingAdmin(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [session]);

  useEffect(() => {
    if (!isAdmin || !supabase) return;
    let active = true;
    void (async () => {
      try {
        const [{ data, error: queryError }, approvalEmails] = await Promise.all([
          supabase.from("resources").select("*").order("created_at", { ascending: false }),
          supabase.from("resource_approval_emails").select("resource_id").is("finished_at", null),
        ]);
        if (!active) return;
        if (queryError) {
          setError(`Could not load submissions: ${queryError.message}`);
          setResources([]);
        } else if (!(data ?? []).every(isResource)) {
          setError(
            "Supabase returned an unexpected resource record. Check the resources table schema.",
          );
          setResources([]);
        } else {
          setResources(data ?? []);
        }
        if (!approvalEmails.error) setPendingApprovalEmails(new Set(approvalEmails.data.map(row => row.resource_id)));
        setIsLoading(false);
      } catch (queryError) {
        if (!active) return;
        setError(
          queryError instanceof Error
            ? `Could not load submissions: ${queryError.message}`
            : "Could not load submissions due to an unexpected error.",
        );
        setResources([]);
        setIsLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [isAdmin, refreshCount]);

  const counts = useMemo(
    () => ({
      pending: resources.filter((resource) => resource.status === "pending")
        .length,
      approved: resources.filter((resource) => resource.status === "approved")
        .length,
      rejected: resources.filter((resource) => resource.status === "rejected")
        .length,
    }),
    [resources],
  );

  const visibleResources = useMemo(() => {
    const query = search.trim().toLowerCase();
    return resources.filter((resource) => {
      const matchesStatus =
        statusFilter === "all" || resource.status === statusFilter;
      const matchesSearch =
        !query ||
        resource.course_code.toLowerCase().includes(query) ||
        resource.id.toLowerCase().includes(query) ||
        resource.course_title.toLowerCase().includes(query) ||
        resource.title.toLowerCase().includes(query) ||
        resource.teacher_name.toLowerCase().includes(query) ||
        resource.contributor_name.toLowerCase().includes(query);
      return matchesStatus && matchesSearch;
    });
  }, [resources, search, statusFilter]);

  async function signOut() {
    if (!supabase) return;
    setError("");
    try {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) {
        setError(`Could not sign out: ${signOutError.message}`);
      }
    } catch (signOutError) {
      setError(
        signOutError instanceof Error
          ? `Could not sign out: ${signOutError.message}`
          : "Could not sign out due to an unexpected error.",
      );
    }
  }

  async function changeStatus(
    resource: Resource,
    nextStatus: ResourceStatus,
    retryEmail = false,
  ) {
    if (!supabase || busyResourceId) return;
    setBusyResourceId(resource.id);
    setError("");
    setNotice("");
    try {
      if (nextStatus === "approved") {
        const response = await fetch("/api/notifications/resource-approved", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ resourceId: resource.id, retry: retryEmail }),
        });
        const result = await response.json().catch(() => null);
        if (!response.ok || !isResource(result?.resource)) {
          setError(result?.message || "Could not confirm the approval. Refresh and check the submission.");
          return;
        }
        const approved = result.resource;
        setResources(current => current.map(item => item.id === approved.id ? approved : item));
        setPendingApprovalEmails(current => {
          const updated = new Set(current);
          if (result.notification === "pending") updated.add(approved.id);
          else updated.delete(approved.id);
          return updated;
        });
        if (result.notification === "pending") {
          setNotice(`${approved.title} is published.`);
          setError("The thank-you email is pending. Use Retry approval email to try again.");
        } else {
          const emailNotice = result.notification === "sent" ? " The thank-you email was sent." :
            result.notification === "already-sent" ? " The thank-you email was already sent." : "";
          setNotice(`${approved.title} is published.${emailNotice}`);
        }
        return;
      }
      const { data, error: updateError } = await supabase
        .from("resources")
        .update({ status: nextStatus })
        .eq("id", resource.id)
        .select("*")
        .single();
      if (updateError) {
        setError(`Could not update this paper: ${updateError.message}`);
        return;
      }
      if (!isResource(data)) {
        setError("The updated submission was not returned by Supabase.");
        return;
      }
      setResources((current) =>
        current.map((item) => (item.id === data.id ? data : item)),
      );
      setNotice(`${resource.title} moved to ${nextStatus}.`);
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? `Could not update this paper: ${updateError.message}`
          : "Could not update this paper due to an unexpected error.",
      );
    } finally {
      setBusyResourceId("");
    }
  }

  async function deleteResource(resource: Resource) {
    if (!supabase || busyResourceId) return;
    const confirmed = window.confirm(
      `Permanently delete "${resource.title}"${resource.file_type === "drive" ? "" : " and its uploaded file"}? This cannot be undone.`,
    );
    if (!confirmed) return;

    setBusyResourceId(resource.id);
    setError("");
    setNotice("");
    try {
      if (resource.file_type !== "drive") {
        const { error: storageError } = await supabase.storage
          .from("past-papers")
          .remove([resource.file_url]);
        if (storageError) {
          setError(
            `The paper record was kept because its file could not be deleted: ${storageError.message}`,
          );
          return;
        }
      }

      const { error: deleteError } = await supabase
        .from("resources")
        .delete()
        .eq("id", resource.id);
      if (deleteError) {
        setError(
          `The resource record could not be removed: ${deleteError.message}. Retry the delete action to remove the remaining record.`,
        );
        return;
      }
      setResources((current) =>
        current.filter((item) => item.id !== resource.id),
      );
      setNotice(`"${resource.title}"${resource.file_type === "drive" ? " was removed." : " and its file were deleted."}`);
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? `Could not delete this paper: ${deleteError.message}`
          : "Could not delete this paper due to an unexpected error.",
      );
    } finally {
      setBusyResourceId("");
    }
  }

  if (!isSupabaseConfigured || !supabase) {
    return (
      <section className="rounded-3xl border border-amber-200 bg-white p-6 shadow-sm sm:p-8">
        <h1 className="text-xl font-semibold text-slate-900">
          Connect Supabase first
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Add the project URL and public key to <code>.env.local</code>, then
          restart the website before opening the staff panel.
        </p>
      </section>
    );
  }

  if (isCheckingSession) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-2 text-sm text-slate-500">
        <LoaderCircle size={18} className="animate-spin" />
        Checking staff session…
      </div>
    );
  }

  if (isCheckingAdmin) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-2 text-sm text-slate-500">
        <LoaderCircle size={18} className="animate-spin" />
        Verifying staff access…
      </div>
    );
  }

  if (!isAdmin && session) {
    return (
      <section className="mx-auto max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="grid size-12 place-items-center rounded-2xl bg-amber-50 text-amber-700">
          <ShieldCheck size={23} />
        </div>
        <h1 className="mt-5 text-2xl font-semibold tracking-tight text-slate-900">
          Staff access not enabled
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          You are signed in, but this account has not been added to the Hub
          staff list. Ask the Supabase project owner to grant access.
        </p>
        {error && (
          <p
            className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800"
            role="alert"
          >
            {error}
          </p>
        )}
        <div className="mt-5">
          <SignOutButton />
        </div>
      </section>
    );
  }

  if (!isAdmin) {
    return (
      <section className="mx-auto max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="grid size-12 place-items-center rounded-2xl bg-blue-50 text-blue-700">
          <ShieldCheck size={23} />
        </div>
        <p className="mt-5 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">
          Staff access
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          Paper review desk
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Sign in with the Google account that has been added to the Hub staff
          list. Student accounts do not have moderation access.
        </p>

        <GoogleSignInButton
          label="Continue with your staff Google account"
          className="mt-6 w-full"
        />
        <p className="mt-4 text-xs leading-5 text-slate-500">
          This is a staff-only page. Your Google account must be provisioned by
          the Supabase project owner.
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <header className="portal-hero flex flex-col gap-4 rounded-3xl p-5 text-white sm:flex-row sm:items-center sm:justify-between sm:p-7">
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-blue-50 text-blue-700">
            <ShieldCheck size={22} />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/90">
              NTU Hub administration
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">
              Admin workspace
            </h1>
            <p className="mt-1 text-sm text-white/90">
              Signed in as {session?.user.email}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 self-start rounded-2xl bg-white p-2 sm:self-auto">
          {adminSection === "submissions" && (
            <button
              type="button"
              onClick={() => setIsUploadOpen(true)}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#a51c30] px-3 text-sm font-semibold text-white transition hover:bg-[#8f182a]"
            >
              <Upload size={15} /> Add resource
            </button>
          )}
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
          >
            Sign out
          </button>
        </div>
      </header>

      <nav
        className="flex flex-wrap gap-2"
        aria-label="Admin sections"
      >
        <button
          type="button"
          aria-pressed={adminSection === "submissions"}
          onClick={() => setAdminSection("submissions")}
          className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition ${
            adminSection === "submissions"
              ? "bg-blue-700 text-white shadow-sm"
              : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          <FileText size={16} /> Papers & submissions
        </button>
        <button
          type="button"
          aria-pressed={adminSection === "plans"}
          onClick={() => setAdminSection("plans")}
          className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition ${
            adminSection === "plans"
              ? "bg-blue-700 text-white shadow-sm"
              : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          <BookOpen size={16} /> Departments & study plans
        </button>
        <button
          type="button"
          aria-pressed={adminSection === "timetables"}
          onClick={() => setAdminSection("timetables")}
          className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition ${
            adminSection === "timetables"
              ? "bg-blue-700 text-white shadow-sm"
              : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          <CalendarDays size={16} /> Timetables
        </button>
        {isOwner && (
          <button
            type="button"
            aria-pressed={adminSection === "access"}
            onClick={() => setAdminSection("access")}
            className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition ${
              adminSection === "access"
                ? "bg-blue-700 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            <UserPlus size={16} /> Add admin
          </button>
        )}
      </nav>

      {adminSection === "access" && isOwner ? (
        <AdminAccessManager />
      ) : adminSection === "plans" ? (
        <AdminStudyPlanManager />
      ) : adminSection === "timetables" ? (
        <AdminTimetableManager />
      ) : (
        <>
      <AdminResourceReports />
      <section className="grid gap-3 sm:grid-cols-3">
        {(
          [
            ["Pending review", counts.pending, "amber"],
            ["Published", counts.approved, "emerald"],
            ["Rejected", counts.rejected, "slate"],
          ] as const
        ).map(([label, count, color]) => (
          <article
            key={label}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <p className="text-sm text-slate-500">{label}</p>
            <p
              className={`mt-2 text-3xl font-semibold tracking-tight ${
                color === "amber"
                  ? "text-amber-700"
                  : color === "emerald"
                    ? "text-emerald-700"
                    : "text-slate-800"
              }`}
            >
              {count}
            </p>
          </article>
        ))}
      </section>

      <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Community submissions
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Preview each file before publishing it for students.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setError("");
              setIsLoading(true);
              setRefreshCount((count) => count + 1);
            }}
            disabled={isLoading}
            className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 sm:self-auto"
          >
            <RefreshCw size={15} className={isLoading ? "animate-spin" : ""} />
            Refresh list
          </button>
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            {statusFilters.map((status) => (
              <button
                key={status}
                type="button"
                aria-pressed={statusFilter === status}
                onClick={() => setStatusFilter(status)}
                className={`min-h-9 rounded-full px-3 text-xs font-semibold transition ${
                  statusFilter === status
                    ? "bg-blue-700 text-white shadow-sm"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {status === "all" ? "All" : formatStatus(status)}
                {status !== "all" && (
                  <span className="ml-1.5 opacity-75">
                    {counts[status]}
                  </span>
                )}
              </button>
            ))}
          </div>
          <label className="relative block w-full lg:max-w-sm">
            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search course, title, teacher…"
              aria-label="Search submissions"
              className="h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
            />
          </label>
        </div>

        {error && (
          <div
            className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800"
            role="alert"
          >
            <p>{error}</p>
            <button
              type="button"
              aria-label="Dismiss error"
              onClick={() => setError("")}
              className="shrink-0 rounded p-1 hover:bg-rose-100"
            >
              <X size={15} />
            </button>
          </div>
        )}
        {notice && (
          <p
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800"
            role="status"
          >
            {notice}
          </p>
        )}

        {isLoading ? (
          <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-slate-500">
            <LoaderCircle size={18} className="animate-spin" />
            Loading submissions…
          </div>
        ) : visibleResources.length ? (
          <div className="grid gap-3 xl:grid-cols-2">
            {visibleResources.map((resource) => {
              const isBusy = busyResourceId === resource.id;

              const isDriveLink = resource.file_type === "drive";
              const driveUrl = isDriveLink ? getGoogleDriveUrl(resource.file_url) : null;
              return (
                <article
                  key={resource.id}
                  className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-blue-700 shadow-sm">
                        {isDriveLink ? <Link2 size={19} /> : resource.file_type === "zip" ? <FileArchive size={19} /> : resource.file_type === "pdf" ? (
                          <FileText size={19} />
                        ) : (
                          <FileImage size={19} />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-semibold text-blue-700">
                          {resource.course_code && `${resource.course_code} / `}{resourceAudience(resource)}
                        </p>
                        <h3 className="mt-1 break-words text-sm font-semibold text-slate-900">
                          {resource.title}
                        </h3>
                        <p className="mt-1 text-xs text-slate-500">
                          {resource.course_title} · {resource.resource_type} ·{" "}
                          {resource.year}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                        resource.status === "pending"
                          ? "bg-amber-100 text-amber-800"
                          : resource.status === "approved"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {formatStatus(resource.status)}
                    </span>
                  </div>

                  <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                    <div>
                      <dt className="text-slate-400">Teacher</dt>
                      <dd className="mt-0.5 break-words font-medium text-slate-700">
                        {resource.teacher_name}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">Contributor</dt>
                      <dd className="mt-0.5 break-words font-medium text-slate-700">
                        {resource.contributor_name}
                        {resource.contributor_batch
                          ? ` · ${resource.contributor_batch}`
                          : ""}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-slate-400">Submitted</dt>
                      <dd className="mt-0.5 font-medium text-slate-700">
                        {new Date(resource.created_at).toLocaleString()}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-200 pt-4">
                    {isDriveLink ? (
                      driveUrl ? <a href={driveUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                        <Link2 size={15} aria-hidden="true" /> Open in Drive
                      </a> : <span className="self-center text-xs text-rose-700">Invalid Drive link</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPreviewResource(resource)}
                        disabled={isBusy}
                        className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                      >
                        {resource.file_type === "zip" ? "Download ZIP" : "Preview file"}
                      </button>
                    )}
                    {resource.status !== "approved" && (
                      <button
                        type="button"
                        onClick={() => void changeStatus(resource, "approved")}
                        disabled={isBusy || Boolean(busyResourceId) || (isDriveLink && !driveUrl)}
                        className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {isBusy ? (
                          <LoaderCircle size={14} className="animate-spin" />
                        ) : (
                          <Check size={14} />
                        )}
                        Approve & publish
                      </button>
                    )}
                    {resource.status === "pending" && (
                      <button
                        type="button"
                        onClick={() => void changeStatus(resource, "rejected")}
                        disabled={isBusy || Boolean(busyResourceId)}
                        className="inline-flex min-h-10 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 px-3 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 disabled:opacity-50"
                      >
                        Reject
                      </button>
                    )}
                    {resource.status === "approved" && (
                      <button
                        type="button"
                        onClick={() => void changeStatus(resource, "rejected")}
                        disabled={isBusy || Boolean(busyResourceId)}
                        className="inline-flex min-h-10 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 px-3 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 disabled:opacity-50"
                      >
                        Unpublish
                      </button>
                    )}
                    {resource.status === "approved" && resource.contributor_id && pendingApprovalEmails.has(resource.id) && (
                      <button type="button" disabled={Boolean(busyResourceId)}
                        onClick={() => void changeStatus(resource, "approved", true)}
                        className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                        <RefreshCw size={14} className={isBusy ? "animate-spin" : undefined} aria-hidden="true" />
                        Retry approval email
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void deleteResource(resource)}
                      disabled={isBusy || Boolean(busyResourceId)}
                      className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-rose-200 bg-white px-3 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"
                    >
                      {isBusy ? (
                        <LoaderCircle size={14} className="animate-spin" />
                      ) : (
                        <Trash2 size={14} />
                      )}
                      Delete permanently
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-5 py-12 text-center">
            <p className="font-medium text-slate-800">
              {resources.length
                ? "No submissions match these filters."
                : "No submissions yet."}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              New student uploads will appear here for review.
            </p>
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
          onSubmitted={(message) => {
            setIsUploadOpen(false);
            setNotice(message);
            setRefreshCount((count) => count + 1);
          }}
        />
      )}
        </>
      )}
    </div>
  );
}
