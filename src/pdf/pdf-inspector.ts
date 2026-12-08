import { getDocumentProxy, getResolvedPDFJS } from "unpdf";
import { ParseError } from "./pdf-loader";

export type InspectedPage = {
  number: number;
  text: string;
  hasImage: boolean;
  // True when the page has an image or its text cannot be trusted. These pages go to vision.
  needsVision: boolean;
};

const MIN_TEXT_LENGTH = 20;
const MAX_BAD_CHAR_RATIO = 0.05;
// A photo page has only a header and captions. Longer pages are real content that mentions photos.
const MAX_PHOTO_PAGE_TEXT_LENGTH = 600;

type RawTextItem = {
  str?: string;
  hasEOL?: boolean;
};

// Some PDFs use custom font encoding, so the extracted text is control characters, not words.
export function isReadableText(text: string): boolean {
  const letters = text.replace(/\s/g, "");
  if (letters.length < MIN_TEXT_LENGTH) return false;

  let badChars = 0;
  for (const char of letters) {
    const code = char.charCodeAt(0);
    if (code < 32 || code === 0xfffd) badChars++;
  }
  return badChars / letters.length <= MAX_BAD_CHAR_RATIO;
}

// Page numbers of the photo pages. A photo page has an image, little text and a photo caption.
// Later pages of a photo section often have no caption, so they count until a map or floor plan starts.
export function photoPages(pages: InspectedPage[]): number[] {
  const numbers: number[] = [];
  let previousWasPhoto = false;
  for (const page of pages) {
    const isShort = page.text.trim().length < MAX_PHOTO_PAGE_TEXT_LENGTH;
    const hasCaption = /photo|\bview of/i.test(page.text);
    const continuesSection: boolean = previousWasPhoto && !/map|floor\s?plan/i.test(page.text);
    const isPhoto: boolean = page.hasImage && isShort && (hasCaption || continuesSection);
    if (isPhoto) numbers.push(page.number);
    previousWasPhoto = isPhoto;
  }
  return numbers;
}

// Reads each page's text and tells if the page paints any image.
export class PdfInspector {
  async inspect(bytes: Uint8Array): Promise<InspectedPage[]> {
    let pdf;
    try {
      // PDF.js takes ownership of the buffer, so give it a copy.
      pdf = await getDocumentProxy(bytes.slice());
    } catch {
      throw new ParseError("PDF could not be opened");
    }

    try {
      const pdfjs = await getResolvedPDFJS();
      const imageOps = [pdfjs.OPS.paintImageXObject, pdfjs.OPS.paintInlineImageXObject, pdfjs.OPS.paintImageMaskXObject];

      const pages: InspectedPage[] = [];
      for (let number = 1; number <= pdf.numPages; number++) {
        const page = await pdf.getPage(number);
        const content = await page.getTextContent();
        const operatorList = await page.getOperatorList();

        let hasImage = false;
        for (const fn of operatorList.fnArray) {
          if (imageOps.includes(fn)) {
            hasImage = true;
            break;
          }
        }

        const text = this.joinText(content.items as RawTextItem[]);
        const needsVision = hasImage || !isReadableText(text);
        pages.push({ number, text, hasImage, needsVision });
      }
      return pages;
    } catch {
      throw new ParseError("PDF pages could not be read");
    } finally {
      await pdf.loadingTask.destroy();
    }
  }

  // New line where pdf.js says the line ends, otherwise the pieces are glued as they are.
  private joinText(items: RawTextItem[]): string {
    let text = "";
    for (const item of items) {
      if (!item.str) continue;
      text += item.str;
      if (item.hasEOL) text += "\n";
    }
    return text.trim();
  }
}
