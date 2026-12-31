/** Longest text of a TWINT code. The codes of TWINT and its partners are links or short texts. */
export const MAX_TWINT_CODE_LENGTH = 1000;

/** Longest side in pixels at which a photo is searched. Large photos also show small codes, small ones are less noisy. */
const SEARCH_SIZES = [2400, 1000];

/**
 * Reads the QR codes in a picture. The picture stays on the device.
 *
 * TWINT hands out sheets that show the same code many times, so equal codes count once.
 *
 * @returns The texts in the codes. Empty if there is no readable code.
 * @throws If the browser cannot open the file as a picture.
 */
export async function readQrCodes(file: Blob): Promise<string[]> {
  const [{ prepareZXingModule, readBarcodes }, picture] = await Promise.all([import("zxing-wasm/reader"), createImageBitmap(file)]);
  // The library would otherwise load this file from a public CDN.
  prepareZXingModule({ overrides: { locateFile: () => new URL("zxing-wasm/reader/zxing_reader.wasm", import.meta.url).href } });
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return [];
    const longest = Math.max(picture.width, picture.height);
    for (const size of new Set(SEARCH_SIZES.map((limit) => Math.min(limit, longest)))) {
      canvas.width = Math.max(1, Math.round((picture.width * size) / longest));
      canvas.height = Math.max(1, Math.round((picture.height * size) / longest));
      // Transparent pictures would otherwise turn black.
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(picture, 0, 0, canvas.width, canvas.height);
      const codes = await readBarcodes(context.getImageData(0, 0, canvas.width, canvas.height), { formats: ["QRCode"], tryHarder: true });
      const texts = new Set(codes.map((code) => code.text).filter((text) => text.trim()));
      if (texts.size) return [...texts];
    }
    return [];
  } finally {
    picture.close();
  }
}
