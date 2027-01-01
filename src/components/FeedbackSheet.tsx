"use client";

import { useState, type FormEvent } from "react";
import { MAX_FEEDBACK_LENGTH } from "@/lib/feedback";
import { STANDARD_TEXTS, type CalculatorTexts } from "@/lib/wording";
import { Sheet } from "./ui";
import { useAttempt } from "./useAttempt";

type Props = {
  /** Whether the feedback is sent with the email address of the account, so that we can answer. */
  signedIn?: boolean;
  /** Texts of the calculator, if the sheet is shown there. */
  texts?: CalculatorTexts;
  onClose: () => void;
};

/** Form for sending feedback to the operator of Barrechner. The text stays if sending fails. */
export default function FeedbackSheet({ signedIn = false, texts = STANDARD_TEXTS, onClose }: Props) {
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const { busy, error, attempt } = useAttempt(texts.feedback.connectionError);

  const send = (event: FormEvent) => {
    event.preventDefault();
    void attempt(async () => {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message }),
      });
      if (!response.ok) return texts.feedback.failed ?? (await response.json() as { error: string }).error;
      setSent(true);
    });
  };

  return (
    <Sheet label="Feedback" onClose={onClose}>
      <h2 className="sheet-title">Feedback</h2>
      {sent ? <>
        <p role="status">{texts.feedback.thanks}</p>
        <button type="button" className="primary-button" onClick={onClose}>{texts.close}</button>
      </> : (
        <form className="grid gap-4" onSubmit={send}>
          <label className="field-label">{texts.feedback.question}
            <textarea value={message} maxLength={MAX_FEEDBACK_LENGTH} rows={5} required onChange={(event) => setMessage(event.target.value)} className="field-input h-auto resize-none py-3" />
          </label>
          <p className="muted">{signedIn
            ? "Wir sehen deine E-Mail-Adresse, damit wir antworten können."
            : texts.feedback.replyHint}</p>
          {error && <p role="alert" className="form-message error">{error}</p>}
          <button className="primary-button" disabled={busy || !message.trim()}>{busy ? texts.feedback.sending : texts.feedback.send}</button>
          <button type="button" className="link-button" onClick={onClose}>{texts.feedback.cancel}</button>
        </form>
      )}
    </Sheet>
  );
}
