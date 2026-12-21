import { Skeleton } from "@/components/ui/skeleton";

/** Shown the instant a lesson link is opened, while the server prepares the saved attempt. */
export default function LessonLoading() {
  return (
    <div className="grid gap-4" role="status" aria-label="Loading your lesson">
      <div className="flex items-center justify-between gap-2">
        <div className="grid gap-2">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-6 w-64 max-w-[70vw]" />
        </div>
        <Skeleton className="h-10 w-20" />
      </div>
      <Skeleton className="h-8 w-full" />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="grid gap-4">
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="aspect-video w-full rounded-2xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
        <Skeleton className="hidden h-96 w-full rounded-2xl lg:block" />
      </div>
      <span className="sr-only">Loading your lesson…</span>
    </div>
  );
}
