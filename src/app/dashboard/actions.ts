"use server";

import sharp from "sharp";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { after } from "next/server";
import { requireUser } from "@/lib/auth";
import { archiveBar, assertOwnsBar, barListings, discardDraft, nameBar, publishBar, renameBar, restoreBar, saveDraft, startBar } from "@/lib/bars";
import { userMessage } from "@/lib/errors";
import { MAX_ASSET_BYTES, configImageUrls } from "@/lib/assets";
import { enforceRateLimit } from "@/lib/rate-limit";
import { logError } from "@/lib/log";
import { reportBars } from "@/lib/report";
import { validateSlug } from "@/lib/slug";
import { claimImports, deleteFiles, prepareImport, storeBarImage } from "@/lib/storage";
import { sanitizeBarConfig } from "@/lib/types";
import { MAX_IMPORT_BYTES, MAX_IMPORT_FILES, isImportMimeType, type ImportMimeType } from "@/lib/bar-import";

export type SaveResult = { ok: true } | { ok: false; error: string };
export type UploadResult = { url: string } | { error: string };
export type PrepareImportResult =
  | { ok: true; uploads: Array<{ importId: string; uploadUrl: string }> }
  | { ok: false; error: string };

const errorMessage = (error: unknown) => userMessage(error);

/** Updates the operator's list of bars after the response. The owner never sees a problem with it. */
const listBarLater = (barId: string) => after(async () => {
  try {
    reportBars(await barListings(barId));
  } catch (error) {
    logError("bar.list", error, { barId });
  }
});

const ASSET_FORMATS = new Set(["png", "jpeg", "webp"]);
const MAX_ASSET_PIXELS = 24_000_000;

/**
 * Prepares the upload of a menu.
 *
 * @param files - The files of the menu in page order.
 * @returns One upload for each file, in the same order.
 */
export async function prepareBarImportAction(
  barId: string,
  files: Array<{ size: number; type: string }>,
): Promise<PrepareImportResult> {
  try {
    const user = await requireUser();
    await enforceRateLimit("bar-import-prepare", 20, 60 * 60);
    if (!Array.isArray(files) || !files.length) throw new Error("Es wurde keine Datei gewählt.");
    if (files.length > MAX_IMPORT_FILES) throw new Error(`Höchstens ${MAX_IMPORT_FILES} Dateien sind möglich.`);
    for (const { type, size } of files) {
      if (!isImportMimeType(type)) throw new Error("Erlaubt sind PDF, PNG, JPEG und WebP.");
      if (!Number.isInteger(size) || size <= 0) throw new Error("Die Datei ist leer oder ungültig.");
      if (size > MAX_IMPORT_BYTES) throw new Error("Die Datei ist grösser als 10 MB.");
    }
    await assertOwnsBar(user.id, barId);
    return { ok: true, uploads: await Promise.all(files.map(({ type, size }) => prepareImport(barId, type as ImportMimeType, size))) };
  } catch (error) {
    unstable_rethrow(error);
    logError("bar.import.prepare", error, { barId });
    return { ok: false, error: errorMessage(error) };
  }
}

export async function cancelBarImportAction(barId: string, importIds: string[]): Promise<void> {
  try {
    const user = await requireUser();
    await assertOwnsBar(user.id, barId);
    const uploads = await claimImports(barId, importIds);
    await deleteFiles(uploads.map((upload) => upload.pathname));
  } catch (error) {
    unstable_rethrow(error);
    logError("bar.import.cancel", error, { barId, importIds: String(importIds) });
  }
}

/** Archives or restores a bar and refreshes the dashboard. `event` is the name used in the log. */
async function changeStatus(event: string, change: (ownerId: string, barId: string) => Promise<void>, barId: string) {
  const user = await requireUser();
  try {
    await change(user.id, barId);
  } catch (error) {
    logError(event, error, { barId });
    // `logged` keeps `onRequestError` from reporting the same failure again.
    throw Object.assign(new Error(errorMessage(error)), { logged: true });
  }
  revalidatePath("/dashboard", "layout");
}

/**
 * Starts the setup of a new bar for the signed-in owner.
 *
 * @returns The ID of the bar, which may come from an earlier setup that was not finished.
 */
export async function startBarAction(): Promise<{ ok: true; barId: string } | { ok: false; error: string }> {
  try {
    await enforceRateLimit("create-bar", 12, 60 * 60);
    return { ok: true, barId: await startBar((await requireUser()).id) };
  } catch (error) {
    unstable_rethrow(error);
    logError("bar.start", error);
    return { ok: false, error: errorMessage(error) };
  }
}

/** Sets the displayed name and the address of a bar during setup. */
export async function nameBarAction(barId: string, name: string, slugInput: string): Promise<SaveResult> {
  try {
    await enforceRateLimit("rename-bar", 20, 60 * 60);
    await nameBar((await requireUser()).id, barId, name, validateSlug(slugInput));
    listBarLater(barId);
    return { ok: true };
  } catch (error) {
    unstable_rethrow(error);
    logError("bar.name", error, { barId });
    return { ok: false, error: errorMessage(error) };
  }
}

/**
 * Saves the draft of a bar. The published calculator does not change.
 *
 * @param configJson - The complete `BarConfig` as JSON. It is validated before it is stored.
 */
export async function saveDraftAction(barId: string, configJson: string): Promise<SaveResult> {
  try {
    const user = await requireUser();
    const config = sanitizeBarConfig(JSON.parse(configJson));
    await saveDraft(user.id, barId, config, configImageUrls(config));
    // Without this, the back button could open the editor with an older draft and overwrite this one.
    revalidatePath("/dashboard", "layout");
    return { ok: true };
  } catch (error) {
    unstable_rethrow(error);
    logError("bar.draft.save", error, { barId });
    return { ok: false, error: errorMessage(error) };
  }
}

/** Publishes the saved draft, so that everyone with the link sees it. */
export async function publishBarAction(barId: string): Promise<SaveResult> {
  try {
    await enforceRateLimit("publish-bar", 20, 60 * 60);
    await publishBar((await requireUser()).id, barId);
    listBarLater(barId);
    revalidatePath("/dashboard", "layout");
    return { ok: true };
  } catch (error) {
    unstable_rethrow(error);
    logError("bar.publish", error, { barId });
    return { ok: false, error: errorMessage(error) };
  }
}

/** Replaces the draft with the published version. */
export async function discardDraftAction(barId: string): Promise<SaveResult> {
  try {
    await discardDraft((await requireUser()).id, barId);
    revalidatePath("/dashboard", "layout");
    return { ok: true };
  } catch (error) {
    unstable_rethrow(error);
    logError("bar.draft.discard", error, { barId });
    return { ok: false, error: errorMessage(error) };
  }
}

/** Changes the address of a bar. The displayed name stays the same. */
export async function renameBarAction(barId: string, slugInput: string): Promise<SaveResult> {
  try {
    await enforceRateLimit("rename-bar", 20, 60 * 60);
    await renameBar((await requireUser()).id, barId, validateSlug(slugInput));
    revalidatePath("/dashboard", "layout");
    return { ok: true };
  } catch (error) {
    unstable_rethrow(error);
    logError("bar.rename", error, { barId });
    return { ok: false, error: errorMessage(error) };
  }
}

/** Archives a bar. Its calculator is not available until the bar is restored. After 30 days, the bar is deleted. */
export async function archiveBarAction(barId: string) {
  await changeStatus("bar.archive", archiveBar, barId);
}

/** Makes an archived bar active again. */
export async function restoreBarAction(barId: string) {
  await changeStatus("bar.restore", restoreBar, barId);
}

export async function uploadAssetAction(barId: string, kind: "logo" | "category", formData: FormData): Promise<UploadResult> {
  try {
    await enforceRateLimit("upload", 40, 60 * 60);
    const user = await requireUser();
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) throw new Error("Keine Datei ausgewählt.");
    if (file.size > MAX_ASSET_BYTES) throw new Error("Das Bild ist grösser als 4 MB.");
    if (!new Set(["image/png", "image/jpeg", "image/webp"]).has(file.type)) {
      throw new Error("Erlaubt sind PNG, JPEG und WebP.");
    }
    await assertOwnsBar(user.id, barId);

    const input = Buffer.from(await file.arrayBuffer());
    // The browser-supplied MIME type is not proof of the format: sharp sniffs the bytes and would
    // also decode SVG, HEIF, TIFF and more. Only hand formats we accept to the decoder.
    const metadata = await sharp(input, { limitInputPixels: MAX_ASSET_PIXELS }).metadata().catch(() => null);
    if (!metadata || !metadata.format || !ASSET_FORMATS.has(metadata.format)) throw new Error("Erlaubt sind PNG, JPEG und WebP.");
    if (!metadata.width || !metadata.height || metadata.width * metadata.height > MAX_ASSET_PIXELS) {
      throw new Error("Das Bild hat ungültige oder zu grosse Abmessungen.");
    }
    const output = await sharp(input, { limitInputPixels: MAX_ASSET_PIXELS }).rotate().resize({ width: kind === "logo" ? 800 : 1200, height: kind === "logo" ? 800 : 1200, fit: "inside", withoutEnlargement: true }).webp({ quality: 84 }).toBuffer();
    return { url: await storeBarImage(barId, kind, output) };
  } catch (error) {
    unstable_rethrow(error);
    logError("asset.upload", error, { barId, kind });
    return { error: errorMessage(error) };
  }
}
