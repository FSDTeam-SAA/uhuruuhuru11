"use client";

import { BookOpen, ClipboardList, MessageCircle } from "lucide-react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { DocumentLink } from "../document-link";

const studentItems = [
  { href: "/learn", label: "My progress", icon: BookOpen },
  { href: "/learn/coach", label: "AI Coach", icon: MessageCircle },
] as const;
/** The academy opens the lesson to see what drivers see; the coach is inside it. */
const adminItems = [
  { href: "/dashboard", label: "Results", icon: ClipboardList },
  { href: "/learn", label: "Lesson", icon: BookOpen },
] as const;

/** Main navigation. Full-page links on purpose: each page sets its own microphone/CSP headers. */
export function NavLinks({ admin = false }: { admin?: boolean }) {
  const pathname = usePathname();
  const items = admin ? adminItems : studentItems;
  // The most specific link wins, so the coach page does not also highlight the page above it.
  const current = items.filter(({ href }) => pathname === href || pathname.startsWith(`${href}/`)).sort((a, b) => b.href.length - a.href.length)[0];
  return (
    <>
      {items.map(({ href, label, icon: Icon }) => {
        const active = href === current?.href;
        return (
          <DocumentLink
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-xl px-2 text-sm font-semibold transition-colors hover:bg-gold/10 sm:px-4",
              active ? "text-gold-light" : "text-foreground/85",
            )}
          >
            <Icon aria-hidden="true" className="size-4 max-sm:hidden" />
            {label}
            {active && <span aria-hidden="true" className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-gold-metal" />}
          </DocumentLink>
        );
      })}
    </>
  );
}
