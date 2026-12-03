import { expect, test } from "bun:test";
import { LayoutChecker, V21_ANCHORS } from "../../src/forms/application-v21/layout-checker";
import { ParseError, type Page } from "../../src/pdf/pdf-loader";

const checker = new LayoutChecker(V21_ANCHORS);

function anchorPages(shiftY = 0): Page[] {
  const pages: Page[] = [];
  for (let i = 0; i < 4; i++) pages.push({ widgets: [], texts: [] });
  for (const anchor of V21_ANCHORS) {
    pages[anchor.page - 1].texts.push({ str: anchor.text, x: anchor.x, y: anchor.y + shiftY, width: 50, height: 10 });
  }
  return pages;
}

test("matching pages pass", () => {
  expect(() => checker.check(anchorPages())).not.toThrow();
});

test("shifted anchor throws", () => {
  expect(() => checker.check(anchorPages(5))).toThrow(ParseError);
});

test("3-page document throws", () => {
  expect(() => checker.check(anchorPages().slice(0, 3))).toThrow(ParseError);
});

test("no text layer throws", () => {
  const pages: Page[] = [];
  for (let i = 0; i < 4; i++) pages.push({ widgets: [], texts: [] });
  expect(() => checker.check(pages)).toThrow(ParseError);
});
