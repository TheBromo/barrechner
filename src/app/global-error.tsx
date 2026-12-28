"use client";

import MessagePage from "@/components/MessagePage";
import "./globals.css";

export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="de-CH">
      <body>
        <title>Fehler · Barrechner</title>
        <MessagePage title="Etwas ist schiefgelaufen" text="Bitte versuche es erneut."><button onClick={() => retry()} className="primary-button">Erneut versuchen</button></MessagePage>
      </body>
    </html>
  );
}
