"use client";

import { useEffect, useState, type FormEvent } from "react";
import { UserMinus, UserPlus } from "lucide-react";
import { supabase } from "@/lib/supabase";

function accessError(code: string | undefined) {
  if (code === "PGRST202" || code === "PGRST205" || code === "42P01") {
    return "Apply the admin delegation migration in Supabase to enable this panel.";
  }
  if (code === "42501") return "Only the Hub owner can manage admin access.";
  if (code === "22023") return "Enter a valid email address.";
  return "Admin access could not be updated. Try again.";
}

export function AdminAccessManager() {
  const [email, setEmail] = useState("");
  const [admins, setAdmins] = useState<string[]>();
  const [isSaving, setIsSaving] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    void (async () => {
      try {
        const { data, error } = await supabase.from("hub_admin_grants").select("email").order("email");
        if (!active) return;
        if (error) setError(accessError(error.code));
        else setAdmins(data.map(item => item.email));
      } catch {
        if (active) setError("Could not load the admin list. Reopen this section to retry.");
      }
    })();
    return () => { active = false; };
  }, []);

  async function addAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || isSaving || removing) return;
    const address = email.trim().toLowerCase();
    setIsSaving(true);
    setError("");
    setNotice("");
    try {
      const { data: added, error } = await supabase.rpc("add_hub_admin", { admin_email: address });
      if (error) {
        setError(accessError(error.code));
        return;
      }
      if (added === true) {
        setAdmins(current => [...new Set([...(current ?? []), address])].sort());
        setNotice(`${address} can now sign in with Google to access the admin panel.`);
      } else {
        setNotice(`${address} already has admin access.`);
      }
      setEmail("");
    } catch {
      setError("Could not add this admin. Try again.");
    } finally {
      setIsSaving(false);
    }
  }

  async function removeAdmin(address: string) {
    if (!supabase || isSaving || removing) return;
    if (!window.confirm(`Remove admin access for ${address}? This account will be able to use the Hub as a student.`)) return;

    setRemoving(address);
    setError("");
    setNotice("");
    try {
      const { data: removed, error } = await supabase.rpc("remove_hub_admin", { admin_email: address });
      if (error) {
        setError(error.code === "PGRST202"
          ? "Apply the admin removal migration in Supabase to enable this action."
          : accessError(error.code));
        return;
      }
      setAdmins(current => current?.filter(item => item !== address));
      setNotice(removed === true
        ? `Admin access removed for ${address}.`
        : `${address} no longer has an admin grant.`);
    } catch {
      setError("Could not remove admin access. Try again.");
    } finally {
      setRemoving(null);
    }
  }

  return (
    <section className="hub-panel rounded-2xl p-5 sm:p-7" aria-labelledby="admin-access-title">
      <h2 id="admin-access-title" className="text-xl font-semibold text-slate-900">Admin access</h2>
      <p className="mt-1 text-sm text-slate-600">Add a Google account to give it access to study plans and resource moderation.</p>
      <form onSubmit={addAdmin} className="mt-5 flex flex-wrap items-end gap-3">
        <label className="min-w-0 grow text-sm font-medium text-slate-800 sm:max-w-sm">
          Google account email
          <input
            type="email"
            required
            maxLength={254}
            spellCheck={false}
            autoComplete="off"
            placeholder="name@example.com"
            value={email}
            onChange={event => setEmail(event.target.value)}
            className="mt-1 block h-11 w-full rounded-xl border border-slate-300 bg-white px-3"
          />
        </label>
        <button type="submit" disabled={isSaving || !!removing || !admins} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50">
          <UserPlus size={16} aria-hidden="true" /> {isSaving ? "Adding..." : "Add admin"}
        </button>
      </form>
      {error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      {notice && <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
      <div className="mt-6 border-t border-slate-200 pt-4">
        <h3 className="text-sm font-semibold text-slate-900">Added admins</h3>
        {admins?.length ? (
          <ul className="mt-2 divide-y divide-slate-100 text-sm text-slate-700">
            {admins.map(address => (
              <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3" key={address}>
                <span className="min-w-0 break-all">{address}</span>
                <button type="button" disabled={isSaving || !!removing}
                  onClick={() => void removeAdmin(address)} aria-label={`Remove admin access for ${address}`}
                  className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-rose-200 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50">
                  <UserMinus size={15} aria-hidden="true" /> {removing === address ? "Removing..." : "Remove access"}
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="mt-1 text-sm text-slate-600">{admins ? "No additional admins yet." : !error && "Loading admins..."}</p>}
      </div>
    </section>
  );
}
