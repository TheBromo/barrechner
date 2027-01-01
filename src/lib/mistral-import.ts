import "server-only";
import { ServiceError } from "./errors";
import { logError } from "./log";
import { MAX_IMPORT_PAGES, type ImportFile, type ImportProposal, validateImportProposal } from "./bar-import";

const MISTRAL_API = "https://api.mistral.ai/v1";
const MAX_OCR_CONTEXT_CHARS = 160_000;

type OcrPage = {
  index?: number;
  markdown?: string;
  blocks?: Array<{
    type?: string;
    content?: string;
    confidence_scores?: unknown;
    top_left_x?: number;
    top_left_y?: number;
    bottom_right_x?: number;
    bottom_right_y?: number;
  }>;
  confidence_scores?: unknown;
};

const IMPORT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["categories", "warnings"],
  properties: {
    categories: {
      type: "array",
      minItems: 1,
      maxItems: 30,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "emoji", "items"],
        properties: {
          name: { type: "string" },
          emoji: { type: "string" },
          items: {
            type: "array",
            minItems: 1,
            maxItems: 100,
            items: {
              type: "object",
              additionalProperties: false,
              required: ["name", "note", "variants"],
              properties: {
                name: { type: "string" },
                note: { type: "string" },
                variants: {
                  type: "array",
                  minItems: 1,
                  maxItems: 20,
                  items: {
                    type: "object",
                    additionalProperties: false,
                    required: ["label", "priceChf", "uncertain", "uncertaintyReason"],
                    properties: {
                      label: { type: "string" },
                      priceChf: { anyOf: [{ type: "number" }, { type: "null" }] },
                      uncertain: { type: "boolean" },
                      uncertaintyReason: { type: "string" },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    warnings: {
      type: "array",
      maxItems: 100,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["path", "message"],
        properties: { path: { type: "string" }, message: { type: "string" } },
      },
    },
  },
} as const;

function apiKey(): string {
  const value = process.env.MISTRAL_API_KEY;
  if (!value) {
    logError("mistral.config", new ServiceError("MISTRAL_API_KEY fehlt."));
    throw new Error("Mistral OCR ist nicht konfiguriert.");
  }
  return value;
}

async function mistralFetch(path: string, body: unknown, timeoutMs: number): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${MISTRAL_API}${path}`, {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey()}`, "content-type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      logError("mistral.timeout", new ServiceError("Mistral hat nicht rechtzeitig geantwortet."), { path });
      throw new Error("Mistral hat zu lange für die Erkennung gebraucht. Bitte versuche es erneut.");
    }
    logError("mistral.unreachable", new ServiceError("Mistral ist nicht erreichbar."), { path });
    throw new Error("Mistral ist momentan nicht erreichbar. Bitte versuche es später erneut.");
  }
  if (!response.ok) {
    logError("mistral.request", new ServiceError((await response.text().catch(() => "")).slice(0, 500)), { path, status: response.status });
    // No credit left or spending limit reached: only the operator can fix this.
    if (response.status === 402) throw new Error("Der Barkarten-Import ist zurzeit nicht verfügbar. Du kannst die Getränke von Hand eintragen.");
    if (response.status === 429) throw new Error("Mistral ist momentan ausgelastet. Bitte versuche es später erneut.");
    throw new Error(`Mistral-Anfrage fehlgeschlagen (${response.status}).`);
  }
  return response.json();
}

function ocrContext(pages: OcrPage[]): string {
  const context = pages.map((page, index) => {
    const structure = (page.blocks ?? []).slice(0, 500).map((block) => ({
      type: block.type,
      content: block.content,
      // Menus often print names and prices in separate columns; only the position tells which belong together.
      box: [block.top_left_x, block.top_left_y, block.bottom_right_x, block.bottom_right_y],
      confidence: block.confidence_scores,
    }));
    return [
      `--- Seite ${index + 1} ---`,
      page.markdown ?? "",
      `Struktur und Konfidenz: ${JSON.stringify({ page: page.confidence_scores, blocks: structure })}`,
    ].join("\n");
  }).join("\n\n");
  if (context.length > MAX_OCR_CONTEXT_CHARS) throw new Error("Die Barkarte enthält zu viel Text für einen einzelnen Import.");
  return context;
}

/** Recognises the text of one file. Mistral accepts only one document per request. */
async function readPages({ url, mimeType }: ImportFile): Promise<OcrPage[]> {
  const document = mimeType === "application/pdf"
    ? { type: "document_url", document_url: url }
    : { type: "image_url", image_url: url };
  const ocrResponse = await mistralFetch("/ocr", {
    model: "mistral-ocr-latest",
    document,
    // Zero-based and inclusive: one page more than the limit, so oversized documents are detected.
    pages: `0-${MAX_IMPORT_PAGES}`,
    include_blocks: true,
    confidence_scores_granularity: "block",
    table_format: "markdown",
  }, 65_000) as { pages?: OcrPage[] };
  return Array.isArray(ocrResponse.pages) ? ocrResponse.pages : [];
}

/**
 * Reads the drinks and prices of one menu.
 *
 * @param files - The files of the menu in page order, for example one photo per page.
 */
export async function importBarCard(files: ImportFile[]): Promise<ImportProposal> {
  const pagesByFile = await Promise.all(files.map(readPages));
  const pages = pagesByFile.flat();
  if (pages.length === 0) throw new Error("Mistral OCR konnte keinen Inhalt erkennen.");
  if (pages.length > MAX_IMPORT_PAGES) throw new Error(`Die Barkarte darf höchstens ${MAX_IMPORT_PAGES} Seiten enthalten.`);
  // Chat models only accept images; a PDF relies on the block positions. A photo without text has no page to refer to.
  const photos = files.flatMap(({ url, mimeType }, index) => {
    if (mimeType === "application/pdf" || !pagesByFile[index].length) return [];
    return [{ page: pagesByFile.slice(0, index).flat().length + 1, url }];
  });

  const chatResponse = await mistralFetch("/chat/completions", {
    model: "mistral-5-flash",
    // This model always reasons, and at "high" unless told otherwise. Reasoning counts towards max_tokens.
    // It rejects a custom `temperature` with 400.
    reasoning_effort: "low",
    max_tokens: 32_000,
    response_format: { type: "json_schema", json_schema: { name: "bar_card_import", strict: true, schema: IMPORT_SCHEMA } },
    messages: [
      {
        role: "system",
        content: [
          "Du extrahierst Barkarten in strukturiertes JSON.",
          "Du erhältst den erkannten Text mit der Position jedes Blocks als box=[links, oben, rechts, unten] in Pixeln und bei Fotos zusätzlich das Bild.",
          "Ordne Preise und Grössen den Getränken nach ihrer Lage auf der Karte zu: was auf derselben Höhe steht, gehört zusammen, auch wenn der Text es getrennt aufführt. Wenn ein Bild vorliegt, ist es massgebend.",
          "Alle Seiten gehören zur selben Karte und stehen in ihrer Reihenfolge. Die Positionen gelten nur innerhalb einer Seite. Geht eine Kategorie auf der nächsten Seite weiter, führe sie als eine Kategorie. Zeigen zwei Fotos denselben Ausschnitt der Karte, nimm jedes Getränk nur einmal auf.",
          "Bewahre ausdrücklich gedruckte Kategorien und deren Reihenfolge. Gruppiere nur ungeordnete oder unklare Positionen sinnvoll.",
          "Erfinde keine Getränke, Grössen oder Preise. Eine gedruckte Zahl ist in CHF.",
          "Wenn eine Preis- oder Grössenzuordnung auch nach der Lage auf der Karte plausibel, aber nicht sicher ist, gib den besten Wert aus, setze uncertain=true und erkläre ihn kurz auf Deutsch.",
          "Wenn es keinen vertretbaren Preis gibt, verwende priceChf=null und uncertain=true.",
          "Wenn keine Grösse angegeben ist, verwende label='Standard'.",
          "Schlage pro Kategorie genau ein passendes einzelnes Emoji vor.",
          "Nutze warnings nur für Probleme, die bei keiner Variante stehen. Hinweise liest der Barbetreiber: schreibe kurz, was zu prüfen ist, ohne Begriffe wie OCR.",
          "Nutze notes nur für echte Zusatzangaben aus der Karte. Gib gültiges JSON gemäss Schema zurück.",
        ].join(" "),
      },
      {
        role: "user",
        content: [
          { type: "text", text: ocrContext(pages) },
          ...photos.flatMap(({ page, url }) => [{ type: "text", text: `Bild von Seite ${page}:` }, { type: "image_url", image_url: url }]),
        ],
      },
    ],
  }, 200_000) as { choices?: Array<{ message?: { content?: string | Array<{ type?: string; text?: string }> } }> };

  const content = chatResponse.choices?.[0]?.message?.content;
  const jsonText = typeof content === "string"
    ? content
    : Array.isArray(content) ? content.map((chunk) => chunk.text ?? "").join("") : "";
  if (!jsonText || jsonText.length > 1_000_000) throw new Error("Mistral hat keine gültige Barkarte zurückgegeben.");
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error("Mistral hat ein ungültiges Barkarten-Format zurückgegeben.");
  }
  return validateImportProposal(parsed);
}
