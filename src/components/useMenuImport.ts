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
 * Uploads a menu file and reads its drinks and prices.
 *
 * Call `start` with the bar and the file, and follow the progress in `state`. If `start` is called
 * again, only the newest file counts. `reset` ignores a running import and returns to `idle`.
 */
export function useMenuImport() {
  const [state, setState] = useState<ImportState>({ status: "idle" });
  const latest = useRef(0);

  const start = useCallback(async (barId: string, file: File) => {
    const run = ++latest.current;
    const show = (next: ImportState) => { if (latest.current === run) setState(next); };
    show({ status: "reading" });
    const startedAt = Date.now();
    const finish = (next: Extract<ImportState, { status: "ready" | "failed" }>) => {
      track("menu_import_finished", {
        ok: next.status === "ready",
        seconds: Math.round((Date.now() - startedAt) / 1000),
        ...(next.status === "ready" ? { drinks: next.proposal.categories.flatMap((category) => category.items).length } : { reason: next.error }),
      });
      show(next);
    };
    let importId = "";
    try {
      const prepared = await prepareBarImportAction(barId, { size: file.size, type: file.type });
      if (!prepared.ok) return finish({ status: "failed", error: prepared.error });
      importId = prepared.importId;
      // The upload URL is signed, so the browser needs no credentials for the storage.
      const uploaded = await fetch(prepared.uploadUrl, { method: "PUT", headers: { "content-type": file.type }, body: file }).catch(() => null);
      if (!uploaded?.ok) {
        finish({ status: "failed", error: "Die Datei konnte nicht hochgeladen werden." });
        await cancelBarImportAction(barId, importId);
        return;
      }
      const response = await fetch("/api/menu-import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ barId, importId }) });
      const processed = await response.json() as ProcessImportResult;
      finish(processed.ok ? { status: "ready", proposal: processed.proposal } : { status: "failed", error: processed.error });
    } catch {
      finish({ status: "failed", error: "Die Verbindung wurde unterbrochen." });
    }
  }, []);

  const reset = useCallback(() => { latest.current += 1; setState({ status: "idle" }); }, []);
  return { state, start, reset };
}
