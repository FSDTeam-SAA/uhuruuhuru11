import Image from "next/image";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { DocumentLink } from "./document-link";

/** The official emblem (cropped from the supplied logo; black background blends into the page). */
export function Logo({ height = 56, className, priority = false }: { height?: number; className?: string; priority?: boolean }) {
  const width = Math.round((height * 953) / 1133);
  return (
    <Image
      src="/brand/emblem.webp"
      alt="LEARN II DRIVE — Drive safer."
      width={width}
      height={height}
      priority={priority}
      className={cn("drive-logo shrink-0 object-contain", className)}
    />
  );
}

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-3">
      <Logo height={52} priority />
      <span className={cn(compact && "max-sm:sr-only")}>
        <span className="block font-display text-lg font-extrabold uppercase leading-none tracking-[0.12em]">
          Learn <span className="gold-text">II</span> Drive
        </span>
        <span className="mt-1 block text-[0.65rem] font-semibold uppercase tracking-[0.28em] text-gold-light/80">II Learn Academy</span>
      </span>
    </span>
  );
}

/** Page frame for every LEARN II DRIVE screen. `wide` gives the immersive lesson more room. */
export function DriveShell({ children, links, wide = false }: { children: ReactNode; links?: ReactNode; wide?: boolean }) {
  const width = wide ? "max-w-7xl" : "max-w-6xl";
  return (
    <div className="drive-theme flex min-h-svh flex-col bg-background text-foreground">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-3 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-3 focus:text-primary-foreground">
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-md">
        <div className={cn("mx-auto flex min-h-[4.5rem] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8", width)}>
          <DocumentLink href="/" aria-label="LEARN II DRIVE home" className="rounded-lg">
            <BrandMark compact={Boolean(links)} />
          </DocumentLink>
          {links && <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">{links}</nav>}
        </div>
        <div aria-hidden="true" className="h-px bg-[linear-gradient(90deg,transparent,rgb(241_189_42_/_0.7),transparent)]" />
      </header>
      <main id="main-content" className={cn("mx-auto w-full flex-1 px-4 py-6 sm:px-6 sm:py-10 lg:px-8", width)}>{children}</main>
      <footer className="border-t border-border">
        <div className={cn("mx-auto flex flex-wrap items-center justify-between gap-4 px-4 py-6 sm:px-6 lg:px-8", width)}>
          <div className="flex items-center gap-3">
            <Image src="/brand/academy-emblem.webp" alt="II Learn Academy LLC" width={48} height={49} className="drive-logo size-12 object-contain" />
            <p className="text-xs leading-relaxed text-muted-foreground">
              <span className="block font-semibold text-foreground">II Learn Academy LLC</span>
              Interactive · Inclusive · Real-World Learning
            </p>
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold-light/80">See it · Learn it · Experience it · Practice it · Master it</p>
        </div>
      </footer>
    </div>
  );
}
