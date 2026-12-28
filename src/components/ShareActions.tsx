"use client";

import { useState } from "react";
import { track } from "@/lib/analytics";
import { Icon } from "./ui";

/** Width and height of the saved QR code. Large enough to print on a poster. */
const QR_PIXELS = 1200;

/** Saves the QR code as a PNG file, which more devices and print shops accept than SVG. */
async function downloadQr(svg: string, name: string) {
  const image = new Image();
  image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = QR_PIXELS;
  const context = canvas.getContext("2d")!;
  context.imageSmoothingEnabled = false;
  context.drawImage(image, 0, 0, QR_PIXELS, QR_PIXELS);
  const link = document.createElement("a");
  link.href = canvas.toDataURL("image/png");
  link.download = `${name}-qr.png`;
  link.click();
}

type Props = {
  /** Public address of the calculator. */
  url: string;
  /** Title for the share menu of the phone. */
  title: string;
  /** Used in the name of the saved QR code. */
  slug: string;
  /** The QR code as SVG markup. */
  qrSvg: string;
};

/**
 * Buttons to share the calculator, save its QR code and open it.
 *
 * The link is copied to the clipboard if the browser has no share menu.
 */
export default function ShareActions({ url, title, slug, qrSvg }: Props) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  async function share() {
    setError("");
    try {
      if (navigator.share) await navigator.share({ title, url });
      else { await navigator.clipboard.writeText(url); setCopied(true); }
      track("link_shared");
    } catch (reason) {
      // The browser reports an AbortError when the user closes the share menu. That is not a failure.
      if (!(reason instanceof DOMException && reason.name === "AbortError")) setError("Das hat nicht geklappt. Halte den Link oben gedrückt, um ihn zu kopieren.");
    }
  }

  return (
    <>
      {error && <p role="alert" className="form-message error">{error}</p>}
      <button type="button" className="primary-button" onClick={() => void share()}><Icon name={copied ? "check" : "share"} />{copied ? "Link kopiert" : "Link teilen"}</button>
      <div className="flex gap-2">
        <button type="button" className="secondary-button" onClick={() => void downloadQr(qrSvg, slug).then(() => track("qr_saved")).catch(() => setError("Der QR-Code konnte nicht gespeichert werden."))}>QR speichern</button>
        <a href={url} target="_blank" rel="noreferrer" className="secondary-button">Rechner öffnen</a>
      </div>
    </>
  );
}
