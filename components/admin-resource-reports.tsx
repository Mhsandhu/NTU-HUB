"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type Report = {
  resource_id: string;
  reporter_id: string;
  reason: string;
  details?: string;
  resources: { title: string } | null;
};

export function AdminResourceReports() {
  const [reports, setReports] = useState<Report[]>();
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [resolving, setResolving] = useState(false);
  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let active = true;
    async function load(database: NonNullable<typeof supabase>) {
      try {
        const result = await database.from("resource_reports")
          .select("resource_id,reporter_id,reason,details,resources(title)")
          .eq("resolved", false).order("created_at").limit(50).returns<Report[]>();
        if (!active) return;
        if (result.error) {
          setError(["PGRST205", "42703"].includes(result.error.code) ? "Apply the latest Supabase migration to enable report details." : "Could not load reports.");
        } else {
          setReports(result.data);
          setError("");
        }
      } catch {
        if (active) setError("Could not load reports.");
      }
    }
    void load(client);
    return () => { active = false; };
  }, [refresh]);

  async function resolve(report: Report) {
    if (!supabase || resolving) return;
    setResolving(true);
    try {
      const { error } = await supabase.from("resource_reports").update({ resolved: true })
        .eq("resource_id", report.resource_id).eq("reporter_id", report.reporter_id).select("resource_id").single();
      if (error) throw error;
      setRefresh(value => value + 1);
    } catch {
      setError("Could not resolve this report. Try again.");
    } finally {
      setResolving(false);
    }
  }

  return (
    <details className="rounded-2xl border border-slate-200 bg-white p-4">
      <summary className="cursor-pointer font-semibold">Resource issue reports {reports && reports.length ? `(${reports.length}${reports.length === 50 ? "+" : ""})` : ""}</summary>
      {error && <p role="status" className="mt-3 text-sm text-amber-800">{error} <button type="button" className="underline" onClick={() => setRefresh(value => value + 1)}>Refresh</button></p>}
      {reports ? (
        reports.length ? <ul className="mt-2 divide-y divide-slate-100">
          {reports.map(report => <li key={report.resource_id + report.reporter_id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
            <div>
              <Link href={`/admin?resource=${encodeURIComponent(report.resource_id)}`} className="font-semibold text-blue-700 hover:underline">{report.resources?.title ?? "Resource"}</Link>
              <p className="text-slate-600">{report.reason}</p>
              {report.details && <p className="mt-1 whitespace-pre-wrap break-words text-slate-700">{report.details}</p>}
            </div>
            <button type="button" disabled={resolving} className="rounded-lg border px-3 py-2 text-xs font-semibold" onClick={() => void resolve(report)}>Mark resolved</button>
          </li>)}
        </ul> : <p className="mt-3 text-sm text-slate-600">No open reports.</p>
      ) : !error && <p className="mt-3 text-sm text-slate-600">Loading reports...</p>}
    </details>
  );
}
