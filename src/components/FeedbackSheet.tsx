"use client";

import { useState, type FormEvent } from "react";
import { MAX_FEEDBACK_LENGTH } from "@/lib/feedback";
import { Sheet } from "./ui";
import { useAttempt } from "./useAttempt";

type Props = {
  /** Whether the feedback is sent with the email address of the account, so that we can answer. */
  signedIn?: boolean;
  onClose: () => void;
};

/** Form for sending feedback to the operator of Barrechner. The text stays if sending fails. */
export default function FeedbackSheet({ signedIn = false, onClose }: Props) {
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const { busy, error, attempt } = useAttempt();

  const send = (event: FormEvent) => {
    event.preventDefault();
    void attempt(async () => {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message }),
      });
      if (!response.ok) return (await response.json() as { error: string }).error;
      setSent(true);
    });
  };

  return (
    <Sheet label="Feedback" onClose={onClose}>
      <h2 className="sheet-title">Feedback</h2>
      {sent ? <>
        <p role="status">Danke! Dein Feedback ist angekommen.</p>
        <button type="button" className="primary-button" onClick={onClose}>Schliessen</button>
      </> : (
        <form className="grid gap-4" onSubmit={send}>
          <label className="field-label">Was fehlt, stört oder gefällt dir?
            <textarea value={message} maxLength={MAX_FEEDBACK_LENGTH} rows={5} required onChange={(event) => setMessage(event.target.value)} className="field-input h-auto resize-none py-3" />
          </label>
          <p className="muted">{signedIn
            ? "Wir sehen deine E-Mail-Adresse, damit wir antworten können."
            : "Möchtest du eine Antwort? Dann schreib deine E-Mail-Adresse dazu."}</p>
          {error && <p role="alert" className="form-message error">{error}</p>}
          <button className="primary-button" disabled={busy || !message.trim()}>{busy ? "Wird gesendet…" : "Senden"}</button>
          <button type="button" className="link-button" onClick={onClose}>Abbrechen</button>
        </form>
      )}
    </Sheet>
  );
}
