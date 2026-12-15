export type AccessDecision = "ok" | "missing" | "domain" | "allowlist";

const NEXTLAYER_DOMAIN = "@nextlayer.us";

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function isNextLayerEmail(email: string) {
  return normalizeEmail(email).endsWith(NEXTLAYER_DOMAIN);
}

/** Domain check only. Allowlist membership is decided later, after the link is opened. */
export function prepareMagicLink(email: string):
  | { ok: true; email: string }
  | { ok: false; message: string } {
  const normalized = normalizeEmail(email);
  if (!normalized) return { ok: false, message: "Enter your @nextlayer.us email." };
  if (!isNextLayerEmail(normalized)) {
    return { ok: false, message: "Use your @nextlayer.us email." };
  }
  return { ok: true, email: normalized };
}

export function magicLinkRedirectTo(origin: string) {
  return `${origin.replace(/\/$/, "")}/auth/callback`;
}

export function decideAccess(
  email: string | null | undefined,
  admin: { active: boolean } | null,
): AccessDecision {
  if (!email) return "missing";
  if (!isNextLayerEmail(email)) return "domain";
  if (!admin?.active) return "allowlist";
  return "ok";
}

export function devLoginAllowed(input: {
  allowFlag: string | undefined;
  supabaseUrl: string | undefined;
  host: string | null;
}) {
  if (input.allowFlag !== "true") return false;
  const url = input.supabaseUrl ?? "";
  const localUrl = url.includes("127.0.0.1") || url.includes("localhost");
  const host = (input.host ?? "").split(":")[0];
  const localHost = host === "localhost" || host === "127.0.0.1";
  return localUrl && localHost;
}
