import { PDFDocument, StandardFonts } from "pdf-lib";

// 1x1 red PNG.
const PNG_BASE64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";

// One page per text. Pages listed in imagePageNumbers (1-based) also get an embedded PNG.
export async function makeSimplePdf(texts: string[], imagePageNumbers: number[] = []): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const png = await doc.embedPng(Buffer.from(PNG_BASE64, "base64"));
  for (let i = 0; i < texts.length; i++) {
    const page = doc.addPage([300, 300]);
    page.drawText(texts[i], { x: 20, y: 200, size: 12, font });
    if (imagePageNumbers.includes(i + 1)) {
      page.drawImage(png, { x: 20, y: 20, width: 50, height: 50 });
    }
  }
  return doc.save();
}
