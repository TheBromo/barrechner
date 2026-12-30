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

/** Provider of a payment link. TWINT's own links are left out, because TWINT does not intend them for sales on site. */
type LinkProvider = "raisenow" | "payrexx";

function linkProvider(url: URL): LinkProvider | null {
  if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
  if (url.hostname === "pay.raisenow.io" && /^\/[a-z0-9]+\/?$/i.test(url.pathname)) return "raisenow";
  if (/^[a-z0-9-]+\.payrexx\.com$/.test(url.hostname) && /\/vpos\/?$/.test(url.pathname)) return "payrexx";
  return null;
}

/**
 * Checks the payment link of a bar.
 *
 * @param input - What the owner typed. `https://` may be missing.
 * @returns The complete link, or `null` if no amount can be added to it.
 */
export function parsePaymentLink(input: string): string | null {
  const text = input.trim();
  if (!text || text.length > MAX_TWINT_CODE_LENGTH) return null;
  const address = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  if (!URL.canParse(address)) return null;
  const url = new URL(address);
  return linkProvider(url) ? url.href : null;
}

/**
 * Adds the amount of an order to a payment link, in the way its provider documents it.
 *
 * @param link - A link from {@link parsePaymentLink}.
 * @param total - Amount in Rappen.
 */
export function paymentLinkWithAmount(link: string, total: number): string {
  const url = new URL(link);
  const amount = (total / 100).toFixed(2);
  if (linkProvider(url) === "raisenow") {
    url.searchParams.delete("amount.default");
    url.searchParams.set("amount.values", amount);
    // The guest cannot choose another amount.
    url.searchParams.set("amount.custom", "false");
  } else {
    url.searchParams.set("amount", amount);
    url.searchParams.set("currency", "CHF");
  }
  return url.href;
}
