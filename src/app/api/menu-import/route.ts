import { NextResponse, type NextRequest } from "next/server";
import { currentUser } from "@/lib/auth";
import { assertOwnsBar } from "@/lib/bars";
import { detectImportMime, type ProcessImportResult } from "@/lib/bar-import";
import { userMessage } from "@/lib/errors";
import { logError } from "@/lib/log";
import { importBarCard } from "@/lib/mistral-import";
import { enforceRateLimit } from "@/lib/rate-limit";
import { claimImport, deleteFiles, readFile } from "@/lib/storage";

/** Time limit in seconds. Reading a long menu can take several minutes. */
export const maxDuration = 300;

/** Creates a JSON response that is never cached. */
const reply = (result: ProcessImportResult, status = 200) => NextResponse.json(result, { status, headers: { "Cache-Control": "no-store" } });

/**
 * `POST /api/menu-import` reads the drinks and prices from an uploaded menu.
 *
 * The request body is JSON with the `barId` and the `importId` from `prepareBarImportAction`. The
 * response is a {@link ProcessImportResult}. The status is 401 if nobody is signed in and 200 for all
 * other results, including failed imports.
 *
 * Each upload can be read only once. The file is deleted afterwards, even if reading it failed.
 *
 * This is a route and not a Server Action, because the browser runs Server Actions one at a time. The
 * owner could not save the name of the bar while the menu is being read.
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
