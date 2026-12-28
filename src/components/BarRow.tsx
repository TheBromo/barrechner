"use client";

import Link from "next/link";
import { startTransition, useState } from "react";
import { archiveBarAction } from "@/app/dashboard/actions";
import { ConfirmSheet } from "./EditorSheets";
import { Icon } from "./ui";

/** One active bar in the list of bars, with a button to archive it. */
export default function BarRow({ id, label, live }: { id: string; label: string; live: boolean }) {
  const [archiving, setArchiving] = useState(false);
  return (
    <div className="p-0">
      <Link href={`/dashboard/bars/${id}`} className="min-w-0 flex-1 py-3 pl-4"><strong className="block truncate text-lg">{label}</strong><span className={live ? "text-[15px] text-[#1f704c]" : "muted"}>{live ? "Live" : "Entwurf"}</span></Link>
      {live && <Link href={`/dashboard/bars/${id}/verkauf`} className="icon-button" aria-label={`Verkäufe von ${label}`}><Icon name="chart" /></Link>}
      <button type="button" className="icon-button mr-2" aria-label={`${label} archivieren`} onClick={() => setArchiving(true)}><Icon name="trash" /></button>
      {archiving && (
        <ConfirmSheet title={`${label} archivieren?`} confirmLabel="Archivieren" onConfirm={() => startTransition(() => archiveBarAction(id))} onClose={() => setArchiving(false)}>
          Der Rechner ist dann nicht mehr erreichbar. Du kannst die Bar 30 Tage lang zurückholen, danach wird sie samt Verkaufszahlen gelöscht.
        </ConfirmSheet>
      )}
    </div>
  );
}
