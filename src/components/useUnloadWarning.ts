import { useEffect } from "react";

/**
 * Asks for confirmation before the page is closed or reloaded.
 *
 * @param active - Whether there is something that would be lost.
 */
export function useUnloadWarning(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [active]);
}
