"use client";

import { FileUp, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { TimetableImageViewer } from "@/components/timetable-image-viewer";
import { readTimetablePdf } from "@/lib/prepare-timetable-pdf";
import { supabase } from "@/lib/supabase";
import { programKey, sectionLabel, timetableBucket, timetableKey, type Timetable } from "@/lib/timetables";

type Prepared = Awaited<ReturnType<typeof readTimetablePdf>>;
type Page = Prepared["pages"][number] & { include: boolean };
const field = "min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm";
const button = "inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-semibold disabled:opacity-50";

export function AdminTimetableManager() {
  const input = useRef<HTMLInputElement>(null);
  const prepared = useRef<Prepared | null>(null);
  const mounted = useRef(false);
  const [fileName, setFileName] = useState("");
  const [pages, setPages] = useState<Page[]>([]);
  const [published, setPublished] = useState<Timetable[]>([]);
  const [preview, setPreview] = useState<{ number: number; url: string }>();
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from("official_timetables").select("*")
      .order("updated_at", { ascending: false }).returns<Timetable[]>();
    if (!mounted.current) return;
    if (error) setError("Could not load published timetables. Check that the timetable migration has been applied.");
    else setPublished(data);
  }, []);

  useEffect(() => {
    mounted.current = true;
    void Promise.resolve().then(refresh);
    return () => {
      mounted.current = false;
      void prepared.current?.close();
      prepared.current = null;
    };
  }, [refresh]);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview.url);
  }, [preview]);

  async function read(file: File) {
    setBusy("Reading PDF…");
    setError("");
    setNotice("");
    setPages([]);
    setPreview(undefined);
    try {
      await prepared.current?.close();
      prepared.current = null;
      const pdf = await readTimetablePdf(file);
      if (!mounted.current) { await pdf.close(); return; }
      prepared.current = pdf;
      setFileName(file.name);
      setPages(pdf.pages.map(page => ({ ...page, include: true })));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not read this PDF.");
    } finally {
      setBusy("");
    }
  }

  function update(number: number, patch: Partial<Page>) {
    setPages(current => current.map(page => page.number === number ? { ...page, ...patch } : page));
  }

  async function viewPage(number: number) {
    if (!prepared.current) return;
    setBusy("Opening preview…");
    setError("");
    try {
      const blob = await prepared.current.render(number);
      if (mounted.current) setPreview({ number, url: URL.createObjectURL(blob) });
    } catch {
      setError("Could not render this page.");
    } finally {
      setBusy("");
    }
  }

  async function publish() {
    const pdf = prepared.current;
    if (!supabase || !pdf || busy) return;
    const uploadId = crypto.randomUUID();
    const rows = pages.filter(page => page.include).map(page => ({
      program: programKey(page.label), batch: page.batch.trim(), semester: page.semester,
      section: page.section.trim().toUpperCase(), label: page.label.trim(),
      image_path: `${uploadId}/${page.number}.webp`,
      source_name: fileName.slice(0, 255), page_number: page.number,
    }));
    if (!rows.length || rows.some(row => !/^[a-z0-9]{2,40}$/.test(row.program) ||
      !/^20\d{2}$/.test(row.batch) || !Number.isInteger(row.semester) || row.semester < 1 || row.semester > 8 ||
      !/^[A-Z0-9-]{1,12}$/.test(row.section) || row.label.length > 60)) {
      setError("Complete the department, batch year, semester and section for every selected page. Use ALL for a single section.");
      return;
    }
    if (new Set(rows.map(timetableKey)).size !== rows.length) {
      setError("Two or more pages have the same department, batch, semester and section. Correct the mapping before publishing.");
      return;
    }

    const images = supabase.storage.from(timetableBucket);
    const staged: string[] = [];
    let publishing = false;
    setError("");
    setNotice("");
    try {
      for (const [index, row] of rows.entries()) {
        setBusy(`Converting and uploading ${index + 1} of ${rows.length}…`);
        const blob = await pdf.render(row.page_number);
        staged.push(row.image_path);
        const { error } = await images.upload(row.image_path, blob, { contentType: "image/webp", cacheControl: "300" });
        if (error) throw new Error(`Could not upload page ${row.page_number}. Check the timetable bucket and try again.`);
      }
      setBusy("Publishing timetable…");
      publishing = true;
      const { data, error } = await supabase.rpc("publish_official_timetables", { pages: rows });
      if (error) {
        // A transport failure can occur after commit. Leave the files available for that case.
        if (/^[0-9A-Z]{5}$/.test(error.code ?? "") && !error.code.startsWith("PGRST")) publishing = false;
        throw new Error("Could not confirm publication. Check Published timetables before retrying.");
      }
      const oldPaths = Array.isArray(data) ? data.filter((path): path is string => typeof path === "string") : [];
      if (oldPaths.length) {
        const { error } = await images.remove(oldPaths);
        if (error) setError("The new timetable is live. Some replaced image files could not be removed.");
      }
      setNotice(`${rows.length} timetable ${rows.length === 1 ? "page" : "pages"} published.`);
      setPages([]);
      setPreview(undefined);
      if (input.current) input.current.value = "";
      prepared.current = null;
      await pdf.close();
      await refresh();
    } catch (cause) {
      if (!publishing && staged.length) await images.remove(staged);
      setError(cause instanceof Error ? cause.message : "Could not publish this timetable.");
      if (publishing) await refresh();
    } finally {
      setBusy("");
    }
  }

  async function remove(rows: Timetable[]) {
    if (!supabase || busy || !window.confirm(`Delete ${rows.length === 1 ? `${rows[0].label}, ${sectionLabel(rows[0])}` : `${rows.length} pages from this upload`}?`)) return;
    setBusy("Deleting timetable…");
    setError("");
    setNotice("");
    try {
      const { data, error } = await supabase.from("official_timetables").delete()
        .in("image_path", rows.map(row => row.image_path)).select("image_path");
      if (error) throw error;
      const paths: string[] = data.map(row => row.image_path);
      if (paths.length) {
        const { error } = await supabase.storage.from(timetableBucket).remove(paths);
        if (error) setError("The timetable was removed from students’ view. Some image files could not be deleted.");
        setNotice(`${paths.length} timetable ${paths.length === 1 ? "page" : "pages"} removed.`);
      }
      await refresh();
    } catch {
      setError("Could not delete the timetable. Try again.");
    } finally {
      setBusy("");
    }
  }

  const groups = new Map<string, Timetable[]>();
  for (const row of published) {
    const id = row.image_path.split("/")[0];
    const group = groups.get(id) ?? [];
    group.push(row);
    groups.set(id, group);
  }

  return (
    <section className="hub-panel space-y-5 rounded-2xl p-4 sm:p-6">
      <div>
        <h2 className="text-xl font-semibold">Official timetables</h2>
        <p className="mt-1 text-sm text-slate-600">Upload one PDF. Each published page becomes the timetable image for its assigned section.</p>
      </div>
      <label className="block text-sm font-semibold">Timetable PDF
        <input ref={input} type="file" accept=".pdf,application/pdf" disabled={Boolean(busy)} className="mt-2 block max-w-full text-sm"
          onChange={event => { const file = event.target.files?.[0]; if (file) void read(file); }} />
      </label>
      {busy && <p role="status" className="text-sm font-medium text-slate-600">{busy}</p>}
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      {pages.length > 0 && (
        <fieldset disabled={Boolean(busy)} className="min-w-0 space-y-3">
          <legend className="font-semibold">Review page assignments</legend>
          <p className="text-sm text-slate-600">Confirm the batch years and sections before publishing. Matching sections will get the new image.</p>
          {preview && <TimetableImageViewer key={preview.url} src={preview.url} label={`PDF page ${preview.number} preview`} />}
          <div className="max-h-[28rem] space-y-2 overflow-y-auto rounded-xl border border-slate-200 p-2">
            {pages.map(page => (
              <div key={page.number} className="grid grid-cols-2 items-end gap-2 rounded-lg bg-slate-50 p-2 sm:grid-cols-6">
                <label className="flex min-h-10 items-center gap-2 text-sm font-medium"><input type="checkbox" checked={page.include}
                  onChange={event => update(page.number, { include: event.target.checked })} /> Page {page.number}</label>
                <label className="text-xs font-medium">Department
                  <input className={field} value={page.label} maxLength={60} placeholder="BSCS" onChange={event => update(page.number, { label: event.target.value })} />
                </label>
                <label className="text-xs font-medium">Batch year
                  <input className={field} value={page.batch} inputMode="numeric" maxLength={4} placeholder="2026" onChange={event => update(page.number, { batch: event.target.value })} />
                </label>
                <label className="text-xs font-medium">Semester
                  <select className={field} value={page.semester} onChange={event => update(page.number, { semester: Number(event.target.value) })}>
                    <option value={0}>Choose</option>
                    {Array.from({ length: 8 }, (_, index) => <option key={index + 1}>{index + 1}</option>)}
                  </select>
                </label>
                <label className="text-xs font-medium">Section
                  <input className={field} value={page.section} maxLength={12} placeholder="A or ALL" onChange={event => update(page.number, { section: event.target.value.toUpperCase() })} />
                </label>
                <button type="button" className={button + " justify-center"} onClick={() => void viewPage(page.number)}>Preview</button>
              </div>
            ))}
          </div>
          <button type="button" className={button + " bg-[#8f182a] text-white"} onClick={() => void publish()}><FileUp size={16} /> Publish selected pages</button>
        </fieldset>
      )}
      <div className="space-y-2 border-t border-slate-200 pt-4">
        <h3 className="font-semibold">Published timetables</h3>
        {groups.size === 0 && <p className="text-sm text-slate-600">No timetables published yet.</p>}
        {Array.from(groups, ([id, rows]) => (
          <details key={id} className="rounded-xl border border-slate-200 p-3">
            <summary className="cursor-pointer break-all text-sm font-semibold">{rows[0].source_name} · {rows.length} {rows.length === 1 ? "page" : "pages"}</summary>
            <ul className="mt-2 divide-y divide-slate-100">
              {rows.map(row => <li key={row.image_path} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span>{row.label} · Batch {row.batch} · {sectionLabel(row)}</span>
                <button type="button" disabled={Boolean(busy)} onClick={() => void remove([row])} className={button + " text-rose-700"} aria-label={`Delete ${row.label} batch ${row.batch} ${sectionLabel(row)}`}><Trash2 size={15} /> Delete</button>
              </li>)}
            </ul>
            {rows.length > 1 && <button type="button" disabled={Boolean(busy)} onClick={() => void remove(rows)} className={button + " mt-2 text-rose-700"}>Delete all pages from this upload</button>}
          </details>
        ))}
      </div>
    </section>
  );
}
