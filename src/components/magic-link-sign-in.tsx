"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { magicLinkRedirectTo, prepareMagicLink } from "@/lib/access";
import { createBrowserSupabase } from "@/lib/supabase/browser";

export function MagicLinkSignIn() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function sendLink(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const prepared = prepareMagicLink(email);
    if (!prepared.ok) {
      setSentTo(null);
      setError(prepared.message);
      return;
    }

    setPending(true);
    try {
      const supabase = createBrowserSupabase();
      const { error: authError } = await supabase.auth.signInWithOtp({
        email: prepared.email,
        options: { emailRedirectTo: magicLinkRedirectTo(window.location.origin) },
      });
      if (authError) {
        setSentTo(null);
        setError(authError.message);
        return;
      }
      setSentTo(prepared.email);
    } catch (caught) {
      setSentTo(null);
      setError(caught instanceof Error ? caught.message : "The sign-in link could not be sent.");
    } finally {
      setPending(false);
    }
  }

  if (sentTo) {
    return (
      <p className="text-sm">
        Check your inbox for a sign-in link sent to <span className="font-medium">{sentTo}</span>. Open it in this
        browser.
      </p>
    );
  }

  return (
    <form className="space-y-2" onSubmit={sendLink}>
      <label className="block text-sm font-medium" htmlFor="magic-link-email">
        Email me a sign-in link
      </label>
      <Input
        id="magic-link-email"
        name="email"
        type="email"
        autoComplete="email"
        required
        placeholder="you@nextlayer.us"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <Button className="w-full" disabled={pending} type="submit" variant="outline">
        {pending ? "Sending…" : "Email me a sign-in link"}
      </Button>
      {error ? <p className="text-sm text-warning">{error}</p> : null}
    </form>
  );
}
