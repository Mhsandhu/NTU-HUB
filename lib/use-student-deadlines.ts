"use client";

import { useEffect, useState } from "react";
import { deadlineKinds, saveEntry, type Deadline } from "@/lib/semester-planner";
import { supabase } from "@/lib/supabase";

const fields = "id,title,kind,due_date,done,semester_key,reminders";
type DeadlineRow = {
  id: string; title: string; kind: Deadline["kind"]; due_date: string;
  done: boolean; semester_key: string | null; reminders: boolean;
};

function fromRow(row: DeadlineRow): Deadline {
  return {
    id: row.id, title: row.title, kind: row.kind, date: row.due_date,
    done: row.done, semesterKey: row.semester_key ?? undefined, reminders: row.reminders,
  };
}

function toRow(deadline: Deadline): DeadlineRow {
  return {
    id: deadline.id, title: deadline.title, kind: deadline.kind, due_date: deadline.date,
    done: deadline.done, semester_key: deadline.semesterKey ?? null, reminders: deadline.reminders ?? false,
  };
}

function isLegacyDeadline(entry: Deadline) {
  return entry && typeof entry.id === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(entry.id) &&
    typeof entry.title === "string" && entry.title.trim().length > 0 && entry.title.length <= 120 &&
    deadlineKinds.includes(entry.kind) && typeof entry.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(entry.date) &&
    new Date(entry.date).toJSON()?.slice(0, 10) === entry.date &&
    typeof entry.done === "boolean" && (entry.semesterKey === undefined || typeof entry.semesterKey === "string" && entry.semesterKey.length <= 160);
}

export function useStudentDeadlines(account: string, legacy: Deadline[]) {
  const [state, setState] = useState<{ deadlines: Deadline[]; loaded: boolean; error: string }>(
    { deadlines: legacy, loaded: false, error: "" },
  );
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const client = supabase;
    async function load() {
      if (!client) throw new Error("Database unavailable");
      const importKey = `ntu-deadlines-imported:${account}`;
      if (legacy.length && !localStorage.getItem(importKey)) {
        const rows = legacy.filter(isLegacyDeadline).map(entry => ({
          ...toRow(entry), student_id: account, reminders: false,
        }));
        if (rows.length) {
          const { error } = await client.from("student_deadlines")
            .upsert(rows, { onConflict: "student_id,id", ignoreDuplicates: true });
          if (error) throw error;
        }
        try { localStorage.setItem(importKey, "1"); } catch { /* Import is idempotent. */ }
      }
      const { data, error } = await client.from("student_deadlines").select(fields)
        .eq("student_id", account).order("due_date").order("id").returns<DeadlineRow[]>();
      if (error) throw error;
      if (active) setState({ deadlines: data.map(fromRow), loaded: true, error: "" });
    }
    void load().catch(() => {
      if (active) setState(current => ({ ...current, error: "Could not load account deadlines. Try again." }));
    });
    return () => { active = false; };
  }, [account, legacy, attempt]);

  async function change(id: string, entry?: Deadline, create = false) {
    if (!supabase || busy || !state.loaded) return false;
    setBusy(true);
    setState(current => ({ ...current, error: "" }));
    const table = supabase.from("student_deadlines");
    try {
      if (entry) {
        const row = toRow(entry);
        const query = create
          ? table.upsert({ ...row, student_id: account }, { onConflict: "student_id,id" })
          : table.update(row).eq("student_id", account).eq("id", id);
        const { data, error } = await query.select(fields).single<DeadlineRow>();
        if (error) throw error;
        setState(current => ({ ...current, deadlines: saveEntry(current.deadlines, fromRow(data)) }));
      } else {
        const { error } = await table.delete().eq("student_id", account).eq("id", id);
        if (error) throw error;
        setState(current => ({ ...current, deadlines: current.deadlines.filter(item => item.id !== id) }));
      }
      return true;
    } catch {
      setState(current => ({ ...current, error: "Could not save the deadline change. Try again." }));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { ...state, busy, change, retry: () => {
    setState(current => ({ ...current, error: "" }));
    setAttempt(current => current + 1);
  } };
}
