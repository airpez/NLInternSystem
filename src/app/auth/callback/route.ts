import { NextResponse, type NextRequest } from "next/server";

import { decideAccess, normalizeEmail } from "@/lib/access";
import { requestOrigin } from "@/lib/request-origin";
import { createServerClient } from "@supabase/ssr";
import { findAdminByEmail } from "@/server/queries";

export async function GET(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const requestUrl = new URL(request.url);
  const origin = requestOrigin(request);
  const code = requestUrl.searchParams.get("code");
  const nextPath = safeNext(requestUrl.searchParams.get("next"));
  if (!url || !key || !code) {
    return NextResponse.redirect(new URL("/login?error=oauth", origin));
  }

  const successUrl = new URL(nextPath, origin);
  const response = NextResponse.redirect(successUrl);
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.redirect(new URL("/login?error=oauth", origin));
  }
  const { data } = await supabase.auth.getUser();
  const email = data.user?.email ? normalizeEmail(data.user.email) : null;
  const admin = email ? await findAdminByEmail(email) : null;
  const decision = decideAccess(email, admin);
  if (decision !== "ok") {
    await supabase.auth.signOut();
    const errorCode = decision === "domain" ? "domain" : "allowlist";
    const rejected = NextResponse.redirect(new URL(`/login?error=${errorCode}`, origin));
    response.cookies.getAll().forEach((cookie) => {
      rejected.cookies.set(cookie);
    });
    return rejected;
  }
  return response;
}

function safeNext(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/applicants";
  return value;
}
