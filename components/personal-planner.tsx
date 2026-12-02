"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { CalendarClock, Check, ClipboardList, Pencil, Plus, Trash2 } from "lucide-react";
import { DeadlinePushControl } from "@/components/deadline-push-control";
import { useStudentDeadlines } from "@/lib/use-student-deadlines";
import type { Course } from "@/types/studyPlan";
import {
  campusTime, campusToday, classesForDay, deadlineKinds, emptyPlanner, entriesForSemester, findClassConflict, formatDeadlineDate, nextScheduledClass,
  readPlanner, saveEntry, weekdays, type ClassEntry, type Deadline, type DeadlineKind, type Planner, type Weekday,
} from "@/lib/semester-planner";

const field = "mt-1 block w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
const action = "inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold";
const primary = action + " bg-[#8f182a] text-white hover:bg-[#711827]";
const secondary = action + " border border-slate-200 bg-white text-slate-700 hover:bg-slate-50";
type Editor = { type: "class"; entry?: ClassEntry } | { type: "deadline"; entry?: Deadline };

export function PersonalPlanner({ account, courses, semesterKey, semesterLabel }: {
  account: string;
  courses: Course[];
  semesterKey?: string;
  semesterLabel?: string;
}) {
  const key = "ntu-semester-planner:" + account;
  const [initial] = useState(() => {
    try { return { planner: readPlanner(localStorage.getItem(key)), error: "" }; }
    catch { return { planner: emptyPlanner, error: "Saved planner data could not be read. Changes will only be kept for this visit." }; }
  });
  const [planner, setPlanner] = useState(initial.planner);
  const accountDeadlines = useStudentDeadlines(account, initial.planner.deadlines);
  const [storageError, setStorageError] = useState(initial.error);
  const [clock, setClock] = useState(() => ({ today: campusToday(), time: campusTime() }));
  const { today } = clock;
  const [selectedDay, setSelectedDay] = useState<Weekday>();
  const [editing, setEditing] = useState<{ semesterKey?: string; editor: Editor; id: string }>();
  const editor = editing?.semesterKey === semesterKey ? editing?.editor : undefined;
  const [formError, setFormError] = useState("");
  const [conflict, setConflict] = useState<ClassEntry>();
  const [notice, setNotice] = useState("");
  const [showCompleted, setShowCompleted] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setClock({ today: campusToday(), time: campusTime() }), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!editor) return;
    formRef.current?.scrollIntoView({ block: "start" });
    formRef.current?.querySelector<HTMLElement>('input:not([type="hidden"]), select')?.focus({ preventScroll: true });
  }, [editor]);

  const day = selectedDay ?? today.day;
  const semesterClasses = entriesForSemester(planner.classes, semesterKey);
  const dailyClasses = classesForDay(semesterClasses, day);
  const semesterDeadlines = entriesForSemester(accountDeadlines.deadlines, semesterKey)
    .sort((a,b) => a.date.localeCompare(b.date));
  const deadlines = semesterDeadlines.filter(item => item.done === showCompleted);
  const nextDeadline = semesterDeadlines.find(item => !item.done);
  const nextClass = nextScheduledClass(semesterClasses, today.day, clock.time);

  function save(updated: Planner) {
    setPlanner(updated);
    if (initial.error) return;
    try {
      localStorage.setItem(key, JSON.stringify(updated));
      setStorageError("");
    } catch {
      setStorageError("This browser could not save your changes. They will only be kept for this visit.");
    }
  }

  function open(next?: Editor) {
    setFormError("");
    setConflict(undefined);
    setEditing(next ? { semesterKey, editor: next, id: next.entry?.id ?? crypto.randomUUID() } : undefined);
    if (next) setNotice("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || !editing) return;
    const values = new FormData(event.currentTarget);
    const title = String(values.get("title") ?? "").trim();
    const { id } = editing;
    if (!title) {
      setFormError("Enter a title.");
      return;
    }

    if (editor.type === "class") {
      const start = String(values.get("start"));
      const end = String(values.get("end"));
      if (end <= start) {
        setFormError("End time must be after the start time.");
        return;
      }
      const classDay = values.get("day") as Weekday;
      const entry = {
        id, title, start, end, day: classDay, location: String(values.get("location")).trim(),
        semesterKey: editor.entry ? editor.entry.semesterKey : semesterKey,
      };
      const overlapping = findClassConflict(semesterClasses, entry);
      if (overlapping && (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") !== "allow-overlap") {
        setConflict(overlapping);
        return;
      }
      save({ ...planner, classes: saveEntry(planner.classes, entry) });
      setSelectedDay(classDay);
      setNotice(`${title} saved for ${classDay}.`);
    } else {
      const entry: Deadline = {
        id, title, kind: values.get("kind") as DeadlineKind, date: String(values.get("date")), done: editor.entry?.done ?? false,
        semesterKey: editor.entry ? editor.entry.semesterKey : semesterKey,
        reminders: values.has("reminders"),
      };
      if (!await accountDeadlines.change(id, entry, !editor.entry)) {
        setFormError("Could not save this deadline. Your changes are still in the form.");
        return;
      }
      setShowCompleted(editor.entry?.done ?? false);
      setNotice(`${title} deadline saved.`);
    }
    open();
  }

  async function toggleDeadline(entry: Deadline) {
    if (await accountDeadlines.change(entry.id, { ...entry, done: !entry.done })) {
      setNotice(entry.done ? `${entry.title} reopened.` : `${entry.title} marked complete.`);
    }
  }

  return (
    <section aria-label="Personal planner" className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <section className="hub-panel flex min-w-0 items-start gap-3 rounded-2xl p-4 sm:p-5">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700"><CalendarClock size={20} aria-hidden="true" /></span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-600">{nextClass?.inProgress ? "Class in progress" : "Next class"}</h2>
            {nextClass ? <>
              <p className="mt-1 break-words text-lg font-semibold text-slate-900">{nextClass.entry.title}</p>
              <p className="mt-1 text-sm text-slate-600">
                {nextClass.daysUntil === 0 ? "Today" : nextClass.daysUntil === 1 ? "Tomorrow" : nextClass.daysUntil === 7 ? `Next ${nextClass.entry.day}` : nextClass.entry.day}
                {" · "}{nextClass.entry.start}–{nextClass.entry.end}{nextClass.entry.location && ` · ${nextClass.entry.location}`}
              </p>
              <button type="button" className="mt-2 min-h-9 text-sm font-semibold text-blue-700 hover:underline" onClick={() => {
                setSelectedDay(nextClass.entry.day);
                document.getElementById("weekly-timetable")?.scrollIntoView({ block: "start" });
              }}>View timetable</button>
            </> : <p className="mt-1 text-sm text-slate-600">No scheduled classes. Add a class to start your timetable.</p>}
          </div>
        </section>
        <section className="hub-panel flex min-w-0 items-start gap-3 rounded-2xl p-4 sm:p-5">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-800"><ClipboardList size={20} aria-hidden="true" /></span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-600">{nextDeadline && nextDeadline.date < today.date ? "Overdue deadline" : "Next deadline"}</h2>
            {nextDeadline ? <>
              <p className="mt-1 break-words text-lg font-semibold text-slate-900">{nextDeadline.title}</p>
              <p className="mt-1 text-sm text-slate-600">{nextDeadline.kind} · {nextDeadline.date === today.date ? "Due today" : formatDeadlineDate(nextDeadline.date)}</p>
              <button type="button" className="mt-2 inline-flex min-h-9 items-center gap-1 text-sm font-semibold text-blue-700 hover:underline disabled:opacity-50"
                disabled={!accountDeadlines.loaded || accountDeadlines.busy} onClick={() => void toggleDeadline(nextDeadline)}><Check size={15} /> Mark done</button>
            </> : <p className="mt-1 text-sm text-slate-600">No open deadlines.</p>}
          </div>
        </section>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Personal planner</h2>
          <p className="mt-1 text-sm text-slate-600">{semesterLabel && `${semesterLabel} · `}Deadlines sync to your account. Classes stay in this browser.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondary} onClick={() => open({ type: "class" })}><Plus size={16} /> Add class</button>
          <button type="button" disabled={!accountDeadlines.loaded || accountDeadlines.busy}
            className={primary + " disabled:opacity-50"} onClick={() => open({ type: "deadline" })}><Plus size={16} /> Add deadline</button>
        </div>
      </div>
      {storageError && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{storageError}</p>}
      {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
      {editor && (
        <form ref={formRef} key={editor.type + (editor.entry?.id ?? "")} onSubmit={event => void submit(event)}
          onChange={() => { setFormError(""); setConflict(undefined); }}
          className="scroll-mt-24 space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="font-semibold">{editor.entry ? "Edit" : "Add"} {editor.type}</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {editor.type === "class" ? (
              <ClassTitleField key={semesterKey} courses={courses} initialTitle={editor.entry?.title} />
            ) : (
              <label className="text-sm font-medium sm:col-span-2">Title
                <input className={field} name="title" required maxLength={120} defaultValue={editor.entry?.title} />
              </label>
            )}
            {editor.type === "class" ? <>
              <label className="text-sm font-medium">Day
                <select name="day" className={field} defaultValue={editor.entry?.day ?? day}>{weekdays.map(item => <option key={item}>{item}</option>)}</select>
              </label>
              <label className="text-sm font-medium">Room or location
                <input className={field} name="location" maxLength={100} defaultValue={editor.entry?.location} />
              </label>
              <label className="text-sm font-medium">Starts
                <input className={field} type="time" name="start" required defaultValue={editor.entry?.start} />
              </label>
              <label className="text-sm font-medium">Ends
                <input className={field} type="time" name="end" required defaultValue={editor.entry?.end} />
              </label>
            </> : <>
              <label className="text-sm font-medium">Type
                <select name="kind" className={field} defaultValue={editor.entry?.kind}>{deadlineKinds.map(item => <option key={item}>{item}</option>)}</select>
              </label>
              <label className="text-sm font-medium">Due date
                <input className={field} type="date" name="date" required defaultValue={editor.entry?.date ?? today.date} />
              </label>
            </>}
          </div>
          {editor.type === "deadline" && <label className="flex items-start gap-2 text-sm text-slate-700">
            <input type="checkbox" name="reminders" className="mt-1 accent-[#8f182a]" defaultChecked={editor.entry?.reminders ?? !editor.entry} />
            <span>Send an email and notify enabled devices on the due date.</span>
          </label>}
          {formError && <p role="alert" className="text-sm text-rose-700">{formError}</p>}
          {conflict && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            This overlaps with <strong>{conflict.title}</strong> ({conflict.start} to {conflict.end}). Adjust the times or save anyway.
          </p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" value={conflict ? "allow-overlap" : undefined}
              disabled={editor.type === "deadline" && accountDeadlines.busy} className={primary + " disabled:opacity-50"}>
              {editor.type === "deadline" && accountDeadlines.busy ? "Saving…" : conflict ? "Save anyway" : `Save ${editor.type}`}
            </button>
            <button type="button" className={secondary} onClick={() => open()}>Cancel</button>
          </div>
        </form>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <section id="weekly-timetable" className="hub-panel min-w-0 scroll-mt-24 space-y-4 rounded-2xl p-5">
          <h3 className="flex items-center gap-2 font-semibold"><CalendarClock size={19} className="text-[#8f182a]" /> Weekly timetable</h3>
          <div className="flex flex-wrap gap-1" aria-label="Timetable day" role="group">
            {weekdays.map(item => {
              const count = semesterClasses.filter(entry => entry.day === item).length;
              return <button key={item} type="button" aria-label={`${item}, ${count} ${count === 1 ? "class" : "classes"}`} aria-pressed={day === item} onClick={() => setSelectedDay(item)} className={`min-h-9 rounded-lg px-2.5 text-xs font-semibold ${day === item ? "bg-[#8f182a] text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
                {item.slice(0,3)}{count > 0 && <span className="ml-1 opacity-80">{count}</span>}
              </button>;
            })}
          </div>
          <div className="flex items-center justify-between gap-2 text-sm font-medium text-slate-600">
            <p>{day}{day === today.day && " (today)"}</p>
            {day !== today.day && <button type="button" className="min-h-9 font-semibold text-[#8f182a] hover:underline" onClick={() => setSelectedDay(undefined)}>Back to today</button>}
          </div>
          {dailyClasses.length ? <ul className="divide-y divide-slate-100">
            {dailyClasses.map(entry => <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="min-w-0 break-words"><p className="font-medium">{entry.title}</p><p className="text-sm text-slate-600">{entry.start} to {entry.end}{entry.location && " / " + entry.location}</p>
                {semesterKey && !entry.semesterKey && <p className="text-xs text-slate-500">Shared across semesters</p>}
              </div>
              <EntryActions title={entry.title} onEdit={() => open({type:"class", entry})} onDelete={() => save({...planner, classes:planner.classes.filter(item => item.id !== entry.id)})} />
            </li>)}
          </ul> : <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">No classes added for {day}.</p>}
        </section>
        <section id="deadlines" className="hub-panel min-w-0 scroll-mt-24 space-y-4 rounded-2xl p-5">
          <h3 className="flex items-center gap-2 font-semibold"><ClipboardList size={19} className="text-[#8f182a]" /> Deadlines</h3>
          <DeadlinePushControl />
          {accountDeadlines.error && <div role="alert" className="flex flex-wrap gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            {accountDeadlines.error}
            {!accountDeadlines.loaded && <button type="button" className="font-semibold underline" onClick={accountDeadlines.retry}>Retry</button>}
          </div>}
          {!accountDeadlines.loaded && !accountDeadlines.error && <p role="status" className="text-sm text-slate-600">Loading account deadlines…</p>}
          <div className="flex gap-2" aria-label="Deadline status" role="group">
            <button type="button" className={showCompleted ? secondary : primary} aria-pressed={!showCompleted} onClick={() => setShowCompleted(false)}>To do</button>
            <button type="button" className={showCompleted ? primary : secondary} aria-pressed={showCompleted} onClick={() => setShowCompleted(true)}>Completed</button>
          </div>
          {deadlines.length ? <ul className="divide-y divide-slate-100">
            {deadlines.map(entry => <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="min-w-0 break-words">
                <p className="font-medium">{entry.title}</p>
                <p className="text-sm text-slate-600">{entry.kind} / <time dateTime={entry.date}>{formatDeadlineDate(entry.date)}</time>
                  {!entry.done && entry.date < today.date && <strong className="ml-2 text-rose-700">Overdue</strong>}
                  {!entry.done && entry.date === today.date && <strong className="ml-2 text-amber-800">Due today</strong>}
                </p>
                {entry.reminders && !entry.done && entry.date >= today.date && <p className="text-xs text-slate-500">Due-date reminders on</p>}
                {semesterKey && !entry.semesterKey && <p className="text-xs text-slate-500">Shared across semesters</p>}
              </div>
              {accountDeadlines.loaded && <EntryActions title={entry.title} disabled={accountDeadlines.busy}
                onEdit={() => open({ type: "deadline", entry })}
                onDelete={() => void accountDeadlines.change(entry.id)}>
                <button type="button" disabled={accountDeadlines.busy} className={secondary + " disabled:opacity-50"} onClick={() => void toggleDeadline(entry)}><Check size={15} /> {entry.done ? "Reopen" : "Mark done"}</button>
              </EntryActions>}
            </li>)}
          </ul> : accountDeadlines.loaded && <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">{showCompleted ? "No completed deadlines yet." : "No deadlines to do."}</p>}
        </section>
      </div>
    </section>
  );
}

function ClassTitleField({ courses, initialTitle }: { courses: Course[]; initialTitle?: string }) {
  const courseValue = (course: Course) => JSON.stringify([course.id ?? course.code, course.title]);
  const [selection, setSelection] = useState(() => {
    const match = courses.find(course => course.title === initialTitle);
    return match ? courseValue(match) : initialTitle ? "custom" : "";
  });
  const course = courses.find(item => courseValue(item) === selection);
  const isCustom = selection === "custom" || !courses.length;

  return (
    <div className="min-w-0 space-y-3 sm:col-span-2">
      {courses.length > 0 && (
        <label className="block text-sm font-medium">Class title
          <select
            className={field}
            value={isCustom || course ? selection : ""}
            onChange={event => setSelection(event.target.value)}
            required
          >
            <option value="" disabled>Select a subject</option>
            {courses.map((item, index) => (
              <option key={item.id ?? index} value={courseValue(item)}>{item.code} — {item.title}</option>
            ))}
            <option value="custom">Custom class</option>
          </select>
        </label>
      )}
      {isCustom ? (
        <label className="block text-sm font-medium">Custom class title
          <input className={field} name="title" required maxLength={120} defaultValue={initialTitle} />
        </label>
      ) : (
        <input type="hidden" name="title" value={course?.title ?? ""} />
      )}
    </div>
  );
}

function EntryActions({ title, onEdit, onDelete, children, disabled }: {
  title: string; onEdit: () => void; onDelete: () => void; children?: React.ReactNode; disabled?: boolean;
}) {
  return <div className="flex flex-wrap items-center gap-1">
    {children}
    <button type="button" disabled={disabled} className={secondary + " disabled:opacity-50"} aria-label={`Edit ${title}`} onClick={onEdit}><Pencil size={15} /></button>
    <button type="button" disabled={disabled} className={secondary + " disabled:opacity-50"} aria-label={`Delete ${title}`} onClick={() => { if (window.confirm(`Delete "${title}"?`)) onDelete(); }}><Trash2 size={15} /></button>
  </div>;
}
