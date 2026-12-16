"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Briefcase, LayoutDashboard, ListChecks, LogOut, Settings, Upload, Users } from "lucide-react";

import { signOutAction } from "@/server/actions";

const links = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/applicants", label: "Applicants", icon: Users },
  { href: "/in-process", label: "In Process", icon: ListChecks },
  { href: "/positions", label: "Positions", icon: Briefcase },
  { href: "/import", label: "CSV import", icon: Upload },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({
  admin,
  children,
}: {
  admin: { name: string; email: string };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  return (
    <div className="min-h-screen bg-background text-foreground md:grid md:grid-cols-[240px_1fr]">
      <aside className="flex flex-col bg-sidebar text-[#f4f0e6] md:min-h-screen">
        <div className="border-b border-white/10 px-5 py-5">
          <p className="text-xs tracking-[0.16em] text-[#b7c7c4] uppercase">Next Layer</p>
          <p className="mt-1 text-lg font-semibold">Applicant Manager</p>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 py-3 md:flex-col">
          {links.map((link) => {
            const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
            const Icon = link.icon;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm whitespace-nowrap ${
                  active ? "bg-white/12 text-white" : "text-[#d5dedc] hover:bg-white/8"
                }`}
              >
                <Icon className="size-4" aria-hidden />
                {link.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto border-t border-white/10 px-4 py-4">
          <p className="text-sm font-medium">{admin.name}</p>
          <p className="truncate text-xs text-[#b7c7c4]">{admin.email}</p>
          <form action={signOutAction} className="mt-3">
            <button className="inline-flex items-center gap-2 text-sm text-[#d5dedc] hover:text-white" type="submit">
              <LogOut className="size-4" aria-hidden />
              Sign out
            </button>
          </form>
        </div>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
