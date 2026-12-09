import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { methodology } from "../lesson-machine";

/** Five-step progress computed from the server-confirmed lesson state. */
export function LessonStepper({ current, completed }: { current: number; completed: boolean }) {
  const active = methodology[current];
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground sm:hidden">
        Step {current + 1} of {methodology.length} · <span className="font-semibold text-foreground">{active.label}</span>
        <span className="text-gold"> · {active.brand}</span>
      </p>
      <ol aria-label="Lesson progress" className="grid grid-cols-5 gap-1.5 sm:gap-3">
        {methodology.map((step, index) => {
          const done = completed || index < current;
          const isCurrent = !completed && index === current;
          return (
            <li key={step.key} aria-current={isCurrent ? "step" : undefined} className="grid gap-2">
              <span className={cn("h-1.5 rounded-full transition-colors duration-500", done ? "bg-emerald" : isCurrent ? "bg-gold" : "bg-white/10")} />
              <span className="hidden items-center gap-1.5 text-xs sm:flex">
                {done ? <Check aria-hidden="true" className="size-3.5 text-emerald" /> : <span aria-hidden="true" className={cn("text-[0.65rem] font-bold", isCurrent ? "text-gold" : "text-muted-foreground")}>{index + 1}</span>}
                <span className={cn("font-semibold", isCurrent ? "text-foreground" : "text-muted-foreground")}>{step.label}</span>
                <span className="sr-only">{done ? "(done)" : isCurrent ? "(current)" : ""}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
