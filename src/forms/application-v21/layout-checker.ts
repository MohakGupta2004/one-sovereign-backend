import { ParseError, type Page } from "../../pdf/pdf-loader";

const PAGE_COUNT = 4;
const ANCHOR_TOLERANCE = 2;

export type Anchor = { page: number; text: string; x: number; y: number };

// Section labels recorded from V2.1 samples (text baseline positions).
export const V21_ANCHORS: Anchor[] = [
  { page: 1, text: "PERSONAL INFORMATION", x: 36, y: 678.8 },
  { page: 2, text: "ASSETS", x: 36, y: 678.8 },
  { page: 2, text: "COMPANIES OWNED", x: 36, y: 310.8 },
  { page: 3, text: "LIABILITIES", x: 36, y: 561.2 },
  { page: 3, text: "DECLARATIONS", x: 36, y: 412.5 },
];

// Confirms the pages are a V2.1 form by finding its section labels at their known positions.
export class LayoutChecker {
  private anchors: Anchor[];

  constructor(anchors: Anchor[]) {
    this.anchors = anchors;
  }

  check(pages: Page[]): void {
    if (pages.length !== PAGE_COUNT) throw new ParseError("Not a V2.1 application: wrong page count");
    for (const anchor of this.anchors) {
      if (!this.hasAnchor(pages[anchor.page - 1], anchor)) {
        throw new ParseError("Not a V2.1 application: section labels not found");
      }
    }
  }

  private hasAnchor(page: Page, anchor: Anchor): boolean {
    for (const text of page.texts) {
      if (text.str.trim() !== anchor.text) continue;
      const closeX = Math.abs(text.x - anchor.x) <= ANCHOR_TOLERANCE;
      const closeY = Math.abs(text.y - anchor.y) <= ANCHOR_TOLERANCE;
      if (closeX && closeY) return true;
    }
    return false;
  }
}
