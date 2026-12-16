import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatWhen(value: string | Date | null | undefined) {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function locationLabel(city: string | null, state: string | null, basedIn?: string | null) {
  const parts = [city, state].filter((part): part is string => Boolean(part && part.trim()));
  if (parts.length) return parts.join(", ");
  if (basedIn?.trim()) return basedIn.trim();
  return "—";
}

export function usBasedLabel(value: boolean | null) {
  return usBasedPresentation(value).label;
}

export function usBasedPresentation(value: boolean | null): {
  label: "Yes" | "No" | "Unknown";
  variant: "accent" | "warning" | "neutral";
} {
  if (value === true) return { label: "Yes", variant: "accent" };
  if (value === false) return { label: "No", variant: "warning" };
  return { label: "Unknown", variant: "neutral" };
}

/** List flag. US-based applicants get no badge. Non-US and Unknown keep the old badge colors. */
export function locationFlag(value: boolean | null): { label: "Non-US" | "Unknown"; variant: "warning" | "neutral" } | null {
  if (value === true) return null;
  if (value === false) return { label: "Non-US", variant: "warning" };
  return { label: "Unknown", variant: "neutral" };
}

export function requirementText(reasons: string[]) {
  if (reasons.length === 1) return reasons[0];
  if (reasons.length > 1) return reasons.join("; ");
  return "Doesn't meet requirements";
}

export function requirementVariant(reasons: string[]): "neutral" | "warning" {
  return reasons.length > 0 && reasons.every((reason) => reason === "US-based status is unknown") ? "neutral" : "warning";
}

export function scoreLabel(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
}

export function slugify(value: string) {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "stage";
}

export function displayAnswer(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => displayAnswer(item)).join(", ");
  }
  return JSON.stringify(value);
}

export function fieldLabel(key: string) {
  return key.replaceAll("_", " ");
}
