"use client";

import { useState } from "react";
import FeedbackSheet from "./FeedbackSheet";

/** Opens the feedback form for signed-in owners. */
export default function FeedbackButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Feedback geben</button>
      {open && <FeedbackSheet signedIn onClose={() => setOpen(false)} />}
    </>
  );
}
