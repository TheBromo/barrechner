"use client";

import { useState } from "react";
import { Icon } from "./ui";

const QR_PIXELS = 1200;

/** Turns the QR code into a picture that any phone or print shop can use. */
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

export default function ShareActions({ url, title, slug, qr }: { url: string; title: string; slug: string; qr: string }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  async function share() {
    setError("");
    try {
      if (navigator.share) await navigator.share({ title, url });
      else { await navigator.clipboard.writeText(url); setCopied(true); }
    } catch (reason) {
      // Closing the phone's share menu is no error.
      if (!(reason instanceof DOMException && reason.name === "AbortError")) setError("Das hat nicht geklappt. Halte den Link oben gedrückt, um ihn zu kopieren.");
    }
  }

  return (
    <>
      {error && <p role="alert" className="form-message error">{error}</p>}
      <button type="button" className="primary-button" onClick={() => void share()}><Icon name={copied ? "check" : "share"} />{copied ? "Link kopiert" : "Link teilen"}</button>
      <div className="flex gap-2">
        <button type="button" className="secondary-button" onClick={() => void downloadQr(qr, slug).catch(() => setError("Der QR-Code konnte nicht gespeichert werden."))}>QR speichern</button>
        <a href={url} target="_blank" rel="noreferrer" className="secondary-button">Rechner öffnen</a>
      </div>
    </>
  );
}
