// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import PageColor from "./PageColor";

afterEach(() => { cleanup(); document.head.innerHTML = ""; });

describe("PageColor", () => {
  it("colours the browser bars while it is shown and restores them afterwards", () => {
    document.head.innerHTML = '<meta name="theme-color" content="#f5f3ec">';
    const themeColor = () => document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.content;
    const background = () => getComputedStyle(document.body).backgroundColor;

    const { rerender, unmount } = render(<PageColor color="#101a17" />);
    expect(themeColor()).toBe("#101a17");
    expect(background()).toBe("rgb(16, 26, 23)");

    rerender(<PageColor color="#ff0000" />);
    expect(themeColor()).toBe("#ff0000");
    expect(background()).toBe("rgb(255, 0, 0)");

    unmount();
    expect(themeColor()).toBe("#f5f3ec");
    expect(background()).not.toBe("rgb(255, 0, 0)");
  });
});
