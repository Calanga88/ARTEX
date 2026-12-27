"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { ChevronRightIcon, type LucideIcon } from "lucide-react";

import { type NavMainLinkItem, sidebarItems } from "@/navigation/sidebar/sidebar-items";
import { cn } from "@/lib/utils";

// 移动端“更多”页:把侧边栏完整导航(Features / System)平铺成分组列表,
// 作为底部浮动栏“Mais”按钮的落点。数据直接取自 sidebarItems(单一来源),
// 不会与桌面侧边栏产生漂移。桌面端也可访问,但以侧边栏为主,这里限制最大宽度。
function norm(pathname: string): string {
  try {
    return decodeURIComponent(pathname).replace(/\/+$/, "");
  } catch {
    return pathname.replace(/\/+$/, "");
  }
}

interface FlatRow {
  id: string;
  title: string;
  url: string;
  icon?: LucideIcon;
}

// NavMainItem 是联合类型:要么是带 url 的链接项,要么是带 subItems 的父项。
// 这里统一摊平成行,父项用它的子项代替,避免出现无目标的占位行。
function flatten(items: (typeof sidebarItems)[number]["items"]): FlatRow[] {
  const rows: FlatRow[] = [];
  for (const item of items) {
    if ("subItems" in item && item.subItems) {
      for (const sub of item.subItems) {
        rows.push({ id: sub.id, title: sub.title, url: sub.url, icon: sub.icon });
      }
    } else {
      const link = item as NavMainLinkItem;
      rows.push({ id: link.id, title: link.title, url: link.url, icon: link.icon });
    }
  }
  return rows;
}

export default function MorePage() {
  const current = norm(usePathname());

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <h1 className="px-1 font-semibold text-2xl md:hidden">Mais</h1>

      {sidebarItems.map((group) => {
        const rows = flatten(group.items);
        return (
          <section key={group.id} className="flex flex-col gap-2">
            {group.label && (
              <h2 className="px-1 font-semibold text-muted-foreground text-xs uppercase tracking-wide">
                {group.label}
              </h2>
            )}
            <div className="overflow-hidden rounded-xl border bg-card">
              {rows.map((row, i) => {
                const target = norm(row.url);
                const active = current === target || current.startsWith(`${target}/`);
                const Icon = row.icon;
                return (
                  <Link
                    key={row.id}
                    href={row.url}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent",
                      i < rows.length - 1 && "border-b",
                      active && "bg-accent/60",
                    )}
                  >
                    {Icon && (
                      <Icon
                        className={cn("size-5 shrink-0", active ? "text-primary" : "text-muted-foreground")}
                        strokeWidth={active ? 2.1 : 1.8}
                      />
                    )}
                    <span className={cn("flex-1 truncate font-medium text-sm", active && "text-primary")}>
                      {row.title}
                    </span>
                    <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
                  </Link>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
