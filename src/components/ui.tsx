"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** SVG paths of the icons, drawn on a grid of 24 by 24. */
const ICON_PATHS = {
  back: "M15 5l-7 7 7 7",
  bars: "M4 7h16M4 12h16M4 17h16",
  camera: "M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z",
  card: "M3 6h18v12H3zM3 10h18M7 15h3",
  chart: "M4 20h16M7 16v-5M12 16V5M17 16V9",
  check: "M5 12.5l4.5 4.5L19 7.5",
  close: "M6 6l12 12M18 6L6 18",
  down: "M12 5v14M6 13l6 6 6-6",
  forward: "M9 5l7 7-7 7",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01",
  language: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3.5 9h17M3.5 15h17M12 3c-5 5.5-5 12.5 0 18M12 3c5 5.5 5 12.5 0 18",
  minus: "M5 12h14",
  offline: "M3 3l18 18M8.5 15.5a5 5 0 0 1 5-1.2M5 12a10 10 0 0 1 4-2.3M13.5 9.2A10 10 0 0 1 19 12M12 19h.01",
  pencil: "M4 20l1-4L16 5l3 3L8 19z",
  play: "M7 5l11 7-11 7z",
  plus: "M12 5v14M5 12h14",
  qr: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM20 14v2M14 20h2M19 19h1v1h-1z",
  // "adjustments-horizontal" from Tabler Icons (MIT licence, https://tabler.io/icons).
  settings: "M12 6a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M4 6l8 0M16 6l4 0M6 12a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M4 12l2 0M10 12l10 0M15 18a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M4 18l11 0M19 18l1 0",
  share: "M12 15V4M8 8l4-4 4 4M5 12v8h14v-8",
  trash: "M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5",
  up: "M12 19V5M6 11l6-6 6 6",
  warning: "M12 4l9 16H3zM12 10v4M12 17h.01",
} as const;

/** A line icon in the colour of the surrounding text. Screen readers skip it, so label the button around it. */
export function Icon({ name, size = 24 }: { name: keyof typeof ICON_PATHS; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}

/** A loading indicator. Screen readers skip it, so describe the progress in text as well. */
export function Spinner({ size = 28 }: { size?: number }) {
  return <span aria-hidden="true" className="spinner" style={{ width: size, height: size }} />;
}

type SheetProps = {
  /** Name of the dialog for screen readers. */
  label: string;
  /** Called when the user closes the dialog. Stop rendering the sheet in response. */
  onClose: () => void;
  /** `panel` slides in from the bottom, `page` fills the screen, `bill` fills it in the colours of the bar, and `twint` fills it in white. */
  variant?: "panel" | "page" | "bill" | "twint";
  children: ReactNode;
};

/**
 * A modal dialog that opens as soon as it is rendered.
 *
 * It closes with the Escape key, the back gesture on Android, or a tap next to the panel.
 */
export function Sheet({ label, onClose, variant = "panel", children }: SheetProps) {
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
      className={variant === "panel" ? "sheet" : `sheet sheet-${variant}`}
      // The browser closes the dialog on Escape and on Android's back gesture, and then sends this event.
      onClose={(event) => { if (event.target === event.currentTarget) onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="sheet-body">{children}</div>
    </dialog>
  );
}
