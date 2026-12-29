"use client";

import { useEffect } from "react";

type Props = {
  /** Colour of the page as a hex value. */
  color: string;
  /** Colour at the bottom edge of the screen, if it differs. It must match what the page shows there. */
  bottom?: string;
};

/**
 * Makes the bars of the mobile browser match a page that does not use the default colour.
 *
 * Safari 26 and later ignore `theme-color`. They use the background of the body, or a wide `fixed`
 * element at the edge of the screen. Older versions and Chrome on Android use `theme-color`.
 */
export default function PageColor({ color, bottom }: Props) {
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) return;
    const previous = meta.content;
    meta.content = color;
    return () => { meta.content = previous; };
  }, [color]);
  return (
    <>
      <style>{`body { background: ${color}; }`}</style>
      {bottom && <BottomEdge color={bottom} />}
    </>
  );
}

/** Gives Safari the colour of the bar at the bottom. A dialog covers the one of the page, so it needs its own. */
export function BottomEdge({ color }: { color: string }) {
  return <div aria-hidden="true" className="bottom-edge" style={{ backgroundColor: color }} />;
}
