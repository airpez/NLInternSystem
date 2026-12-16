import Link from "next/link";

import { Card } from "@/components/ui/card";

const links = [
  { href: "/settings/admins", title: "Admins", detail: "Allowlist of @nextlayer.us accounts." },
  { href: "/settings/stages", title: "Stages", detail: "The path an application moves through." },
  { href: "/settings/tracks", title: "Tracks", detail: "Labels for positions, such as Consulting." },
  { href: "/settings/emails", title: "Emails", detail: "Templates and when they are sent." },
  { href: "/settings/ai", title: "AI", detail: "Endpoint for score suggestions. A person still accepts each suggestion." },
  { href: "/import", title: "CSV import", detail: "One-off loads. New applications come in through a position form." },
];

export default function SettingsPage() {
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted">Admins, stages, tracks, emails, and the AI endpoint.</p>
      </header>
      <div className="grid gap-3 md:grid-cols-3">
        {links.map((link) => (
          <Card key={link.href} className="p-4">
            <h2 className="font-semibold">
              <Link className="hover:underline" href={link.href}>
                {link.title}
              </Link>
            </h2>
            <p className="mt-1 text-sm text-muted">{link.detail}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
