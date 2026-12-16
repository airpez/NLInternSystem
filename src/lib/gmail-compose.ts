const GMAIL_LIMIT = 2000;

export function gmailComposeLink(input: { ownerEmail?: string | null; to: string; subject: string; body: string }): {
  href: string;
  kind: "gmail" | "mailto";
} {
  const params = new URLSearchParams({
    view: "cm",
    fs: "1",
    to: input.to,
    su: input.subject,
    body: input.body,
  });
  if (input.ownerEmail) params.set("authuser", input.ownerEmail);
  const gmail = `https://mail.google.com/mail/?${params.toString()}`;
  if (gmail.length <= GMAIL_LIMIT) return { href: gmail, kind: "gmail" };
  const mailto = `mailto:${encodeURIComponent(input.to)}?subject=${encodeURIComponent(input.subject)}&body=${encodeURIComponent(input.body)}`;
  return { href: mailto, kind: "mailto" };
}

export function emailCopyText(subject: string, body: string) {
  return `${subject}\n\n${body}`;
}
