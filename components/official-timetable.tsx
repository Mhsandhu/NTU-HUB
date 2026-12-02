"use client";

import { CalendarDays, Pencil } from "lucide-react";
import { useEffect, useState } from "react";
import { TimetableImageViewer } from "@/components/timetable-image-viewer";
import { supabase } from "@/lib/supabase";
import { sectionLabel, timetableBucket, timetableKey, type Timetable } from "@/lib/timetables";

const field = "mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm";

export function OfficialTimetable({ account, onSelect }: { account: string; onSelect: (row: Timetable) => void }) {
  const storageKey = `ntu-official-timetable:${account}`;
  const [selected, setSelected] = useState(() => {
    try { return localStorage.getItem(storageKey) ?? ""; } catch { return ""; }
  });
  const [rows, setRows] = useState<Timetable[]>();
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [program, setProgram] = useState("");
  const [batch, setBatch] = useState("");
  const [storageError, setStorageError] = useState(false);
  const current = rows?.find(row => timetableKey(row) === selected);
  const available = rows ?? [];
  const programs = Array.from(new Map(available.map(row => [row.program, row.label])))
    .sort((a, b) => a[1].localeCompare(b[1]));
  const batches = Array.from(new Set(available.filter(row => row.program === program).map(row => row.batch))).sort().reverse();
  const sections = available.filter(row => row.program === program && row.batch === batch);

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let latest = 0;
    async function load() {
      const request = ++latest;
      const { data, error } = await client!.from("official_timetables").select("*")
        .order("program").order("batch").order("semester").order("section").returns<Timetable[]>();
      if (request !== latest) return;
      if (error) setLoadError("Could not load official timetables.");
      else { setLoadError(""); setRows(data); }
    }
    function onVisible() {
      if (document.visibilityState === "visible") void load();
    }
    void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => { latest++; document.removeEventListener("visibilitychange", onVisible); };
  }, [attempt]);

  function choose(row: Timetable) {
    const key = timetableKey(row);
    setSelected(key);
    setShowForm(false);
    onSelect(row);
    try { localStorage.setItem(storageKey, key); setStorageError(false); }
    catch { setStorageError(true); }
  }

  return (
    <section aria-label="Official timetable" className="hub-panel space-y-4 rounded-2xl p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold"><CalendarDays size={20} className="text-[#8f182a]" aria-hidden="true" /> My timetable</h2>
          {current && <p className="mt-1 text-sm text-slate-600">{current.label} · Batch {current.batch} · {sectionLabel(current)}</p>}
        </div>
        {current && <button type="button" aria-expanded={showForm} onClick={() => {
          setProgram(current.program);
          setBatch(current.batch);
          setShowForm(value => !value);
        }} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-[#8f182a] hover:bg-rose-50">
          <Pencil size={15} aria-hidden="true" /> {showForm ? "Cancel" : "Change section"}
        </button>}
      </div>
      {loadError && <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-rose-800">
        {loadError} <button type="button" className="font-semibold underline" onClick={() => setAttempt(value => value + 1)}>Retry</button>
      </div>}
      {!rows && !loadError && <p role="status" className="text-sm text-slate-600">Loading timetable…</p>}
      {rows?.length === 0 && <p className="text-sm text-slate-600">The university timetable has not been published yet.</p>}
      {available.length > 0 && (showForm || !current) && (
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-sm font-semibold">Department
            <select value={program} className={field} onChange={event => { setProgram(event.target.value); setBatch(""); }}>
              <option value="">Choose department</option>
              {programs.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold">Batch
            <select value={batch} disabled={!program} className={field} onChange={event => setBatch(event.target.value)}>
              <option value="">Choose batch</option>
              {batches.map(year => <option key={year} value={year}>{year}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold">Section
            <select value={current?.program === program && current.batch === batch ? selected : ""} disabled={!batch} className={field} onChange={event => {
              const row = sections.find(item => timetableKey(item) === event.target.value);
              if (row) choose(row);
            }}>
              <option value="">Choose section</option>
              {sections.map(row => <option key={timetableKey(row)} value={timetableKey(row)}>{sectionLabel(row)}</option>)}
            </select>
          </label>
        </div>
      )}
      {!current && selected && available.length > 0 && <p className="text-sm text-amber-800">Your saved section’s timetable is no longer published. Choose an available section.</p>}
      {storageError && <p role="alert" className="text-sm text-amber-800">This browser could not remember your selection.</p>}
      {current && <PublishedTimetableImage key={current.image_path} row={current} />}
    </section>
  );
}

function PublishedTimetableImage({ row }: { row: Timetable }) {
  const [state, setState] = useState<{ url?: string; error?: boolean }>({});
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const images = supabase?.storage.from(timetableBucket);
    if (!images) return;
    async function load() {
      const { data, error } = await images!.createSignedUrl(row.image_path, 7200);
      if (active) setState(error ? { error: true } : { url: data.signedUrl });
    }
    void load();
    const timer = window.setInterval(() => void load(), 60 * 60 * 1000);
    return () => { active = false; window.clearInterval(timer); };
  }, [row.image_path, attempt]);

  if (state.error) return <p role="alert" className="text-sm text-rose-800">
    Could not open the timetable image. <button type="button" className="font-semibold underline" onClick={() => { setState({}); setAttempt(value => value + 1); }}>Retry</button>
  </p>;
  if (!state.url) return <p role="status" className="text-sm text-slate-600">Opening timetable image…</p>;
  return <TimetableImageViewer key={state.url} src={state.url} label={`${row.label} · ${sectionLabel(row)} timetable`} />;
}
