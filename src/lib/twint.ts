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

/** Start of TWINT's own payment links. TWINT documents `amount` as an optional part of them. */
const PAYMENT_LINK = /^https:\/\/go\.twint\.ch\/1\/e\/tw\?tw=acq\.[^&#\s]+(?:&[^#\s]*)?$/;

/** Tells whether the total of an order can be added to a TWINT code. Other codes only work unchanged. */
export function takesAmount(code: string): boolean {
  return PAYMENT_LINK.test(code);
}

/**
 * Adds an amount to a TWINT code. The rest of the code stays exactly as it was read.
 *
 * @param code - A code for which {@link takesAmount} is `true`.
 * @param total - Amount in Rappen.
 */
export function codeWithAmount(code: string, total: number): string {
  return `${code.replace(/&amount=[^&]*/g, "")}&amount=${(total / 100).toFixed(2)}`;
}
