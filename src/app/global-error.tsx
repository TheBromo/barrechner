"use client";

import { useEffect } from "react";
import MessagePage from "@/components/MessagePage";
import { reportError } from "@/lib/analytics";
import "./globals.css";

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => reportError(error), [error]);
  return (
    <html lang="de-CH">
      <body>
        <title>Fehler · Barrechner</title>
        <MessagePage title="Etwas ist schiefgelaufen" text="Bitte versuche es erneut."><button onClick={() => retry()} className="primary-button">Erneut versuchen</button></MessagePage>
      </body>
    </html>
  );
}
