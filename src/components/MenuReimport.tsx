"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveDraftAction } from "@/app/dashboard/actions";
import { track } from "@/lib/analytics";
import type { BarConfig, Category } from "@/lib/types";
import { FileButton, IMPORT_NOTE, ImportFailed, ImportProgress, ImportReview, MenuPages, StepHeader, mayMissPages } from "./ImportParts";
import { useAttempt } from "./useAttempt";
import { useMenuImport } from "./useMenuImport";
import { useUnloadWarning } from "./useUnloadWarning";

/**
 * Imports a new menu into a bar that already exists.
 *
 * The owner checks the result and decides whether it replaces the current menu or is added to it.
 * Only the draft changes.
 */
export default function MenuReimport({ barId, config }: { barId: string; config: BarConfig }) {
  const router = useRouter();
  const editor = `/dashboard/bars/${barId}`;
  const [files, setFiles] = useState<File[]>([]);
  const { busy, error, attempt } = useAttempt();
  const { state, start, reset } = useMenuImport();
  const filled = config.categories.some((category) => category.drinks.length);

  useUnloadWarning(state.status !== "idle" || files.length > 0);

  const choose = (next: File[]) => {
    track("menu_chosen", { file_type: next[0].type });
    setFiles(next);
    if (mayMissPages(next)) reset();
    else void start(barId, next);
  };

  const save = (categories: Category[]) => attempt(async () => {
    const result = await saveDraftAction(barId, JSON.stringify({ ...config, categories }));
    if (!result.ok) return result.error;
    router.push(editor);
  });

  if (state.status === "ready") {
    return (
      <div className="screen">
        <ImportReview proposal={state.proposal} files={files} onBack={reset}>
          {(menu) => (
            <>
              {error && <p role="alert" className="form-message error">{error}</p>}
              <button type="button" className="primary-button" disabled={busy || !menu.length} onClick={() => void save(menu)}>{busy ? "Bitte warten…" : filled ? "Bisherige Karte ersetzen" : "Alles übernehmen"}</button>
              {filled && <button type="button" className="secondary-button" disabled={busy || !menu.length} onClick={() => void save([...config.categories, ...menu])}>An bisherige Karte anhängen</button>}
            </>
          )}
        </ImportReview>
      </div>
    );
  }
  if (state.status === "idle" && files.length) return <MenuPages files={files} onChange={setFiles} onDone={() => void start(barId, files)} onBack={() => setFiles([])} />;
  return (
    <div className="screen">
      <StepHeader onBack={() => router.push(editor)} />
      {state.status === "reading" ? <ImportProgress />
        : state.status === "failed" ? <ImportFailed error={state.error} onRetry={() => void start(barId, files)} onFiles={choose}><button type="button" className="link-button" onClick={() => router.push(editor)}>Von Hand eintragen</button></ImportFailed>
          : <>
            <main className="screen-body"><h1 className="screen-title">Fotografiere deine Getränkekarte</h1>{filled && <p>Danach entscheidest du, ob sie die bisherige Karte ersetzt oder ergänzt.</p>}</main>
            <div className="screen-actions"><FileButton label="Fotos oder PDF wählen" onFiles={choose} /><p className="muted text-center">{IMPORT_NOTE}</p></div>
          </>}
    </div>
  );
}
