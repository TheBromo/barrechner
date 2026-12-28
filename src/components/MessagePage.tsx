import type { ReactNode } from "react";

/** A short notice with one or two ways to go on. */
export default function MessagePage({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="screen">
      <main className="screen-body justify-center"><h1 className="screen-title">{title}</h1><p>{text}</p></main>
      <div className="screen-actions">{children}</div>
    </div>
  );
}
