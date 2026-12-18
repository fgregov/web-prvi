"use client";

import { House, MessageCircle, Plus, Search, UserRound, type LucideIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/logo";
import { cn } from "@/lib/utils";

type NavItem = { href: Route; label: string; Icon: LucideIcon; primary?: boolean; match: string[] };

const items: NavItem[] = [
  { href: "/pocetna", label: "Početna", Icon: House, match: ["/pocetna", "/moje-voznje"] },
  { href: "/trazi", label: "Traži", Icon: Search, match: ["/trazi", "/voznja"] },
  { href: "/objavi", label: "Objavi", Icon: Plus, primary: true, match: ["/objavi"] },
  { href: "/poruke", label: "Poruke", Icon: MessageCircle, match: ["/poruke"] },
  { href: "/postavke", label: "Profil", Icon: UserRound, match: ["/postavke", "/profil"] },
];

function isActive(pathname: string, item: NavItem) {
  return item.match.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function UnreadBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="bg-action text-action-foreground absolute -top-1.5 -right-2.5 min-w-6 rounded-full px-1.5 text-center text-sm leading-6 font-bold">
      {count > 99 ? "99+" : count}
      <span className="sr-only"> nepročitanih</span>
    </span>
  );
}

/**
 * Main navigation: a bottom bar with five items on phones (Objavi highlighted in the
 * centre) and the same structure as a sidebar on larger screens.
 */
export function AppNav({ unreadCount = 0 }: { unreadCount?: number }) {
  const pathname = usePathname();

  return (
    <>
      {/* Phone: bottom bar */}
      <nav
        aria-label="Glavna navigacija"
        className="bg-card/95 fixed inset-x-0 bottom-0 z-40 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {items.map((item) => {
            const active = isActive(pathname, item);
            return (
              <li key={item.href} className="flex justify-center">
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-16 w-full flex-col items-center justify-center gap-1 text-sm font-semibold",
                    active ? "text-primary" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {item.primary ? (
                    <span className="bg-action text-action-foreground -mt-5 flex size-14 items-center justify-center rounded-full shadow-lg ring-4 ring-[var(--card)]">
                      <item.Icon className="size-7" aria-hidden />
                    </span>
                  ) : (
                    <span className="relative">
                      <item.Icon className="size-6" aria-hidden strokeWidth={active ? 2.5 : 2} />
                      {item.href === "/poruke" ? <UnreadBadge count={unreadCount} /> : null}
                    </span>
                  )}
                  <span>{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Tablet and desktop: sidebar */}
      <nav
        aria-label="Glavna navigacija"
        className="bg-card sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-2 border-r p-4 md:flex"
      >
        <Link href="/pocetna" className="mb-6 px-2 py-1">
          <Logo />
        </Link>
        <ul className="grid gap-1">
          {items.map((item) => {
            const active = isActive(pathname, item);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-12 items-center gap-3 rounded-lg px-3 text-base font-semibold transition-colors",
                    item.primary
                      ? "bg-action text-action-foreground hover:bg-action/90 my-2"
                      : active
                        ? "bg-accent text-accent-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <span className="relative">
                    <item.Icon className="size-6" aria-hidden />
                    {item.href === "/poruke" ? <UnreadBadge count={unreadCount} /> : null}
                  </span>
                  {item.primary ? "Objavi vožnju" : item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
