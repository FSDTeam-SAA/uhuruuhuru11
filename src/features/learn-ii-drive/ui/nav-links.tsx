"use client";

import { BookOpen, MessageCircle } from "lucide-react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { DocumentLink } from "../document-link";

const items = [
  { href: "/learn", label: "Lessons", icon: BookOpen },
  { href: "/learn/coach", label: "AI Coach", icon: MessageCircle },
] as const;

/** Main navigation. Full-page links on purpose: each page sets its own microphone/CSP headers. */
export function NavLinks() {
  const pathname = usePathname();
  return (
    <>
      {items.map(({ href, label, icon: Icon }) => {
        const active = href === "/learn/coach" ? pathname === href : pathname.startsWith("/learn") && pathname !== "/learn/coach";
        return (
          <DocumentLink
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold transition-colors hover:bg-gold/10 sm:px-4",
              active ? "text-gold-light" : "text-foreground/85",
            )}
          >
            <Icon aria-hidden="true" className="size-4" />
            {label}
            {active && <span aria-hidden="true" className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-gold-metal" />}
          </DocumentLink>
        );
      })}
    </>
  );
}
