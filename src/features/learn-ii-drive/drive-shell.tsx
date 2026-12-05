import { CarFront } from "lucide-react";
import type { ReactNode } from "react";
import { DocumentLink } from "./document-link";

export function DriveShell({ children, links }: { children: ReactNode; links?: ReactNode }) {
  return (
    <div className="drive-theme min-h-svh bg-background text-foreground">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:m-3 focus:rounded-md focus:bg-primary focus:px-4 focus:py-3 focus:text-primary-foreground">
        Skip to content
      </a>
      <header className="border-b">
        <div className="mx-auto flex min-h-19 max-w-6xl flex-wrap items-center justify-between gap-x-5 gap-y-2 px-4 py-3 sm:px-6 lg:px-8">
          <DocumentLink href="/" className="flex min-h-11 items-center gap-3 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
            <span className="grid size-10 place-items-center rounded-lg border border-primary/40 bg-primary/10 text-primary">
              <CarFront aria-hidden="true" className="size-5" />
            </span>
            <span>
              <span className="block text-base font-bold tracking-wider sm:text-lg">LEARN <span className="text-primary">II</span> DRIVE</span>
              <span className="block text-xs text-muted-foreground">II LEARN ACADEMY</span>
            </span>
          </DocumentLink>
          {links && <nav aria-label="Student navigation" className="flex flex-wrap items-center gap-2">{links}</nav>}
        </div>
      </header>
      <main id="main-content" className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">{children}</main>
    </div>
  );
}
