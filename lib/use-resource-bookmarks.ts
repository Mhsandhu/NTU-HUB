"use client";

import { useState, useSyncExternalStore } from "react";

const changeEvent = "ntu:bookmarks-changed";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(changeEvent, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(changeEvent, onChange);
  };
}

function readBookmarks(key: string, raw?: string | null): string[] {
  const parsed: unknown = JSON.parse(raw === undefined ? localStorage.getItem(key) ?? "[]" : raw ?? "[]");
  if (!Array.isArray(parsed) || !parsed.every(id => typeof id === "string")) throw new Error("Invalid bookmarks");
  return parsed;
}

export function useResourceBookmarks(account: string | null | undefined) {
  const key = account ? "ntu-saved-resources:" + account : "";
  const [error, setError] = useState("");
  const snapshot = useSyncExternalStore(subscribe, () => {
    try { return key ? localStorage.getItem(key) : null; }
    catch { return null; }
  }, () => null);

  let saved: string[] = [];
  try { saved = readBookmarks(key, snapshot); }
  catch { /* A write will display a storage error without replacing existing data. */ }

  function toggle(id: string) {
    if (!key) return;
    try {
      const bookmarks = readBookmarks(key);
      const next = bookmarks.includes(id) ? bookmarks.filter(item => item !== id) : [...bookmarks, id];
      localStorage.setItem(key, JSON.stringify(next));
      window.dispatchEvent(new Event(changeEvent));
      setError("");
    } catch { setError("This browser could not update your saved resources."); }
  }

  return { saved, toggle, error };
}
