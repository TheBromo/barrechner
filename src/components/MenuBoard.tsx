"use client";

import { useRef, useState, type ReactNode, type UIEvent } from "react";
import type { BarConfig, Category } from "@/lib/types";

export function BarLogo({ config }: { config: Pick<BarConfig, "logoUrl" | "logoEmoji" | "displayName"> }) {
  // eslint-disable-next-line @next/next/no-img-element -- uploaded images live on the Vercel Blob host.
  if (config.logoUrl) return <img src={config.logoUrl} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" />;
  if (config.logoEmoji) return <span className="w-9 shrink-0 text-center text-[26px] leading-9" aria-hidden="true">{config.logoEmoji}</span>;
  return <span className="calculator-logo" aria-hidden="true">{config.displayName.slice(0, 1).toUpperCase()}</span>;
}

export function CategoryIcon({ category }: { category: Pick<Category, "image" | "emoji"> }) {
  // eslint-disable-next-line @next/next/no-img-element -- uploaded images live on the Vercel Blob host.
  if (category.image) return <img src={category.image} alt="" className="h-6 w-6 object-contain" />;
  return <span aria-hidden="true">{category.emoji || "🍹"}</span>;
}

/** The whole menu as one scrolling list, with a bar of categories that follows along and jumps. */
export default function MenuBoard({ categories, children, end }: { categories: Category[]; children: (category: Category) => ReactNode; end?: ReactNode }) {
  const chips = useRef<HTMLElement>(null);
  const list = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);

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
    const all = sections();
    let current = 0;
    all.forEach((section, index) => { if (section.offsetTop - area.offsetTop <= area.scrollTop + 40) current = index; });
    // The last categories may be too short to ever reach the top.
    if (area.scrollTop + area.clientHeight >= area.scrollHeight - 4 && area.scrollTop > 0) current = all.length - 1;
    select(current);
  }

  function jump(index: number) {
    const area = list.current;
    const section = sections()[index];
    if (area && section) area.scrollTop = section.offsetTop - area.offsetTop;
    select(index);
  }

  return (
    <>
      <nav ref={chips} aria-label="Kategorien" className="category-bar">
        {categories.map((category, index) => (
          <button key={category.id} type="button" onClick={() => jump(index)} aria-current={index === active || undefined} className="category-chip">
            <CategoryIcon category={category} />{category.name}
          </button>
        ))}
      </nav>
      <main ref={list} onScroll={follow} className="menu-list">
        {categories.map((category) => <section key={category.id} data-category={category.id}>{children(category)}</section>)}
        {end}
      </main>
    </>
  );
}
