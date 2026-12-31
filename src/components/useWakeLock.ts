"use client";

import { useEffect } from "react";

/** Keeps the screen on while the component is shown. Browsers that cannot do this ignore it. */
export function useWakeLock() {
  useEffect(() => {
    if (!("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let ended = false;
    const request = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (ended) void next.release();
        else lock = next;
      } catch {
        // Not allowed, for example in the battery saver mode.
      }
    };
    void request();
    // The browser releases the lock when the page is hidden.
    document.addEventListener("visibilitychange", request);
    return () => {
      ended = true;
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
    };
  }, []);
}
