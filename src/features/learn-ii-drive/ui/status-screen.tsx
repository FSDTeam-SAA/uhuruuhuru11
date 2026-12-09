import { CircleAlert, LockKeyhole, RefreshCw, WifiOff } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const icons = { lock: LockKeyhole, alert: CircleAlert, offline: WifiOff, refresh: RefreshCw };

/** Full-page recovery state: always says what happened and what the student can do next. */
export function StatusScreen({ icon = "alert", title, children, actions, tone = "gold" }: {
  icon?: keyof typeof icons; title: string; children: ReactNode; actions?: ReactNode; tone?: "gold" | "danger";
}) {
  const Icon = icons[icon];
  return (
    <section className="mx-auto grid max-w-lg justify-items-center gap-5 py-10 text-center">
      <span className={cn("grid size-16 place-items-center rounded-2xl ring-1", tone === "gold" ? "bg-gold/10 text-gold ring-gold/30" : "bg-danger/10 text-danger ring-danger/30")}>
        <Icon aria-hidden="true" className="size-7" />
      </span>
      <h1 tabIndex={-1} className="text-2xl font-bold sm:text-3xl">{title}</h1>
      <div className="grid gap-2 leading-relaxed text-muted-foreground">{children}</div>
      {actions && <div className="flex flex-wrap justify-center gap-3">{actions}</div>}
    </section>
  );
}
