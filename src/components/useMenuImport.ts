"use client";

import { useCallback, useRef, useState } from "react";
import { cancelBarImportAction, prepareBarImportAction } from "@/app/dashboard/actions";
import { track } from "@/lib/analytics";
import type { ImportProposal, ProcessImportResult } from "@/lib/bar-import";

/** Progress of a menu import. `error` is a German message that can be shown to the owner. */
export type ImportState =
  | { status: "idle" }
  | { status: "reading" }
  | { status: "failed"; error: string }
  | { status: "ready"; proposal: ImportProposal };

/**
 * Uploads the files of a menu and reads its drinks and prices.
 *
 * Call `start` with the bar and the files in page order, and follow the progress in `state`. If
 * `start` is called again, only the newest menu counts. `reset` ignores a running import and returns to `idle`.
 */
export function useMenuImport() {
  const [state, setState] = useState<ImportState>({ status: "idle" });
  const latest = useRef(0);

  const start = useCallback(async (barId: string, files: File[]) => {
    const run = ++latest.current;
    const show = (next: ImportState) => { if (latest.current === run) setState(next); };
    show({ status: "reading" });
    const startedAt = Date.now();
    const finish = (next: Extract<ImportState, { status: "ready" | "failed" }>) => {
      track("menu_import_finished", {
        ok: next.status === "ready",
        seconds: Math.round((Date.now() - startedAt) / 1000),
        files: files.length,
        ...(next.status === "ready" ? { drinks: next.proposal.categories.flatMap((category) => category.items).length } : { reason: next.error }),
      });
      show(next);
    };
    try {
      const prepared = await prepareBarImportAction(barId, files.map(({ size, type }) => ({ size, type })));
      if (!prepared.ok) return finish({ status: "failed", error: prepared.error });
      const importIds = prepared.uploads.map((upload) => upload.importId);
      // The upload URLs are signed, so the browser needs no credentials for the storage.
      const uploaded = await Promise.all(prepared.uploads.map(({ uploadUrl }, index) =>
        fetch(uploadUrl, { method: "PUT", headers: { "content-type": files[index].type }, body: files[index] }).then((response) => response.ok, () => false)));
      if (uploaded.includes(false)) {
        finish({ status: "failed", error: files.length === 1 ? "Die Datei konnte nicht hochgeladen werden." : "Die Dateien konnten nicht hochgeladen werden." });
        await cancelBarImportAction(barId, importIds);
        return;
      }
      const response = await fetch("/api/menu-import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ barId, importIds }) });
      const processed = await response.json() as ProcessImportResult;
      finish(processed.ok ? { status: "ready", proposal: processed.proposal } : { status: "failed", error: processed.error });
    } catch {
      finish({ status: "failed", error: "Die Verbindung wurde unterbrochen." });
    }
  }, []);

  const reset = useCallback(() => { latest.current += 1; setState({ status: "idle" }); }, []);
  return { state, start, reset };
}
