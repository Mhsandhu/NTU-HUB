"use client";

import { useState, type FormEvent } from "react";
import { Flag } from "lucide-react";
import { reportDetailsLimit, reportReasons } from "@/lib/resource-reports";

export function ResourceIssueForm({ resourceId }: { resourceId: string }) {
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [reason, setReason] = useState<typeof reportReasons[number]>(reportReasons[0]);

  async function report(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSending || sent) return;
    const details = String(new FormData(event.currentTarget).get("details") ?? "").trim();
    if (reason === "Other" && !details) {
      setMessage("Describe the issue before sending.");
      return;
    }
    setIsSending(true);
    setMessage("");
    try {
      const response = await fetch("/api/resource-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resourceId, reason, details }),
      });
      const result = await response.json();
      setMessage(typeof result?.message === "string" ? result.message : "Could not send your report. Try again.");
      if (response.ok && result?.saved === true) setSent(true);
    } catch {
      setMessage("Could not send your report. Try again.");
    } finally {
      setIsSending(false);
    }
  }

  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-xs font-semibold text-slate-600"><Flag size={13} className="mr-1 inline" aria-hidden="true" /> Report an issue</summary>
      <form onSubmit={report} className="mt-2 grid gap-2">
        {!sent && <>
          <label className="min-w-0 text-xs font-medium">Issue
            <select
              value={reason}
              disabled={isSending}
              onChange={event => { setReason(event.target.value as typeof reason); setMessage(""); }}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2"
            >
              {reportReasons.map(option => <option key={option}>{option}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium">
            {reason === "Other" ? "Describe the issue (required)" : "Add details (optional)"}
            <textarea name="details" required={reason === "Other"} maxLength={reportDetailsLimit} disabled={isSending} rows={3}
              className="mt-1 block w-full resize-y rounded-lg border border-slate-300 bg-white p-2" />
          </label>
          <p className="text-xs leading-5 text-slate-600">Your sign-in email is shared with the Hub owner so they can reply.</p>
          <button type="submit" disabled={isSending} className="justify-self-start rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold">{isSending ? "Sending..." : "Send report"}</button>
        </>}
        {message && <p className="w-full text-xs text-slate-700" role="status">{message}</p>}
      </form>
    </details>
  );
}
