"use client";

import { useCallback, useSyncExternalStore } from "react";

const storageKey = "drive-coach-auto-voice";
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

/** Whether the coach speaks its lines automatically. On by default; the student's choice is remembered on this device. */
export function useAutoVoice() {
  const on = useSyncExternalStore(subscribe, read, () => true);
  const toggle = useCallback(() => {
    try {
      window.localStorage.setItem(storageKey, read() ? "off" : "on");
    } catch {
      // Not remembered, but the page still reflects the change below.
    }
    window.dispatchEvent(new Event(changed));
  }, []);
  return [on, toggle] as const;
}
