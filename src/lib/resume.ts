const MAX_RESUME_BYTES = 10 * 1024 * 1024;

export async function downloadResume(url: string) {
  const resolved = resolveResumeUrl(url);
  const response = await fetch(resolved, { redirect: "follow" });
  if (!response.ok) {
    throw new Error(`Resume download failed (${response.status})`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.byteLength > MAX_RESUME_BYTES) {
    throw new Error("Resume is larger than 10MB");
  }
  const contentType = response.headers.get("content-type")?.split(";")[0]?.trim() || "application/octet-stream";
  return {
    filename: filenameFrom(resolved, contentType),
    bytes,
    contentType,
  };
}

export function resolveResumeUrl(url: string) {
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  const base = process.env.FORMBRICKS_BASE_URL?.replace(/\/$/, "");
  if (base && url.startsWith("/")) return `${base}${url}`;
  return url;
}

function filenameFrom(url: string, contentType: string) {
  try {
    const last = decodeURIComponent(new URL(url).pathname.split("/").pop() || "");
    if (last.includes(".")) return sanitizeFilename(last);
  } catch {
    // Relative or malformed URLs fall through to the content type.
  }
  if (contentType.includes("pdf")) return "resume.pdf";
  if (contentType.includes("wordprocessingml")) return "resume.docx";
  if (contentType.includes("msword")) return "resume.doc";
  return "resume.bin";
}

export function sanitizeFilename(filename: string) {
  const base = filename.split(/[/\\]/).pop() || "resume";
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^\.+/, "");
  return cleaned.slice(0, 120) || "resume";
}

export async function extractResumeText(filename: string, bytes: Buffer) {
  const outcome = await extractResumeOutcome(filename, bytes);
  return outcome.text;
}

export async function extractResumeOutcome(filename: string, bytes: Buffer): Promise<{ text: string; failed: boolean }> {
  const lower = filename.toLowerCase();
  try {
    if (lower.endsWith(".pdf")) {
      const { PDFParse } = await import("pdf-parse");
      const parser = new PDFParse({ data: bytes });
      try {
        const result = await parser.getText();
        return { text: result.text?.trim() ?? "", failed: false };
      } finally {
        await parser.destroy();
      }
    }
    if (lower.endsWith(".docx")) {
      const mammoth = await import("mammoth");
      const result = await mammoth.extractRawText({ buffer: bytes });
      return { text: result.value?.trim() ?? "", failed: false };
    }
    return { text: "", failed: false };
  } catch {
    console.error("Resume text extraction failed");
    return { text: "", failed: true };
  }
}
