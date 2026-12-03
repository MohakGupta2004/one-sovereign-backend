import { expect, test } from "bun:test";
import type { FieldEntry } from "../../src/forms/application-v21/field-map";
import { FieldReader } from "../../src/pdf/field-reader";
import type { Page, PageText } from "../../src/pdf/pdf-loader";

const BOX: FieldEntry = { key: "name", page: 1, rect: [100, 600, 300, 615], kind: "text" };

// Declaration rows 13.4 pt apart, like V2.1.
const DECLARATIONS: FieldEntry[] = [];
for (let n = 1; n <= 3; n++) {
  const bottom = 400 - (n - 1) * 13.4;
  DECLARATIONS.push({ key: `declaration${n}.yes`, page: 1, rect: [425, bottom, 438, bottom + 8.6], kind: "checkbox" });
  DECLARATIONS.push({ key: `declaration${n}.no`, page: 1, rect: [503, bottom, 516, bottom + 8.6], kind: "checkbox" });
}

function text(str: string, x: number, y: number, width = 20): PageText {
  return { str, x, y, width, height: 9 };
}

function textPage(texts: PageText[]): Page[] {
  return [{ widgets: [], texts }];
}

// A mark whose visual centre sits `offset` pt from row n's centre.
function mark(column: "yes" | "no", n: number, offset = 0, str = "X"): PageText {
  const centre = 400 - (n - 1) * 13.4 + 4.3 + offset;
  const x = column === "yes" ? 429 : 507;
  return { str, x, y: centre - 9 * 0.35, width: 5, height: 9 };
}

test("value inside box", () => {
  expect(new FieldReader([BOX], []).readTexts(textPage([text("Jane", 102, 603)]))).toEqual({ name: "Jane" });
});

test("value 3 pt below box", () => {
  expect(new FieldReader([BOX], []).readTexts(textPage([text("Jane", 102, 597)]))).toEqual({ name: "Jane" });
});

test("static label inside box is ignored", () => {
  expect(new FieldReader([BOX], ["Province:"]).readTexts(textPage([text("Province:", 299, 603)]))).toEqual({ name: null });
});

test("two lines are joined, words split by gaps", () => {
  const texts = [text("Doe", 130, 612, 20), text("Jane", 102, 612, 22), text("Smith", 102, 602)];
  expect(new FieldReader([BOX], []).readTexts(textPage(texts))).toEqual({ name: "Jane Doe Smith" });
});

test("widget source chosen when any widget has a value", () => {
  const pages: Page[] = [{ widgets: [{ rect: [100.5, 600, 300, 615], value: "From widget", kind: "text" }], texts: [text("From text", 102, 603)] }];
  expect(new FieldReader([BOX], []).read(pages)).toEqual({ name: "From widget" });
});

test("widget checkboxes give answers", () => {
  const pages: Page[] = [{
    widgets: [
      { rect: DECLARATIONS[0].rect, value: true, kind: "checkbox" },
      { rect: DECLARATIONS[3].rect, value: true, kind: "checkbox" },
      { rect: DECLARATIONS[4].rect, value: true, kind: "checkbox" },
      { rect: DECLARATIONS[5].rect, value: true, kind: "checkbox" },
    ],
    texts: [],
  }];
  expect(new FieldReader(DECLARATIONS, []).read(pages)).toEqual({ declaration1: "yes", declaration2: "no", declaration3: "ambiguous" });
});

test("mark on row", () => {
  const values = new FieldReader(DECLARATIONS, []).readTexts(textPage([mark("no", 1), mark("yes", 2, 2, "✔")]));
  expect(values).toEqual({ declaration1: "no", declaration2: "yes", declaration3: null });
});

test("mark about 7 pt off, between rows, is ambiguous", () => {
  const values = new FieldReader(DECLARATIONS, []).readTexts(textPage([mark("no", 1, -7)]));
  // Nearest row is row 2, but not clearly, so neither row takes the answer.
  expect(values.declaration1).toBe(null);
  expect(values.declaration2).toBe("ambiguous");
});

test("mark resting on the bottom edge of its box counts for that row", () => {
  // Like real flattened forms: the X's baseline sits below row 2's box, its top inside it (about 2 pt),
  // and it touches no other box. Its centre is 5.6 pt off row 2, too far for the centre rule alone.
  const edge: PageText = { str: "X", x: 507, y: 386.6 - 4.5, width: 5, height: 9 };
  const values = new FieldReader(DECLARATIONS, []).readTexts(textPage([edge]));
  expect(values).toEqual({ declaration1: null, declaration2: "no", declaration3: null });
});

test("mark touching two boxes falls back to the nearest-row rule", () => {
  // Centred in the gap between rows 1 and 2, the glyph overlaps both boxes.
  const between: PageText = { str: "X", x: 507, y: 397.6 - 9 * 0.35, width: 5, height: 9 };
  const values = new FieldReader(DECLARATIONS, []).readTexts(textPage([between]));
  expect(values.declaration1).toBe("ambiguous");
  expect(values.declaration2).toBe(null);
});

test("marks in both columns are ambiguous", () => {
  const values = new FieldReader(DECLARATIONS, []).readTexts(textPage([mark("no", 1), mark("yes", 1)]));
  expect(values.declaration1).toBe("ambiguous");
});

test("no mark is unanswered", () => {
  expect(new FieldReader(DECLARATIONS, []).readTexts(textPage([])).declaration1).toBe(null);
});
