/** Longest text of a TWINT code. The codes of TWINT and its partners are links or short texts. */
export const MAX_TWINT_CODE_LENGTH = 1000;

/** Longest side in pixels at which a photo is searched. Codes are found more reliably in some sizes than in others. */
const SEARCH_SIZES = [1000, 1800, 600];

/**
 * Reads the QR code in a picture. The picture stays on the device.
 *
 * @returns The text in the code, or `null` if there is no readable code.
 * @throws If the browser cannot open the file as a picture.
 */
export async function readQrCode(file: Blob): Promise<string | null> {
  const [{ default: jsQR }, picture] = await Promise.all([import("jsqr"), createImageBitmap(file)]);
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return null;
    const longest = Math.max(picture.width, picture.height);
    for (const size of new Set(SEARCH_SIZES.map((limit) => Math.min(limit, longest)))) {
      canvas.width = Math.max(1, Math.round((picture.width * size) / longest));
      canvas.height = Math.max(1, Math.round((picture.height * size) / longest));
      // Transparent pictures would otherwise turn black.
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(picture, 0, 0, canvas.width, canvas.height);
      const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
      const text = jsQR(data, width, height)?.data;
      if (text?.trim()) return text;
    }
    return null;
  } finally {
    picture.close();
  }
}

/** Provider of a payment link that takes an amount. */
export type LinkProvider = "twint" | "raisenow" | "payrexx";

/** Finds out who made a payment link. Returns `null` for all other codes, which only work unchanged. */
export function linkProvider(code: string): LinkProvider | null {
  if (!code.startsWith("https://") || /\s/.test(code) || !URL.canParse(code)) return null;
  const { hostname, port, username, password, pathname, searchParams, hash } = new URL(code);
  if (port || username || password || hash) return null;
  if (hostname === "go.twint.ch" && pathname === "/1/e/tw" && /^acq\../.test(searchParams.get("tw") ?? "")) return "twint";
  if (hostname === "pay.raisenow.io" && /^\/[a-z0-9]+\/?$/i.test(pathname)) return "raisenow";
  if (/^[a-z0-9-]+\.payrexx\.com$/.test(hostname) && /\/vpos\/?$/.test(pathname)) return "payrexx";
  return null;
}

/**
 * Checks a payment link that the owner typed or pasted.
 *
 * @param input - The link. `https://` may be missing.
 * @returns The complete link, or `null` if no amount can be added to it.
 */
export function parsePaymentLink(input: string): string | null {
  const text = input.trim();
  const link = /^https?:/i.test(text) ? text : `https://${text}`;
  return link.length <= MAX_TWINT_CODE_LENGTH && linkProvider(link) ? link : null;
}

/** Name and value of the parameters that set the amount, as each provider documents them. */
const AMOUNT_PARAMETERS: Record<LinkProvider, (amount: string) => Record<string, string>> = {
  twint: (amount) => ({ amount }),
  // `custom` keeps the guest from choosing another amount.
  raisenow: (amount) => ({ "amount.values": amount, "amount.custom": "false" }),
  payrexx: (amount) => ({ amount, currency: "CHF" }),
};

/**
 * Adds an amount to a payment link. An amount that is already there is replaced, and the rest stays
 * exactly as it was. Codes that are not payment links are returned unchanged.
 *
 * @param total - Amount in Rappen.
 */
export function codeWithAmount(code: string, total: number): string {
  const provider = linkProvider(code);
  if (!provider) return code;
  const parameters = AMOUNT_PARAMETERS[provider]((total / 100).toFixed(2));
  const start = code.indexOf("?");
  const address = start < 0 ? code : code.slice(0, start);
  const search = start < 0 ? "" : code.slice(start + 1);
  // Not rebuilt with URLSearchParams, because that could write the code of the merchant differently.
  const kept = search.split("&").filter((part) => {
    const name = part.split("=")[0];
    return part && !(name in parameters) && name !== "amount.default";
  });
  return `${address}?${[...kept, ...Object.entries(parameters).map(([name, value]) => `${name}=${value}`)].join("&")}`;
}
