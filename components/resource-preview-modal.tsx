"use client";

import { useEffect, useState } from "react";
import { Download, ExternalLink, FileArchive, FileText, Image as ImageIcon, X } from "lucide-react";
import { resourceAudience } from "@/lib/resource-collections";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import type { Resource } from "@/types/resource";

export function ResourcePreviewModal({
  resource,
  onClose,
}: {
  resource: Resource;
  onClose: () => void;
}) {
  const [fileUrl, setFileUrl] = useState("");
  const [error, setError] = useState("");
  const isZip = resource.file_type === "zip";

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    let active = true;
    async function getPreviewUrl() {
      try {
        const { data, error: signedUrlError } = await supabase!.storage
          .from("past-papers")
          .createSignedUrl(resource.file_url, 300, isZip ? { download: true } : undefined);
        if (!active) return;
        if (signedUrlError) {
          setError(`Could not create a preview link: ${signedUrlError.message}`);
          return;
        }
        setFileUrl(data.signedUrl);
      } catch (previewError) {
        if (!active) return;
        setError(
          previewError instanceof Error
            ? `Could not create a preview link: ${previewError.message}`
            : "Could not create a preview link due to an unexpected error.",
        );
      }
    }
    void getPreviewUrl();
    return () => {
      active = false;
    };
  }, [resource.file_url, isZip]);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-sm sm:items-center sm:p-5"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="resource-preview-title"
        className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl border border-white/70 bg-white shadow-2xl sm:rounded-2xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-slate-100 px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700">
              {isZip ? <FileArchive size={19} /> : resource.file_type === "pdf" ? (
                <FileText size={19} />
              ) : (
                <ImageIcon size={19} />
              )}
            </span>
            <div className="min-w-0">
              <p className="font-mono text-[11px] font-medium text-slate-500">
                {resource.course_code || resourceAudience(resource)} · {resource.resource_type}
              </p>
              <h2
                id="resource-preview-title"
                className="mt-1 break-words text-sm font-semibold text-slate-900 sm:text-base"
              >
                {resource.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="grid size-9 shrink-0 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <X size={18} />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-auto bg-slate-100 p-3 sm:p-5">
          {!isSupabaseConfigured || !supabase ? (
            <div className="mx-auto max-w-xl rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
              Supabase is not configured, so the real document cannot be
              loaded.
            </div>
          ) : error ? (
            <div
              className="mx-auto max-w-xl rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800"
              role="alert"
            >
              {error}
            </div>
          ) : fileUrl && isZip ? (
            <p className="p-4 text-sm text-slate-700">Download this ZIP to review the archive.</p>
          ) : fileUrl ? (
            <iframe
              title={`Preview of ${resource.title}`}
              src={fileUrl}
              className="h-[65vh] min-h-80 w-full rounded-xl border border-slate-200 bg-white"
            />
          ) : (
            <div className="grid min-h-72 place-items-center text-sm text-slate-500">
              {isZip ? "Preparing ZIP download…" : "Preparing secure preview…"}
            </div>
          )}
        </div>

        <footer className="flex flex-col-reverse gap-2 border-t border-slate-100 p-4 sm:flex-row sm:justify-end">
          {fileUrl && !isZip && (
            <a
              href={fileUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <ExternalLink size={15} /> Open in new tab
            </a>
          )}
          {fileUrl && (
            <a
              href={fileUrl}
              download
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#a51c30] px-4 text-sm font-semibold text-white transition hover:bg-[#8f182a]"
            >
              <Download size={15} /> {isZip ? "Download ZIP" : "Download"}
            </a>
          )}
        </footer>
      </section>
    </div>
  );
}
