import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { importBarCard } from "./mistral-import";

describe("Mistral bar-card pipeline", () => {
  beforeEach(() => { process.env.MISTRAL_API_KEY = "test-key"; });
  afterEach(() => { vi.unstubAllGlobals(); delete process.env.MISTRAL_API_KEY; });

  it("passes OCR structure to the classifier and validates its structured response", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ pages: [{ markdown: "# Bier\nLager 5.00", blocks: [{ type: "title", content: "Bier", top_left_x: 10, top_left_y: 20, bottom_right_x: 90, bottom_right_y: 40 }] }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: [{ type: "thinking", thinking: [{ type: "text", text: "Bier ist eine Kategorie." }] }, { type: "text", text: JSON.stringify({
        categories: [{ name: "Bier", emoji: "🍺", items: [{ name: "Lager", note: "", variants: [{ label: "Standard", priceChf: 5, uncertain: false, uncertaintyReason: "" }] }] }],
        warnings: [],
      }) }] } }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const proposal = await importBarCard([{ url: "https://example.com/card.pdf", mimeType: "application/pdf" }]);

    expect(proposal.categories[0].name).toBe("Bier");
    expect(proposal.categories[0].items[0].variants[0].price).toBe(500);
    const classifierBody = JSON.parse(fetchMock.mock.calls[1][1].body as string);
    expect(classifierBody.model).toBe("mistral-5-flash");
    expect(classifierBody.reasoning_effort).toBe("low");
    expect(classifierBody).not.toHaveProperty("temperature");
    expect(classifierBody.response_format.type).toBe("json_schema");
    expect(classifierBody.messages[1].content).toHaveLength(1);
    expect(classifierBody.messages[1].content[0].text).toContain("# Bier");
    expect(classifierBody.messages[1].content[0].text).toContain("[10,20,90,40]");
  });

  it("shows the classifier the photo itself", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ pages: [{ markdown: "Lager" }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(importBarCard([{ url: "https://example.com/card.jpg", mimeType: "image/jpeg" }])).rejects.toThrow("keine gültige Barkarte");
    const { messages } = JSON.parse(fetchMock.mock.calls[1][1].body as string);
    expect(messages[1].content[2]).toEqual({ type: "image_url", image_url: "https://example.com/card.jpg" });
  });

  it("reads several files as one menu and tells which page each photo shows", async () => {
    const pages: Record<string, string[]> = { "https://example.com/1.jpg": ["Bier"], "https://example.com/2.pdf": ["Wein", "Sekt"], "https://example.com/3.jpg": ["Kaffee"] };
    const fetchMock = vi.fn(async (url: string, init: { body: string }) => {
      if (!url.endsWith("/ocr")) return new Response("{}");
      const { document } = JSON.parse(init.body);
      // The first file answers last, which must not change the order of the pages.
      if (document.image_url?.endsWith("1.jpg")) await new Promise((resolve) => setTimeout(resolve, 20));
      return new Response(JSON.stringify({ pages: pages[document.image_url ?? document.document_url].map((markdown) => ({ markdown })) }));
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(importBarCard([
      { url: "https://example.com/1.jpg", mimeType: "image/jpeg" },
      { url: "https://example.com/2.pdf", mimeType: "application/pdf" },
      { url: "https://example.com/3.jpg", mimeType: "image/jpeg" },
    ])).rejects.toThrow("keine gültige Barkarte");
    expect(fetchMock).toHaveBeenCalledTimes(4);
    const [text, ...photos] = JSON.parse(fetchMock.mock.calls[3][1].body).messages[1].content;
    expect(text.text.match(/--- Seite \d ---\n\S+/g)).toEqual(["--- Seite 1 ---\nBier", "--- Seite 2 ---\nWein", "--- Seite 3 ---\nSekt", "--- Seite 4 ---\nKaffee"]);
    expect(photos).toEqual([
      { type: "text", text: "Bild von Seite 1:" }, { type: "image_url", image_url: "https://example.com/1.jpg" },
      { type: "text", text: "Bild von Seite 4:" }, { type: "image_url", image_url: "https://example.com/3.jpg" },
    ]);
  });

  it("rejects documents with more than twenty returned pages", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      pages: Array.from({ length: 21 }, (_, index) => ({ index, markdown: `Seite ${index + 1}` })),
    }), { status: 200 })));

    await expect(importBarCard([{ url: "https://example.com/large.pdf", mimeType: "application/pdf" }])).rejects.toThrow("höchstens 20 Seiten");
  });

  it("tells owners to enter drinks by hand when the Mistral account has no credit", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response('{"message":"No credits left"}', { status: 402 })));

    await expect(importBarCard([{ url: "https://example.com/card.pdf", mimeType: "application/pdf" }])).rejects.toThrow("von Hand");
    expect(log.mock.calls[0][0]).toContain("No credits left");
    log.mockRestore();
  });
});
