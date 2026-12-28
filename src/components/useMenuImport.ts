"use client";

import { useCallback, useRef, useState } from "react";
import { cancelBarImportAction, prepareBarImportAction } from "@/app/dashboard/actions";
import { IMPORT_MIME_TYPES, MAX_IMPORT_BYTES, isImportMimeType, type ImportProposal, type ProcessImportResult } from "@/lib/bar-import";

export const IMPORT_ACCEPT = IMPORT_MIME_TYPES.join(",");

/** What is wrong with a chosen menu file, or "" when it can be uploaded. */
export function fileProblem(file: File): string {
  if (!isImportMimeType(file.type)) return "Erlaubt sind PDF, PNG, JPEG und WebP.";
  if (file.size === 0) return "Die Datei ist leer.";
  if (file.size > MAX_IMPORT_BYTES) return "Die Datei ist grösser als 10 MB.";
  return "";
}

export type ImportState =
  | { status: "idle" }
  | { status: "reading" }
  | { status: "failed"; error: string }
  | { status: "ready"; proposal: ImportProposal };

/** Uploads a menu file and has it read. A newer file replaces one that is still being read. */
export function useMenuImport() {
  const [state, setState] = useState<ImportState>({ status: "idle" });
  const latest = useRef(0);

  const start = useCallback(async (barId: string, file: File) => {
    const run = ++latest.current;
    const show = (next: ImportState) => { if (latest.current === run) setState(next); };
    show({ status: "reading" });
    let importId = "";
    try {
      const prepared = await prepareBarImportAction(barId, { size: file.size, type: file.type });
      if (!prepared.ok) return show({ status: "failed", error: prepared.error });
      importId = prepared.importId;
      // The signed URL carries its own authorization, so the browser needs no storage credentials.
      const uploaded = await fetch(prepared.uploadUrl, { method: "PUT", headers: { "content-type": file.type }, body: file }).catch(() => null);
      if (!uploaded?.ok) {
        show({ status: "failed", error: "Die Datei konnte nicht hochgeladen werden." });
        await cancelBarImportAction(barId, importId);
        return;
      }
      const response = await fetch("/api/menu-import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ barId, importId }) });
      const processed = await response.json() as ProcessImportResult;
      show(processed.ok ? { status: "ready", proposal: processed.proposal } : { status: "failed", error: processed.error });
    } catch {
      show({ status: "failed", error: "Die Verbindung wurde unterbrochen." });
    }
  }, []);

  const reset = useCallback(() => { latest.current += 1; setState({ status: "idle" }); }, []);
  return { state, start, reset };
}
