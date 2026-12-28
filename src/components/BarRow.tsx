"use client";

import Link from "next/link";
import { useState } from "react";
import { archiveBarAction } from "@/app/dashboard/actions";
import { Icon, Sheet } from "./ui";

export default function BarRow({ id, label, live }: { id: string; label: string; live: boolean }) {
  const [archiving, setArchiving] = useState(false);
  return (
    <div className="p-0">
      <Link href={`/dashboard/bars/${id}`} className="min-w-0 flex-1 py-3 pl-4"><strong className="block truncate text-lg">{label}</strong><span className={live ? "text-[15px] text-[#1f704c]" : "muted"}>{live ? "Live" : "Entwurf"}</span></Link>
      <button type="button" className="icon-button mr-2" aria-label={`${label} archivieren`} onClick={() => setArchiving(true)}><Icon name="trash" /></button>
      {archiving && (
        <Sheet label="Bar archivieren" onClose={() => setArchiving(false)}>
          <h2 className="sheet-title">{label} archivieren?</h2>
          <p>Der Rechner ist dann nicht mehr erreichbar. Du kannst die Bar 30 Tage lang zurückholen, danach wird sie gelöscht.</p>
          <form action={archiveBarAction}><input type="hidden" name="barId" value={id} /><button className="primary-button danger">Archivieren</button></form>
          <button type="button" className="link-button" onClick={() => setArchiving(false)}>Abbrechen</button>
        </Sheet>
      )}
    </div>
  );
}
