"use client";

import Link from "next/link";
import MessagePage from "@/components/MessagePage";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <MessagePage title="Etwas ist schiefgelaufen" text="Bitte versuche es erneut.">
      <button onClick={() => retry()} className="primary-button">Erneut versuchen</button>
      <Link href="/dashboard" className="link-button">Zu deinen Bars</Link>
    </MessagePage>
  );
}
