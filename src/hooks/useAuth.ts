import { useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { loadSupabase } from "@/lib/session";

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let stop: (() => void) | undefined;
    let cancelled = false;
    void loadSupabase().then(async (supabase) => {
      if (cancelled) return;
      const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
        setSession(s);
        setUser(s?.user ?? null);
      });
      stop = () => sub.subscription.unsubscribe();
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      setSession(data.session);
      setUser(data.session?.user ?? null);
      setLoading(false);
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);

  return { session, user, loading };
}
