"use client";

import * as React from "react";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { BugIcon, MoreHorizontalIcon, PlusIcon, ShieldCheckIcon, TargetIcon } from "lucide-react";

import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

// Primary mobile navigation: a floating, frosted pill pinned to the bottom of the
// viewport (concept v2). Shown only on small screens — on ≥md the sidebar is the
// primary nav. The task-detail console is full-bleed and renders its own composer
// at the bottom, so this bar is intentionally NOT rendered there (see MainContent).
//
// Destinations mirror the console's real information architecture:
//   Tarefas (tasks) · Discover (findings) · [+] new task · Approvals (block
//   approval) · Mais (/more — full navigation index for the rest of the console).

interface TabDef {
  href: string;
  label: string;
  icon: typeof TargetIcon;
  match: (p: string) => boolean;
}

function norm(pathname: string): string {
  try {
    return decodeURIComponent(pathname).replace(/\/+$/, "");
  } catch {
    return pathname.replace(/\/+$/, "");
  }
}

const TABS: TabDef[] = [
  {
    href: "/function/tasks",
    label: "Tarefas",
    icon: TargetIcon,
    // Active on the task list, but NOT on the full-bleed detail (where this bar is hidden anyway).
    match: (p) => p === "/function/tasks",
  },
  {
    href: "/function/findings",
    label: "Discover",
    icon: BugIcon,
    match: (p) => p.startsWith("/function/findings"),
  },
];

const APPROVALS_HREF = "/system/intercept/approvals";

export function MobileNav() {
  const pathname = usePathname();
  const [pending, setPending] = React.useState(0);
  const p = norm(pathname);

  React.useEffect(() => {
    let alive = true;
    const load = () =>
      api
        .interceptPending()
        .then((rows) => {
          if (alive) setPending(rows.length);
        })
        .catch(() => {
          // Best-effort badge; the next interval retries.
        });
    void load();
    const t = setInterval(load, 10_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  const approvalsActive = p.startsWith("/system/intercept/approvals");
  const moreActive = p === "/more";

  return (
    <nav
      aria-label="Navegação principal"
      className={cn(
        "fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 md:hidden",
        "flex h-16 items-center rounded-3xl border border-border/70 bg-background/80 px-1.5",
        "shadow-[0_16px_44px_rgba(0,0,0,0.45)] backdrop-blur-xl",
      )}
    >
      {TABS.map((tab) => {
        const active = tab.match(p);
        const Icon = tab.icon;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex flex-1 flex-col items-center gap-0.5 py-1 text-[10.5px] font-medium transition-colors",
              active ? "text-primary" : "text-muted-foreground",
            )}
          >
            <Icon className="size-[22px]" strokeWidth={active ? 2.1 : 1.8} />
            {tab.label}
          </Link>
        );
      })}

      {/* center raised action — start a new task */}
      <div className="flex flex-1 justify-center">
        <Link
          href="/function/tasks"
          aria-label="Nova task"
          className={cn(
            "-mt-6 flex size-[52px] items-center justify-center rounded-2xl text-primary-foreground",
            "bg-primary shadow-[0_10px_24px_rgba(45,212,191,0.4)]",
          )}
        >
          <PlusIcon className="size-6" strokeWidth={2.4} />
        </Link>
      </div>

      <Link
        href={APPROVALS_HREF}
        aria-current={approvalsActive ? "page" : undefined}
        className={cn(
          "relative flex flex-1 flex-col items-center gap-0.5 py-1 text-[10.5px] font-medium transition-colors",
          approvalsActive ? "text-primary" : "text-muted-foreground",
        )}
      >
        {pending > 0 && (
          <span className="absolute -top-1 right-[18px] flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-black">
            {pending > 99 ? "99+" : pending}
          </span>
        )}
        <ShieldCheckIcon className="size-[22px]" strokeWidth={approvalsActive ? 2.1 : 1.8} />
        Approvals
      </Link>

      <Link
        href="/more"
        aria-current={moreActive ? "page" : undefined}
        className={cn(
          "flex flex-1 flex-col items-center gap-0.5 py-1 text-[10.5px] font-medium transition-colors",
          moreActive ? "text-primary" : "text-muted-foreground",
        )}
      >
        <MoreHorizontalIcon className="size-[22px]" strokeWidth={moreActive ? 2.1 : 1.8} />
        Mais
      </Link>
    </nav>
  );
}
