"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export function useStudentAccount() {
  const [account, setAccount] = useState<string | null>();
  useEffect(() => {
    if (!supabase) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setAccount(session?.user.id ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);
  return account;
}
