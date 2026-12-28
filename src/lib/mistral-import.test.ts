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

    const proposal = await importBarCard("https://example.com/card.pdf", "application/pdf");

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

    await expect(importBarCard("https://example.com/card.jpg", "image/jpeg")).rejects.toThrow("keine gültige Barkarte");
    const { messages } = JSON.parse(fetchMock.mock.calls[1][1].body as string);
    expect(messages[1].content[1]).toEqual({ type: "image_url", image_url: "https://example.com/card.jpg" });
  });

  it("rejects documents with more than twenty returned pages", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      pages: Array.from({ length: 21 }, (_, index) => ({ index, markdown: `Seite ${index + 1}` })),
    }), { status: 200 })));

    await expect(importBarCard("https://example.com/large.pdf", "application/pdf")).rejects.toThrow("höchstens 20 Seiten");
  });

  it("tells owners to enter drinks by hand when the Mistral account has no credit", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response('{"message":"No credits left"}', { status: 402 })));

    await expect(importBarCard("https://example.com/card.pdf", "application/pdf")).rejects.toThrow("von Hand");
    expect(log.mock.calls[0][0]).toContain("No credits left");
    log.mockRestore();
  });
});
