"use client";

import { useRef, useState } from "react";
import { uploadAssetAction } from "@/app/dashboard/actions";
import { MAX_ASSET_BYTES } from "@/lib/assets";
import { isSingleEmoji } from "@/lib/types";
import { Icon } from "./ui";

/** An icon is either an image or an emoji. The other field is an empty string. */
type IconValue = { image: string; emoji: string };

const LOGO_EMOJIS = ["🍺", "🍻", "🍷", "🍹", "🥂", "🎉", "🎪", "🎸", "⭐", "❤️", "🔥", "🏔️"];
const CATEGORY_EMOJIS = ["🍺", "🍷", "🥂", "🍹", "🥤", "☕", "🍵", "🧃", "💧", "🥨", "🍕", "🍔"];

type Props = {
  label: string;
  value: IconValue;
  /** The bar that an uploaded image belongs to. */
  barId: string;
  /** Decides which emojis are suggested and how large the stored image is. */
  kind: "logo" | "category";
  onChange: (value: IconValue) => void;
};

/** Lets the owner choose a suggested emoji, type another one or upload an image. */
export default function IconEditor({ label, value, barId, kind, onChange }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [customEmoji, setCustomEmoji] = useState(value.emoji);
  const [error, setError] = useState("");

  function chooseEmoji(emoji: string) {
    setCustomEmoji(emoji);
    setError("");
    onChange({ image: "", emoji });
  }

  function updateCustomEmoji(emoji: string) {
    if (!emoji.trim() || isSingleEmoji(emoji)) return chooseEmoji(emoji.trim());
    setCustomEmoji(emoji);
    setError("Bitte genau ein Emoji eingeben.");
  }

  async function upload(file: File) {
    if (file.size > MAX_ASSET_BYTES) { setError("Das Bild ist grösser als 4 MB."); return; }
    setUploading(true);
    setError("");
    const data = new FormData();
    data.set("file", file);
    const result = await uploadAssetAction(barId, kind, data).catch(() => ({ error: "Das Bild konnte nicht hochgeladen werden. Bitte versuche es erneut." }));
    setUploading(false);
    if ("error" in result) { setError(result.error); return; }
    setCustomEmoji("");
    onChange({ image: result.url, emoji: "" });
  }

  return (
    <div className="grid gap-2">
      <span className="text-[15px] font-bold">{label}</span>
      <div className="emoji-grid" role="group" aria-label={`${label}: Emoji auswählen`}>
        {(kind === "logo" ? LOGO_EMOJIS : CATEGORY_EMOJIS).map((emoji) => <button key={emoji} type="button" onClick={() => chooseEmoji(emoji)} aria-label={`${emoji} auswählen`} aria-pressed={value.emoji === emoji}>{emoji}</button>)}
      </div>
      <div className="flex gap-2">
        <input value={customEmoji} onChange={(event) => updateCustomEmoji(event.target.value)} maxLength={32} placeholder="🙂" aria-label="Eigenes Emoji" aria-invalid={Boolean(error) || undefined} className="field-input w-20 px-1 text-center text-2xl" />
        <button type="button" disabled={uploading} onClick={() => input.current?.click()} className="secondary-button min-w-0 flex-1">
          {value.image
            // eslint-disable-next-line @next/next/no-img-element -- uploaded images live on the Vercel Blob host.
            ? <img src={value.image} alt="" className="h-8 w-8 rounded-lg object-cover" />
            : <Icon name="image" />}
          {uploading ? "Wird geladen…" : value.image ? "Bild ersetzen" : "Bild hochladen"}
        </button>
        {value.image && <button type="button" className="icon-button self-center" aria-label="Bild entfernen" onClick={() => chooseEmoji("")}><Icon name="trash" /></button>}
      </div>
      {error && <p role="alert" className="danger-text text-[15px]">{error}</p>}
      <input ref={input} type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void upload(file); }} />
    </div>
  );
}
