"use client";

import { Heart, MessageCircle } from "lucide-react";
import { useEffect, useId, useReducer, useState, type FormEvent } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

export type ResourceLike = { resource_id: string; like_count: number; liked: boolean };
type Comment = { id: number; body: string; created_at: string };
const commentPageSize = 20;

function interactionError(code?: string) {
  return ["PGRST202", "PGRST205", "42P01", "42883"].includes(code ?? "")
    ? "Resource interactions are awaiting database setup."
    : "Could not complete this action. Try again.";
}

export function useResourceLikes(ids: string[], account: string | null | undefined) {
  const key = ids.join(",");
  const [attempt, retry] = useReducer((current: number) => current + 1, 0);
  const [snapshot, setSnapshot] = useState<{
    key: string;
    account: string | null | undefined;
    attempt: number;
    likes: Record<string, ResourceLike>;
    error: string;
  }>();

  useEffect(() => {
    if (!key || account === undefined || !supabase) return;
    const client = supabase;
    let active = true;
    void (async () => {
      try {
        const { data, error } = await client.rpc("get_resource_likes", { resource_ids: key.split(",") });
        if (!active) return;
        const entries: ResourceLike[] = Array.isArray(data) ? data : [];
        setSnapshot({
          key, account, attempt,
          likes: Object.fromEntries(entries.map(like => [like.resource_id, like])),
          error: error ? interactionError(error.code) : "",
        });
      } catch {
        if (active) setSnapshot({ key, account, attempt, likes: {}, error: interactionError() });
      }
    })();
    return () => { active = false; };
  }, [key, account, attempt]);

  const current = snapshot?.key === key && snapshot.account === account && snapshot.attempt === attempt
    ? snapshot
    : undefined;
  return { likes: current?.likes, error: current?.error, retry };
}

export function ResourceLikeButton({
  resourceId,
  value,
  canLike,
}: {
  resourceId: string;
  value?: ResourceLike;
  canLike: boolean;
}) {
  const [updated, setUpdated] = useState<ResourceLike>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const like = updated ?? value;

  async function toggle() {
    if (!supabase || !canLike || !like || busy) return;
    setBusy(true);
    setError("");
    try {
      const { data, error } = await supabase.rpc("set_resource_like", {
        target_resource_id: resourceId,
        should_like: !like.liked,
      }).single<ResourceLike>();
      if (error) setError(interactionError(error.code));
      else if (data) setUpdated(data);
    } catch {
      setError(interactionError());
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <button
        type="button"
        disabled={!like || !canLike || busy}
        aria-pressed={like?.liked ?? false}
        aria-label={like ? `${canLike ? "Like this resource." : "Sign in to like this resource."} ${like.like_count} ${like.like_count === 1 ? "like" : "likes"}` : "Likes loading"}
        onClick={() => void toggle()}
        className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold disabled:opacity-55 ${
          like?.liked ? "border-rose-200 bg-rose-50 text-[#8f182a]" : "border-slate-200 text-slate-700 hover:bg-slate-50"
        }`}
      >
        <Heart size={16} fill={like?.liked ? "currentColor" : "none"} aria-hidden="true" />
        <span aria-live="polite">{like?.like_count ?? "—"}</span>
      </button>
      {like && !canLike && (
        <Link
          href="/sign-in?next=%2Fpast-papers"
          className="inline-flex min-h-9 items-center text-xs font-semibold text-[#8f182a] hover:underline"
        >
          Sign in to like
        </Link>
      )}
      {error && <span role="alert" className="text-xs text-rose-700">{error}</span>}
    </div>
  );
}

export function ResourceComments({ resourceId, canPost }: { resourceId: string; canPost: boolean }) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [posting, setPosting] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const lastId = comments.at(-1)?.id;

  async function load(before?: number) {
    if (!supabase || loading) return;
    setLoading(true);
    setError("");
    try {
      const query = supabase.from("resource_comments").select("id,body,created_at")
        .eq("resource_id", resourceId).order("id", { ascending: false }).limit(commentPageSize + 1);
      if (before !== undefined) query.lt("id", before);
      const { data, error } = await query.returns<Comment[]>();
      if (error) {
        setError(interactionError(error.code));
      } else {
        const page = data.slice(0, commentPageSize);
        setComments(current => before !== undefined ? [...current, ...page] : page);
        setHasMore(data.length > commentPageSize);
        setLoaded(true);
      }
    } catch {
      setError(interactionError());
    } finally {
      setLoading(false);
    }
  }

  async function post(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!supabase || !canPost || !loaded || loading || posting || !body) return;
    setPosting(true);
    setError("");
    try {
      const { data, error } = await supabase.from("resource_comments").insert({ resource_id: resourceId, body })
        .select("id,body,created_at").single<Comment>();
      if (error) setError(interactionError(error.code));
      else if (data) {
        setComments(current => [data, ...current]);
        setDraft("");
      }
    } catch {
      setError(interactionError());
    } finally {
      setPosting(false);
    }
  }

  const dateFormat = new Intl.DateTimeFormat("en-PK", { dateStyle: "medium", timeZone: "Asia/Karachi" });
  return (
    <div className={open ? "w-full" : undefined}>
      <button type="button" aria-expanded={open} aria-controls={panelId}
        onClick={() => { setOpen(!open); if (!open && canPost && !posting) void load(); }}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
        <MessageCircle size={15} aria-hidden="true" /> Comments
      </button>
      <div id={panelId} hidden={!open} className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-white p-3">
        {!canPost && (
          <p className="text-xs leading-5 text-slate-600">
            <Link href="/sign-in?next=%2Fpast-papers" className="font-semibold text-[#8f182a] hover:underline">
              Sign in with Google
            </Link>{" "}
            to read and post comments.
          </p>
        )}
        {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
        {loading && <p role="status" className="text-xs text-slate-600">Loading comments...</p>}
        {!loaded && error && <button type="button" className="text-xs font-semibold underline" onClick={() => void load()}>Try again</button>}
        {loaded && comments.length === 0 && <p className="text-xs text-slate-600">No comments yet.</p>}
        {comments.length > 0 && (
          <ul className="max-h-64 space-y-2 overflow-y-auto" aria-label="Resource comments">
            {comments.map(comment => (
              <li key={comment.id} className="rounded-lg bg-slate-50 p-2.5">
                <p className="whitespace-pre-wrap text-sm text-slate-800 [overflow-wrap:anywhere]">{comment.body}</p>
                <time dateTime={comment.created_at} className="mt-1.5 block text-[11px] text-slate-500">{dateFormat.format(new Date(comment.created_at))}</time>
              </li>
            ))}
          </ul>
        )}
        {hasMore && <button type="button" disabled={loading || posting} onClick={() => void load(lastId)} className="text-xs font-semibold text-[#8f182a] hover:underline disabled:opacity-50">Load older comments</button>}
        {canPost && loaded && (
          <form onSubmit={post} className="space-y-2">
            <label className="block text-xs font-medium text-slate-700">
              Write a comment
              <textarea
                value={draft}
                onChange={event => setDraft(event.target.value)}
                required
                maxLength={1000}
                rows={2}
                disabled={posting}
                className="mt-1 block w-full rounded-lg border border-slate-300 p-2 text-sm"
              />
            </label>
            <button type="submit" disabled={loading || posting || !draft.trim()} className="min-h-9 rounded-lg bg-[#8f182a] px-3 text-xs font-semibold text-white hover:bg-[#711827] disabled:opacity-50">
              {posting ? "Posting..." : "Post comment"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
