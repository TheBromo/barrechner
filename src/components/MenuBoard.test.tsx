// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import MenuBoard, { BarLogo } from "./MenuBoard";
import { starterConfig } from "@/lib/seed";

/** The list is 600 px high and its content 770 px, so it scrolls 170 px at most. */
const MAX_SCROLL = 170;
const SECTION_TOPS = [0, 230, 470];

describe("logo of a bar without an image or emoji", () => {
  afterEach(cleanup);

  it.each([
    ["waldfest", "W"],
    ["élan", "É"],
    ["🍺 Bierzelt", "🍺"],
    ["🇨🇭 Bundesfeier", "🇨🇭"],
    ["❤️ Bar", "❤️"],
    ["👍🏽 Bar", "👍🏽"],
    ["👨‍👩‍👧 Familienbar", "👨‍👩‍👧"],
  ])("shows the whole first character of %s", (displayName, expected) => {
    const { container } = render(<BarLogo config={{ logoUrl: "", logoEmoji: "", displayName }} />);
    expect(container.textContent).toBe(expected);
  });
});

describe("category bar of a short menu", () => {
  const categories = starterConfig().categories.slice(0, 1).flatMap((category) =>
    ["Bier", "Wein", "Alkoholfrei"].map((name) => ({ ...category, id: name, name })));
  const chip = (name: string) => screen.getByRole("button", { name: new RegExp(name) });
  const selected = () => screen.getAllByRole("button").filter((button) => button.hasAttribute("aria-current")).map((button) => button.textContent);
  let list: HTMLElement;

  // jsdom has no layout, so the sizes and the limit on scrolling are set by hand.
  beforeEach(() => {
    render(<MenuBoard categories={categories}>{(category) => <h2>{category.name}</h2>}</MenuBoard>);
    list = screen.getByRole("main");
    let top = 0;
    Object.defineProperties(list, {
      clientHeight: { value: 600 },
      scrollHeight: { value: 600 + MAX_SCROLL },
      scrollTop: { get: () => top, set: (value: number) => { top = Math.min(MAX_SCROLL, Math.max(0, value)); } },
    });
    list.querySelectorAll("section").forEach((section, index) => Object.defineProperty(section, "offsetTop", { value: SECTION_TOPS[index] }));
  });
  afterEach(cleanup);

  it("keeps the tapped category selected when the list ends before it reaches the top", () => {
    fireEvent.click(chip("Wein"));
    fireEvent.scroll(list);
    expect(list.scrollTop).toBe(MAX_SCROLL);
    expect(selected()).toEqual([expect.stringContaining("Wein")]);
  });

  it("follows the list again once someone scrolls", () => {
    fireEvent.click(chip("Wein"));
    fireEvent.scroll(list);
    list.scrollTop = 0;
    fireEvent.scroll(list);
    expect(selected()).toEqual([expect.stringContaining("Bier")]);
    list.scrollTop = MAX_SCROLL;
    fireEvent.scroll(list);
    expect(selected()).toEqual([expect.stringContaining("Alkoholfrei")]);
  });
});
