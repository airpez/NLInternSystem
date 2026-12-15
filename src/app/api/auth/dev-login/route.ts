import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { decideAccess, devLoginAllowed, normalizeEmail } from "@/lib/access";
import { requestOrigin } from "@/lib/request-origin";
import { createAdminClient } from "@/lib/supabase/admin";
import { findAdminByEmail } from "@/server/queries";

export async function POST(request: NextRequest) {
  const origin = requestOrigin(request);
  const allowed = devLoginAllowed({
    allowFlag: process.env.ALLOW_DEV_LOGIN,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    host: request.headers.get("host"),
  });
  if (!allowed) {
    return NextResponse.redirect(new URL("/login?error=dev", origin));
  }

  const form = await request.formData();
  const email = normalizeEmail(String(form.get("email") ?? ""));
  const admin = email ? await findAdminByEmail(email) : null;
  const decision = decideAccess(email, admin);
  if (decision !== "ok" || !admin) {
    const error = decision === "domain" ? "domain" : "allowlist";
    return NextResponse.redirect(new URL(`/login?error=${error}`, origin));
  }

  const service = createAdminClient();
  const { error: createError } = await service.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { name: admin.name },
  });
  if (createError && !/already|registered|exists/i.test(createError.message)) {
    return NextResponse.redirect(new URL("/login?error=dev", origin));
  }
  const link = await service.auth.admin.generateLink({ type: "magiclink", email });
  const tokenHash = link.data?.properties?.hashed_token;
  if (!tokenHash) {
    return NextResponse.redirect(new URL("/login?error=dev", origin));
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const response = NextResponse.redirect(new URL("/applicants", origin));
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
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
  if (error) {
    return NextResponse.redirect(new URL("/login?error=dev", origin));
  }
  return response;
}
