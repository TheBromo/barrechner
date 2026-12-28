import type { ReactNode } from "react";

/** A full page with a short message. Pass the buttons or links as children. */
export default function MessagePage({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="screen">
      <main className="screen-body justify-center"><h1 className="screen-title">{title}</h1><p>{text}</p></main>
      <div className="screen-actions">{children}</div>
    </div>
  );
}
