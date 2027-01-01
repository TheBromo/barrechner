"use client";

import { useRef, useState, type ReactNode, type UIEvent } from "react";
import type { BarConfig, Category } from "@/lib/types";

/**
 * The first visible character of a text. An emoji can consist of several characters, such as a flag or a
 * family. Half an emoji changes on the way to the browser, so React reports an error when the page starts.
 *
 * `Intl.Segmenter` could do this too, but it is missing in older browsers, and this runs on the phones of the team.
 */
const FIRST_CHARACTER = /^(?:\p{Regional_Indicator}{2}|\p{Extended_Pictographic}[\ufe0f\p{Emoji_Modifier}]?(?:\u200d\p{Extended_Pictographic}[\ufe0f\p{Emoji_Modifier}]?)*|[^])/u;

/** The logo of a bar. It shows the image, the emoji, or the first character of the name, in that order. */
export function BarLogo({ config }: { config: Pick<BarConfig, "logoUrl" | "logoEmoji" | "displayName"> }) {
  // eslint-disable-next-line @next/next/no-img-element -- uploaded images live on the Vercel Blob host.
  if (config.logoUrl) return <img src={config.logoUrl} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" />;
  if (config.logoEmoji) return <span className="w-9 shrink-0 text-center text-[26px] leading-9" aria-hidden="true">{config.logoEmoji}</span>;
  return <span className="calculator-logo" aria-hidden="true">{FIRST_CHARACTER.exec(config.displayName)?.[0].toUpperCase()}</span>;
}

/** The icon of a category. It shows the image, the emoji, or a drink symbol if neither is set. */
export function CategoryIcon({ category }: { category: Pick<Category, "image" | "emoji"> }) {
  // eslint-disable-next-line @next/next/no-img-element -- uploaded images live on the Vercel Blob host.
  if (category.image) return <img src={category.image} alt="" className="h-6 w-6 object-contain" />;
  return <span aria-hidden="true">{category.emoji || "🍹"}</span>;
}

type Props = {
  categories: Category[];
  /** Name of the bar of categories for screen readers. */
  label?: string;
  /** Renders the title and the drinks of one category. */
  children: (category: Category) => ReactNode;
  /** Shown below the last category. */
  footer?: ReactNode;
};

/**
 * The whole menu in one scrolling list, with a bar of categories above it.
 *
 * The bar highlights the category that is in view. A tap on a category scrolls to it. The calculator
 * and the editor both use this layout.
 */
export default function MenuBoard({ categories, label = "Kategorien", children, footer }: Props) {
  const chips = useRef<HTMLElement>(null);
  const list = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  /** Where the last tap on a category left the list, or `null` once someone has scrolled away from there. */
  const jumpedTo = useRef<number | null>(null);

  function sections() {
    return [...(list.current?.querySelectorAll<HTMLElement>("[data-category]") ?? [])];
  }

  function select(index: number) {
    if (index === active) return;
    setActive(index);
    const bar = chips.current;
    const chip = bar?.children[index] as HTMLElement | undefined;
    if (bar && chip) bar.scrollTo?.({ left: chip.offsetLeft - bar.offsetLeft - 16, behavior: "smooth" });
  }

  function follow(event: UIEvent<HTMLElement>) {
    const area = event.currentTarget;
    // A short menu ends before the tapped category reaches the top. The tap still decides what is selected.
    if (jumpedTo.current !== null && Math.abs(area.scrollTop - jumpedTo.current) < 2) return;
    jumpedTo.current = null;
    const all = sections();
    let current = 0;
    all.forEach((section, index) => { if (section.offsetTop - area.offsetTop <= area.scrollTop + 40) current = index; });
    // The last categories can be too short to reach the top, so the end of the list selects the last one.
    if (area.scrollTop + area.clientHeight >= area.scrollHeight - 4 && area.scrollTop > 0) current = all.length - 1;
    select(current);
  }

  function jump(index: number) {
    const area = list.current;
    const section = sections()[index];
    if (area && section) {
      area.scrollTop = section.offsetTop - area.offsetTop;
      // Read it back, because the browser stops at the end of the list.
      jumpedTo.current = area.scrollTop;
    }
    select(index);
  }

  return (
    <>
      <nav ref={chips} aria-label={label} className="category-bar">
        {categories.map((category, index) => (
          <button key={category.id} type="button" onClick={() => jump(index)} aria-current={index === active || undefined} className="category-chip">
            <CategoryIcon category={category} />{category.name}
          </button>
        ))}
      </nav>
      <main ref={list} onScroll={follow} className="menu-list">
        {categories.map((category) => <section key={category.id} data-category={category.id}>{children(category)}</section>)}
        {footer}
      </main>
    </>
  );
}
