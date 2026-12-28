"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { saveDraftAction } from "@/app/dashboard/actions";
import { countDrinks } from "@/lib/menu";
import type { BarConfig, Category } from "@/lib/types";
import { FileButton, IMPORT_NOTE, MenuCheck, Reading, ReadingFailed, StepHeader } from "./ImportParts";
import { CONNECTION_ERROR } from "./useDraft";
import { useMenuImport } from "./useMenuImport";

/** Reads a new menu into an existing bar. */
export default function MenuReimport({ barId, config }: { barId: string; config: BarConfig }) {
  const router = useRouter();
  const editor = `/dashboard/bars/${barId}`;
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { state, start, reset } = useMenuImport();
  const filled = countDrinks(config.categories) > 0;

  useEffect(() => {
    if (state.status === "idle") return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [state.status]);

  const choose = (next: File) => { setFile(next); void start(barId, next); };

  async function save(categories: Category[]) {
    setBusy(true);
    const result = await saveDraftAction(barId, JSON.stringify({ ...config, categories })).catch(() => ({ ok: false as const, error: CONNECTION_ERROR }));
    if (result.ok) return router.push(editor);
    setError(result.error);
    setBusy(false);
  }

  if (state.status === "ready") {
    return (
      <div className="screen">
        <MenuCheck proposal={state.proposal} file={file} onBack={reset}>
          {(menu) => {
            const tooMany = config.categories.length + menu.length > 30;
            return (
              <>
                {error && <p role="alert" className="form-message error">{error}</p>}
                <button type="button" className="primary-button" disabled={busy || !menu.length} onClick={() => void save(menu)}>{busy ? "Bitte warten…" : filled ? "Bisherige Karte ersetzen" : "Alles übernehmen"}</button>
                {filled && <button type="button" className="secondary-button" disabled={busy || !menu.length || tooMany} onClick={() => void save([...config.categories, ...menu])}>{tooMany ? "Anhängen geht nicht: über 30 Kategorien" : "An bisherige Karte anhängen"}</button>}
              </>
            );
          }}
        </MenuCheck>
      </div>
    );
  }
  return (
    <div className="screen">
      <StepHeader close onBack={() => router.push(editor)} />
      {state.status === "reading" ? <Reading />
        : state.status === "failed" ? <ReadingFailed error={state.error} onRetry={() => void start(barId, file!)} onFile={choose}><button type="button" className="link-button" onClick={() => router.push(editor)}>Von Hand eintragen</button></ReadingFailed>
          : <>
            <main className="screen-body"><h1 className="screen-title">Fotografiere deine Getränkekarte</h1>{filled && <p>Danach entscheidest du, ob sie die bisherige Karte ersetzt oder ergänzt.</p>}</main>
            <div className="screen-actions"><FileButton label="Foto oder PDF wählen" onFile={choose} /><p className="muted text-center">{IMPORT_NOTE}</p></div>
          </>}
    </div>
  );
}
