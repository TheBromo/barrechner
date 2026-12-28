"use client";

import { useState } from "react";
import { COLOR_PAIRS } from "@/lib/menu";
import type { BarTheme } from "@/lib/types";

/** Lets the owner choose one of the {@link COLOR_PAIRS} or mix their own colours. */
export default function ColorPicker({ theme, onChange }: { theme: BarTheme; onChange: (theme: BarTheme) => void }) {
  const [custom, setCustom] = useState(() => !COLOR_PAIRS.some((pair) => pair.background === theme.background && pair.accent === theme.accent));
  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-3 gap-2.5">
        {COLOR_PAIRS.map((pair) => (
          <button key={pair.name} type="button" aria-label={pair.name} aria-pressed={pair.background === theme.background && pair.accent === theme.accent}
            onClick={() => onChange({ background: pair.background, accent: pair.accent })} className="color-pair" style={{ background: pair.background, color: pair.accent }}>5.00</button>
        ))}
      </div>
      {custom ? (
        <div className="grid grid-cols-2 gap-2.5">
          <label className="field-label">Hintergrund<input type="color" className="field-input p-1.5" value={theme.background} onChange={(event) => onChange({ ...theme, background: event.target.value })} /></label>
          <label className="field-label">Akzent<input type="color" className="field-input p-1.5" value={theme.accent} onChange={(event) => onChange({ ...theme, accent: event.target.value })} /></label>
        </div>
      ) : <button type="button" className="link-button justify-self-center" onClick={() => setCustom(true)}>Eigene Farben mischen</button>}
    </div>
  );
}
