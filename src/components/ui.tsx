"use client";

import { useEffect, useRef, type ReactNode } from "react";

const PATHS = {
  back: "M15 5l-7 7 7 7",
  bars: "M4 7h16M4 12h16M4 17h16",
  camera: "M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z",
  card: "M3 6h18v12H3zM3 10h18M7 15h3",
  check: "M5 12.5l4.5 4.5L19 7.5",
  close: "M6 6l12 12M18 6L6 18",
  down: "M12 5v14M6 13l6 6 6-6",
  forward: "M9 5l7 7-7 7",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4",
  minus: "M5 12h14",
  offline: "M3 3l18 18M8.5 15.5a5 5 0 0 1 5-1.2M5 12a10 10 0 0 1 4-2.3M13.5 9.2A10 10 0 0 1 19 12M12 19h.01",
  pencil: "M4 20l1-4L16 5l3 3L8 19z",
  play: "M7 5l11 7-11 7z",
  plus: "M12 5v14M5 12h14",
  share: "M12 15V4M8 8l4-4 4 4M5 12v8h14v-8",
  trash: "M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5",
  up: "M12 19V5M6 11l6-6 6 6",
  warning: "M12 4l9 16H3zM12 10v4M12 17h.01",
} as const;

export function Icon({ name, size = 24 }: { name: keyof typeof PATHS; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
      <path d={PATHS[name]} />
    </svg>
  );
}

export function Spinner({ size = 28 }: { size?: number }) {
  return <span aria-hidden="true" className="spinner" style={{ width: size, height: size }} />;
}

/** A modal panel from the bottom edge, a whole page, or the dark bill. A tap beside a bottom panel closes it. */
export function Sheet({ label, onClose, look = "panel", children }: { label: string; onClose: () => void; look?: "panel" | "page" | "bill"; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element || element.open) return;
    if (element.showModal) element.showModal();
    else element.setAttribute("open", "");
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={label}
      className={look === "panel" ? "sheet" : `sheet sheet-${look}`}
      // Escape and Android's back gesture close the dialog natively, which ends up here.
      onClose={(event) => { if (event.target === event.currentTarget) onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="sheet-body">{children}</div>
    </dialog>
  );
}
