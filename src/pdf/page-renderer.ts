import { renderPageAsImage } from "unpdf";

// 1.5x of 72 dpi is sharp enough to read small print and keeps the images small.
const RENDER_SCALE = 1.5;

// Draws the wanted pages (1-based numbers) as PNG images, in the same order.
export async function renderPages(bytes: Uint8Array, pageNumbers: number[]): Promise<Uint8Array[]> {
  const images: Uint8Array[] = [];
  for (const number of pageNumbers) {
    // PDF.js takes ownership of the buffer, so give it a copy.
    const image = await renderPageAsImage(bytes.slice(), number, {
      canvasImport: () => import("@napi-rs/canvas"),
      scale: RENDER_SCALE,
    });
    images.push(image);
  }
  return images;
}
