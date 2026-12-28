"use client";

import Link from "next/link";
import { useEffect } from "react";
import MessagePage from "@/components/MessagePage";
import { reportError } from "@/lib/analytics";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => reportError(error), [error]);
  return (
    <MessagePage title="Etwas ist schiefgelaufen" text="Bitte versuche es erneut.">
      <button onClick={() => retry()} className="primary-button">Erneut versuchen</button>
      <Link href="/dashboard" className="link-button">Zu deinen Bars</Link>
    </MessagePage>
  );
}
