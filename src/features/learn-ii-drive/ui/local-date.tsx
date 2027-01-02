"use client";

import { useSyncExternalStore } from "react";

const noChanges = () => () => undefined;
const format = (value: string, timeZone?: string) => new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone }).format(new Date(value));

/** A date in the reader's own time zone; the server doesn't know it, so an evening lesson could show tomorrow. */
export function LocalDate({ value }: { value: string }) {
  const text = useSyncExternalStore(noChanges, () => format(value), () => format(value, "UTC"));
  return <time dateTime={value}>{text}</time>;
}
