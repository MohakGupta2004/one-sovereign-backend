import { getDocumentProxy } from "unpdf";

export class ParseError extends Error {}

export type Rect = [number, number, number, number];

export type PageWidget = {
  rect: Rect;
  value: string | boolean;
  kind: "text" | "checkbox";
};

export type PageText = {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type Page = { widgets: PageWidget[]; texts: PageText[] };

type RawAnnotation = {
  subtype?: string;
  rect?: number[];
  fieldValue?: unknown;
  checkBox?: boolean;
};

type RawTextItem = {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
};

// Turns PDF bytes into simple page data. The only class that touches PDF.js (through unpdf).
export class PdfLoader {
  async load(bytes: Uint8Array): Promise<Page[]> {
    let pdf;
    try {
      // PDF.js takes ownership of the buffer, so give it a copy.
      pdf = await getDocumentProxy(bytes.slice());
    } catch {
      throw new ParseError("PDF could not be opened");
    }

    try {
      const pages: Page[] = [];
      for (let number = 1; number <= pdf.numPages; number++) {
        const page = await pdf.getPage(number);
        const annotations = (await page.getAnnotations()) as RawAnnotation[];
        const content = await page.getTextContent();
        pages.push({
          widgets: this.toWidgets(annotations),
          texts: this.toTexts(content.items as RawTextItem[]),
        });
      }
      return pages;
    } catch {
      throw new ParseError("PDF pages could not be read");
    } finally {
      await pdf.loadingTask.destroy();
    }
  }

  private toWidgets(annotations: RawAnnotation[]): PageWidget[] {
    const widgets: PageWidget[] = [];
    for (const annotation of annotations) {
      if (annotation.subtype !== "Widget" || !annotation.rect) continue;
      const rect = annotation.rect as Rect;
      const value = annotation.fieldValue;

      if (annotation.checkBox) {
        const ticked = typeof value === "string" && value !== "" && value !== "Off";
        widgets.push({ rect, value: ticked, kind: "checkbox" });
      } else {
        widgets.push({ rect, value: typeof value === "string" ? value : "", kind: "text" });
      }
    }
    return widgets;
  }

  private toTexts(items: RawTextItem[]): PageText[] {
    const texts: PageText[] = [];
    for (const item of items) {
      if (!item.str || item.str.trim() === "" || !item.transform) continue;
      texts.push({
        str: item.str,
        x: item.transform[4],
        y: item.transform[5],
        width: item.width || 0,
        height: item.height || 0,
      });
    }
    return texts;
  }
}
