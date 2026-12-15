"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { createBrowserSupabase } from "@/lib/supabase/browser";

export function GoogleSignIn() {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function signIn() {
    setPending(true);
    setError(null);
    try {
      const supabase = createBrowserSupabase();
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/auth/callback` },
      });
      if (authError) setError(authError.message);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Google sign-in is not configured.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <Button className="w-full" disabled={pending} onClick={signIn} type="button">
        {pending ? "Redirecting…" : "Sign in with Google"}
      </Button>
      {error ? <p className="mt-3 text-sm text-warning">{error}</p> : null}
    </div>
  );
}
