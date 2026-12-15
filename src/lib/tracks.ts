export function trackSlug(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function prepareTrack(name: string):
  | { ok: true; name: string; slug: string }
  | { ok: false; message: string } {
  const trimmed = name.trim().replace(/\s+/g, " ");
  const slug = trackSlug(trimmed);
  if (!trimmed || !slug) return { ok: false, message: "Enter a track name." };
  return { ok: true, name: trimmed, slug };
}

export function trackLabel(slug: string, name?: string | null) {
  const trimmed = name?.trim();
  if (trimmed) return trimmed;
  return slug.replaceAll("_", " ").replaceAll("-", " ");
}

export function isActiveTrackSlug(slug: string, activeSlugs: readonly string[]) {
  return activeSlugs.includes(slug);
}