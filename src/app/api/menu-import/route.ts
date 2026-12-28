import { NextResponse, type NextRequest } from "next/server";
import { currentUser } from "@/lib/auth";
import { assertOwnsBar } from "@/lib/bars";
import { detectImportMime, type ProcessImportResult } from "@/lib/bar-import";
import { userMessage } from "@/lib/errors";
import { logError } from "@/lib/log";
import { importBarCard } from "@/lib/mistral-import";
import { enforceRateLimit } from "@/lib/rate-limit";
import { claimImport, deleteFiles, readFile } from "@/lib/storage";

export const maxDuration = 300;

const reply = (result: ProcessImportResult, status = 200) => NextResponse.json(result, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Reads an uploaded menu. This is no Server Action, because the browser runs those one after the
 * other and the owner names the bar while this one takes a minute.
 */
export async function POST(request: NextRequest) {
  const { barId = "", importId = "" } = await request.json().catch(() => ({})) as { barId?: string; importId?: string };
  let claimedPath = "";
  try {
    const user = await currentUser();
    if (!user) return reply({ ok: false, error: "Bitte melde dich an." }, 401);
    await enforceRateLimit("bar-import", 10, 60 * 60);
    await assertOwnsBar(user.id, barId);
    const upload = await claimImport(barId, importId);
    if (!upload) throw new Error("Dieser Import wurde bereits verarbeitet oder ist abgelaufen.");
    claimedPath = upload.pathname;

    const { url, bytes } = await readFile(claimedPath);
    if (bytes.length !== upload.byte_size) throw new Error("Die Dateigrösse stimmt nicht mit dem vorbereiteten Upload überein.");
    const mimeType = detectImportMime(bytes);
    if (!mimeType || mimeType !== upload.mime_type) throw new Error("Dateityp und Dateiinhalt stimmen nicht überein.");
    return reply({ ok: true, proposal: await importBarCard(url, mimeType) });
  } catch (error) {
    logError("bar.import.process", error, { barId, importId });
    return reply({ ok: false, error: userMessage(error) });
  } finally {
    if (claimedPath) await deleteFiles([claimedPath]).catch((error) => logError("bar.import.cleanup", error, { barId, importId }));
  }
}
