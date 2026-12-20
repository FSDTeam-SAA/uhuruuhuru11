"use client";

import { useEffect, useState } from "react";

export type SheetBox = { height: number; bottom: number };

/** Below this share of the screen height the visible viewport is assumed to be squeezed by the on-screen keyboard. */
const keyboardShare = 0.7;
/** Share of the visible viewport a sheet takes when the keyboard is closed, leaving the lesson visible above it. */
const sheetShare = 0.9;

/**
 * Size and position for a bottom sheet while it is open. Mobile Safari keeps the layout viewport
 * unchanged when the keyboard opens, so a plain `bottom: 0` sheet would sit behind the keyboard and
 * hide the message box; the visual viewport tells where the visible area really is.
 */
export function useSheetViewport(active: boolean): SheetBox | null {
  const [box, setBox] = useState<SheetBox | null>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!active || !viewport) return;
    const update = () => {
      const keyboard = viewport.height < window.screen.height * keyboardShare;
      setBox({
        height: Math.round(keyboard ? viewport.height - 8 : viewport.height * sheetShare),
        bottom: Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop)),
      });
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, [active]);
  return active ? box : null;
}
