"use client";

import { useCallback, useState, useSyncExternalStore } from "react";

const storageKey = "drive-coach-auto-voice";
/** Set while a choice has not reached the account yet, so this device keeps it. */
const unsavedKey = `${storageKey}-unsaved`;
const changed = "drive-coach-auto-voice-change";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(changed, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(changed, onChange);
  };
}

function read() {
  try {
    return window.localStorage.getItem(storageKey) !== "off";
  } catch {
    return true; // storage blocked (private mode): keep the default
  }
}

function readUnsaved() {
  try {
    return window.localStorage.getItem(unsavedKey) !== null;
  } catch {
    return false;
  }
}

/**
 * Whether the coach speaks its lines automatically. On by default. The choice is saved with the student's
 * account (`saved`; null until they choose) and kept on this device too, in case saving fails.
 */
export function useAutoVoice(saved: boolean | null) {
  const device = useSyncExternalStore(subscribe, read, () => true);
  const [chosen, setChosen] = useState(saved);
  const unsaved = useSyncExternalStore(subscribe, readUnsaved, () => false);
  const on = unsaved ? device : chosen ?? device;
  const toggle = useCallback(() => {
    const next = !on;
    setChosen(next);
    try {
      window.localStorage.setItem(storageKey, next ? "on" : "off");
      window.localStorage.setItem(unsavedKey, "1");
    } catch {
      // Storage blocked (private mode): the account still remembers it.
    }
    window.dispatchEvent(new Event(changed));
    // keepalive: the student may leave the page right after tapping.
    void fetch("/api/drive/preferences", {
      method: "PUT", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ autoVoice: next }),
    }).then((response) => {
      if (!response.ok) return;
      window.localStorage.removeItem(unsavedKey);
      window.dispatchEvent(new Event(changed));
    }).catch(() => undefined);
  }, [on]);
  return [on, toggle] as const;
}
