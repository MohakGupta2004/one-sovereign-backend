import { expect, test } from "bun:test";
import { renderPages } from "../../src/pdf/page-renderer";
import { isReadableText, PdfInspector } from "../../src/pdf/pdf-inspector";
import { makeSimplePdf } from "../helpers/make-simple-pdf";

const FIRST = "first page with enough readable text";
const SECOND = "second page with enough readable text";

test("inspector returns text and image flag per page", async () => {
  const bytes = await makeSimplePdf([FIRST, SECOND], [2]);
  const pages = await new PdfInspector().inspect(bytes);
  expect(pages).toHaveLength(2);
  expect(pages[0]).toEqual({ number: 1, text: FIRST, hasImage: false, needsVision: false });
  expect(pages[1].text).toBe(SECOND);
  expect(pages[1].hasImage).toBe(true);
  expect(pages[1].needsVision).toBe(true);
});

test("inspector throws on corrupt bytes", async () => {
  const bytes = new TextEncoder().encode("%PDF-1.7 garbage");
  expect(new PdfInspector().inspect(bytes)).rejects.toThrow();
});

test("renderPages returns one PNG per wanted page", async () => {
  const bytes = await makeSimplePdf([FIRST, SECOND, "third page with enough readable text"]);
  const images = await renderPages(bytes, [1, 3]);
  expect(images).toHaveLength(2);
  const pngSignature = [0x89, 0x50, 0x4e, 0x47];
  expect(Array.from(images[0].subarray(0, 4))).toEqual(pngSignature);
});

test("short or empty page text counts as unreadable", async () => {
  expect(isReadableText("")).toBe(false);
  expect(isReadableText("page 1")).toBe(false);
  const bytes = await makeSimplePdf(["tiny"]);
  const pages = await new PdfInspector().inspect(bytes);
  expect(pages[0].hasImage).toBe(false);
  expect(pages[0].needsVision).toBe(true);
});

test("garbled text with control characters is unreadable, normal text is not", () => {
  const garbled = "\u0000\u0002\u0003\u0004\u0005\u0006\u0007\b ABC \u0002\u0003 \u0007\u0005\u0003\u000e\u000f\u0010\u0011\u0012";
  expect(isReadableText(garbled)).toBe(false);
  expect(isReadableText("Equifax credit report for Jane Roe, score 742, dated 2024-01-02.\nSecond line.")).toBe(true);
});
