export type WorkLink = { href: string; label: string };

const URL_IN_TEXT = /https?:\/\/[^\s<>"')\]]+/gi;

export function workLinksFrom(input: {
  githubUrl?: string | null;
  linkedinUrl?: string | null;
  portfolioUrl?: string | null;
  extraUrls?: Array<string | null | undefined>;
  answers?: Record<string, unknown> | null;
  materials?: string | null;
}): WorkLink[] {
  const found: WorkLink[] = [];
  const push = (raw: string | null | undefined, hint?: string) => {
    const href = cleanUrl(raw);
    if (!href) return;
    found.push({ href, label: labelFor(href, hint) });
  };
  push(input.githubUrl, "github");
  push(input.linkedinUrl, "linkedin");
  push(input.portfolioUrl, "portfolio");
  for (const url of input.extraUrls ?? []) push(url);
  collectFromValue(input.answers, push);
  for (const match of input.materials?.match(URL_IN_TEXT) ?? []) push(match);
  const seen = new Set<string>();
  return found.filter((link) => {
    const key = link.href.replace(/\/$/, "").toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function collectFromValue(value: unknown, push: (raw: string) => void) {
  if (typeof value === "string") {
    for (const match of value.match(URL_IN_TEXT) ?? []) push(match);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item) => collectFromValue(item, push));
    return;
  }
  if (value && typeof value === "object") {
    Object.values(value).forEach((item) => collectFromValue(item, push));
  }
}

function cleanUrl(raw: string | null | undefined) {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/[),.;]+$/, "");
  if (!/^https?:\/\//i.test(trimmed)) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

function labelFor(href: string, hint?: string) {
  let host = "";
  try {
    host = new URL(href).hostname.replace(/^www\./, "");
  } catch {
    host = "";
  }
  if (hint === "github" || host === "github.com") return "GitHub";
  if (hint === "linkedin" || host === "linkedin.com" || host.endsWith(".linkedin.com")) return "LinkedIn";
  if (hint === "portfolio") return "Portfolio";
  if (/(^|\.)vercel\.app$|(^|\.)netlify\.app$|(^|\.)github\.io$|(^|\.)pages\.dev$|(^|\.)fly\.dev$|(^|\.)onrender\.com$/.test(host)) {
    return "Project";
  }
  return "Link";
}
