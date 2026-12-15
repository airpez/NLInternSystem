import { Suspense } from "react";

import { devLoginAllowed } from "@/lib/access";
import { GoogleSignIn } from "@/components/google-sign-in";
import { MagicLinkSignIn } from "@/components/magic-link-sign-in";

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <Suspense fallback={<main className="p-10">Loading…</main>}>
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginContent({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const params = await searchParams;
  const showDevLogin = devLoginAllowed({
    allowFlag: process.env.ALLOW_DEV_LOGIN,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    host: "localhost",
  });
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-16">
      <p className="text-xs tracking-[0.16em] text-muted uppercase">Next Layer</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Applicant Manager</h1>
      <p className="mt-3 text-sm text-muted">
        Sign in with Google or an email link. Only @nextlayer.us accounts on the admin allowlist can get in.
      </p>
      <div className="mt-8 rounded-xl border border-border bg-card p-5">
        <GoogleSignIn />
        <div className="my-5 flex items-center gap-3 text-xs tracking-wide text-muted uppercase">
          <span className="h-px flex-1 bg-border" />
          or
          <span className="h-px flex-1 bg-border" />
        </div>
        <MagicLinkSignIn />
        <ErrorMessage code={params.error} />
        {showDevLogin ? (
          <form action="/api/auth/dev-login" method="post" className="mt-6 space-y-2 border-t border-border pt-4">
            <p className="text-sm font-medium">Local sign-in</p>
            <p className="text-xs text-muted">
              Shown only when this app points at local Supabase. Sample allowlist: sample.one@nextlayer.us through sample.four@nextlayer.us.
            </p>
            <input
              className="h-9 w-full rounded-md border border-border bg-white px-3 text-sm"
              name="email"
              type="email"
              required
              placeholder="sample.one@nextlayer.us"
              aria-label="Local admin email"
            />
            <button className="h-9 rounded-md border border-border px-3 text-sm" type="submit">
              Sign in locally
            </button>
          </form>
        ) : null}
      </div>
    </main>
  );
}

function ErrorMessage({ code }: { code?: string }) {
  const message =
    code === "domain"
      ? "That account is not an @nextlayer.us address."
      : code === "allowlist"
        ? "That account is not on the admin allowlist."
        : code === "oauth"
          ? "Sign-in did not finish. Request a new link, or try Google again."
          : code === "dev"
            ? "Local sign-in is unavailable."
            : null;
  if (!message) return null;
  return <p className="mt-4 text-sm text-warning">{message}</p>;
}
