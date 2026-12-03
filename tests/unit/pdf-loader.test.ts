import { expect, test } from "bun:test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { ParseError, PdfLoader } from "../../src/pdf/pdf-loader";

const loader = new PdfLoader();

test("reads one field and one line of text", async () => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([612, 792]);
  page.drawText("Hello form", { x: 50, y: 700, size: 12, font });
  const field = doc.getForm().createTextField("name");
  field.setText("Jane");
  field.addToPage(page, { x: 100, y: 600, width: 200, height: 20, font });

  const pages = await loader.load(await doc.save());
  expect(pages).toHaveLength(1);
  expect(pages[0].widgets).toHaveLength(1);
  const widget = pages[0].widgets[0];
  expect(widget.value).toBe("Jane");
  expect(widget.kind).toBe("text");
  expect(Math.abs(widget.rect[0] - 100)).toBeLessThanOrEqual(1);
  expect(Math.abs(widget.rect[3] - 620)).toBeLessThanOrEqual(1);
  const hello = pages[0].texts.find((t) => t.str === "Hello form");
  expect(hello?.x).toBeCloseTo(50);
  expect(hello?.y).toBeCloseTo(700);
});

test("corrupt bytes throw ParseError", async () => {
  const bytes = new TextEncoder().encode("%PDF-1.7 not really a pdf");
  expect(loader.load(bytes)).rejects.toBeInstanceOf(ParseError);
});
