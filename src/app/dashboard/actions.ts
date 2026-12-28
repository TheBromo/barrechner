"use server";

import sharp from "sharp";
import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { archiveBar, assertOwnsBar, createBar, discardDraft, publishBar, renameBar, restoreBar, saveDraft } from "@/lib/bars";
import { userMessage } from "@/lib/errors";
import { MAX_ASSET_BYTES, configImageUrls } from "@/lib/assets";
import { enforceRateLimit } from "@/lib/rate-limit";
import { logError } from "@/lib/log";
import { starterConfig } from "@/lib/seed";
import { normalizeSlug, validateSlug } from "@/lib/slug";
import { claimImport, deleteFiles, prepareImport, readFile, storeBarImage } from "@/lib/storage";
import { sanitizeBarConfig } from "@/lib/types";
import { MAX_IMPORT_BYTES, detectImportMime, isImportMimeType, type ImportProposal } from "@/lib/bar-import";
import { importBarCard } from "@/lib/mistral-import";

export type ActionState = { error?: string; success?: string } | null;
export type SaveResult = { ok: true } | { ok: false; error: string };
export type UploadResult = { url: string } | { error: string };
export type PrepareImportResult =
  | { ok: true; importId: string; uploadUrl: string }
  | { ok: false; error: string };
export type ProcessImportResult =
  | { ok: true; proposal: ImportProposal }
  | { ok: false; error: string };

const errorMessage = (error: unknown) => userMessage(error);

const ASSET_FORMATS = new Set(["png", "jpeg", "webp"]);
const MAX_ASSET_PIXELS = 24_000_000;

export async function prepareBarImportAction(
  barId: string,
  metadata: { size: number; type: string },
): Promise<PrepareImportResult> {
  try {
    const user = await requireUser();
    await enforceRateLimit("bar-import-prepare", 20, 60 * 60);
    if (!isImportMimeType(metadata.type)) throw new Error("Erlaubt sind PDF, PNG, JPEG und WebP.");
    if (!Number.isInteger(metadata.size) || metadata.size <= 0) throw new Error("Die Datei ist leer oder ungültig.");
    if (metadata.size > MAX_IMPORT_BYTES) throw new Error("Die Datei ist grösser als 10 MB.");
    await assertOwnsBar(user.id, barId);
    return { ok: true, ...await prepareImport(barId, metadata.type, metadata.size) };
  } catch (error) {
    unstable_rethrow(error);
    logError("bar.import.prepare", error, { barId });
    return { ok: false, error: errorMessage(error) };
  }
}

export async function processBarImportAction(barId: string, importId: string): Promise<ProcessImportResult> {
  let claimedPath = "";
  try {
    const user = await requireUser();
    await enforceRateLimit("bar-import", 10, 60 * 60);
    await assertOwnsBar(user.id, barId);
    const upload = await claimImport(barId, importId);
    if (!upload) throw new Error("Dieser Import wurde bereits verarbeitet oder ist abgelaufen.");
    claimedPath = upload.pathname;

    const { url, bytes } = await readFile(claimedPath);
    if (bytes.length !== upload.byte_size) throw new Error("Die Dateigrösse stimmt nicht mit dem vorbereiteten Upload überein.");
    const mimeType = detectImportMime(bytes);
    if (!mimeType || mimeType !== upload.mime_type) throw new Error("Dateityp und Dateiinhalt stimmen nicht überein.");
    return { ok: true, proposal: await importBarCard(url, mimeType) };
  } catch (error) {
    unstable_rethrow(error);
    logError("bar.import.process", error, { barId, importId });
    return { ok: false, error: errorMessage(error) };
  } finally {
    if (claimedPath) await deleteFiles([claimedPath]).catch((error) => logError("bar.import.cleanup", error, { barId, importId }));
  }
}

export async function cancelBarImportAction(barId: string, importId: string): Promise<void> {
  try {
    const user = await requireUser();
    await assertOwnsBar(user.id, barId);
    const upload = await claimImport(barId, importId);
    if (upload) await deleteFiles([upload.pathname]);
  } catch (error) {
    unstable_rethrow(error);
    logError("bar.import.cancel", error, { barId, importId });
  }
}

async function changeStatus(event: string, change: (ownerId: string, barId: string) => Promise<void>, formData: FormData) {
  const user = await requireUser();
  const barId = String(formData.get("barId") ?? "");
  try {
    await change(user.id, barId);
  } catch (error) {
    logError(event, error, { barId });
    throw new Error(errorMessage(error));
  }
  revalidatePath("/dashboard");
}

export async function createBarAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  let barId = "";
  try {
    await enforceRateLimit("create-bar", 8, 60 * 60);
    const user = await requireUser();
    const label = String(formData.get("name") ?? "").trim().slice(0, 80);
    if (!label) throw new Error("Bitte gib deiner Bar einen Namen.");
    const slug = validateSlug(String(formData.get("slug") ?? ""));
    const background = String(formData.get("background") ?? "#101a17");
    const accent = String(formData.get("accent") ?? "#f3ba45");
    const config = sanitizeBarConfig({ ...starterConfig(label), displayName: label, theme: { background, accent } });
    barId = await createBar(user.id, slug, config);
  } catch (error) {
    unstable_rethrow(error);
    logError("bar.create", error);
    return { error: errorMessage(error) };
  }
  redirect(`/dashboard/bars/${barId}`);
}

export async function saveDraftAction(barId: string, configJson: string): Promise<SaveResult> {
  try {
    const user = await requireUser();
    const config = sanitizeBarConfig(JSON.parse(configJson));
    await saveDraft(user.id, barId, config, configImageUrls(config));
    revalidatePath(`/dashboard/bars/${barId}`);
    return { ok: true };
  } catch (error) {
    unstable_rethrow(error);
    logError("bar.draft.save", error, { barId });
    return { ok: false, error: errorMessage(error) };
  }
}

export async function publishBarAction(barId: string): Promise<SaveResult> {
  try {
    await enforceRateLimit("publish-bar", 20, 60 * 60);
    await publishBar((await requireUser()).id, barId);
    revalidatePath(`/dashboard/bars/${barId}`);
    return { ok: true };
  } catch (error) {
    unstable_rethrow(error);
    logError("bar.publish", error, { barId });
    return { ok: false, error: errorMessage(error) };
  }
}

export async function discardDraftAction(barId: string): Promise<SaveResult> {
  try {
    await discardDraft((await requireUser()).id, barId);
    revalidatePath(`/dashboard/bars/${barId}`);
    return { ok: true };
  } catch (error) {
    unstable_rethrow(error);
    logError("bar.draft.discard", error, { barId });
    return { ok: false, error: errorMessage(error) };
  }
}

export async function renameBarAction(barId: string, slugInput: string): Promise<SaveResult> {
  try {
    await enforceRateLimit("rename-bar", 10, 60 * 60);
    await renameBar((await requireUser()).id, barId, validateSlug(slugInput));
    revalidatePath(`/dashboard/bars/${barId}`);
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (error) {
    unstable_rethrow(error);
    logError("bar.rename", error, { barId });
    return { ok: false, error: errorMessage(error) };
  }
}

export async function archiveBarAction(formData: FormData) {
  await changeStatus("bar.archive", archiveBar, formData);
}

export async function restoreBarAction(formData: FormData) {
  await changeStatus("bar.restore", restoreBar, formData);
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

export async function normalizedSlugAction(input: string) {
  return normalizeSlug(input);
}
