"use client";

import Image from "next/image";
import { Maximize2, Minus, Plus, X } from "lucide-react";
import { useId, useRef, useState } from "react";

export function TimetableImageViewer({ src, label }: { src: string; label: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [zoom, setZoom] = useState(100);
  const [failed, setFailed] = useState(false);
  const button = "inline-flex min-h-10 items-center justify-center gap-1 rounded-lg border border-slate-200 px-3 text-sm font-semibold hover:bg-slate-100 disabled:opacity-50";

  function open() {
    setZoom(window.innerWidth < 640 ? 200 : 100);
    dialog.current?.showModal();
  }

  return (
    <>
      {failed ? <p role="alert" className="p-3 text-sm text-slate-600">Could not display the timetable image. Reload to try again.</p> : (
        <button type="button" onClick={open} className="group relative block w-full rounded-xl border border-slate-200 bg-white focus-visible:outline-[#8f182a]" aria-label={`Zoom ${label}`}>
          <Image src={src} alt={label} width={1500} height={1100} unoptimized loading="eager"
            onError={() => setFailed(true)} className="mx-auto h-auto max-h-[62vh] w-auto max-w-full rounded-xl object-contain" />
          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 shadow-sm group-hover:bg-slate-50">
            <Maximize2 size={15} aria-hidden="true" /> View &amp; zoom
          </span>
        </button>
      )}
      <dialog ref={dialog} aria-labelledby={titleId} className="fixed inset-0 m-auto max-h-[95dvh] w-[96vw] max-w-6xl overflow-hidden rounded-2xl bg-white shadow-2xl backdrop:bg-slate-950/70">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-3">
          <h2 id={titleId} className="text-sm font-semibold">{label}</h2>
          <div className="flex items-center gap-1.5">
            <button type="button" disabled={zoom <= 100} aria-label="Zoom out" onClick={() => setZoom(value => value - 50)} className={button}><Minus size={16} /></button>
            <button type="button" aria-label="Fit image" onClick={() => setZoom(100)} className={button}>{zoom}%</button>
            <button type="button" disabled={zoom >= 400} aria-label="Zoom in" onClick={() => setZoom(value => value + 50)} className={button}><Plus size={16} /></button>
            <button type="button" aria-label="Close viewer" onClick={() => dialog.current?.close()} className={button}><X size={16} /></button>
          </div>
        </div>
        <div tabIndex={0} aria-label="Scrollable timetable image" className="max-h-[77dvh] overflow-auto bg-slate-50 p-2">
          <Image src={src} alt={label} width={1500} height={1100} unoptimized loading="lazy"
            className="h-auto max-w-none" style={{ width: `${zoom}%` }} />
        </div>
      </dialog>
    </>
  );
}
