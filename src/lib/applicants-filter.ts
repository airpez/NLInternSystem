export function matchingPosition<T extends { slug: string; title: string }>(
  positions: T[],
  slug: string | null | undefined,
) {
  if (!slug) return null;
  return positions.find((position) => position.slug === slug) ?? null;
}

export function applicationsForPosition<T extends { positionSlug: string }>(rows: T[], slug: string | null) {
  if (!slug) return rows;
  return rows.filter((row) => row.positionSlug === slug);
}
