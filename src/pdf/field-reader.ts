import type { FieldEntry } from "../forms/application-v21/field-map";
import type { FieldValues } from "../domain/fields";
import type { Page, PageText, PageWidget, Rect } from "./pdf-loader";

// How far a widget's rect may be from the map's rect and still count as the same box.
const WIDGET_TOLERANCE = 2;
// Typed text on a flattened form can sit a little outside the box.
const TEXT_PAD_X = 3;
const TEXT_PAD_Y = 4;
// Text items this close vertically are on the same line.
const SAME_LINE_TOLERANCE = 2;
// A gap wider than this between two text items on a line becomes a space.
const WORD_GAP = 1;

// Declaration marks on flattened forms.
const MARK_CHARACTERS = ["X", "x", "✔", "✓", "✗", "✘"];
// A glyph's visual middle sits about a third of the font size above its baseline.
const MARK_CENTRE_SHARE = 0.35;
// An X or tick reaches from its baseline to about cap height.
const MARK_TOP_SHARE = 0.72;
// A mark that overlaps exactly one row's box by at least this much belongs to that row,
// even when it sits low or high in the box (typed marks often rest on the box's edge).
const MIN_BOX_OVERLAP = 1;
// A mark belongs to a row only if it is within this share of the row pitch...
const MAX_ROW_DISTANCE_SHARE = 0.4;
// ...and at least this many points closer to it than to the next row.
const MIN_ROW_MARGIN = 3;
// Horizontal slack around a Yes or No checkbox column.
const COLUMN_PAD = 6;

type Declaration = { number: number; yes: FieldEntry; no: FieldEntry };

// Reads every field-map box from the pages: from form widgets when the PDF is fillable,
// otherwise from text placed on the page (a flattened form).
export class FieldReader {
  private fieldMap: FieldEntry[];
  private staticLabels: string[];
  private declarations: Declaration[];

  constructor(fieldMap: FieldEntry[], staticLabels: string[]) {
    this.fieldMap = fieldMap;
    this.staticLabels = staticLabels;
    this.declarations = this.findDeclarations();
  }

  read(pages: Page[]): FieldValues {
    if (this.hasWidgetValues(pages)) return this.readWidgets(pages);
    return this.readTexts(pages);
  }

  readWidgets(pages: Page[]): FieldValues {
    const values: FieldValues = {};
    for (const entry of this.fieldMap) {
      if (entry.kind !== "text") continue;
      const widget = this.findWidget(pages, entry);
      if (widget && typeof widget.value === "string" && widget.value.trim() !== "") {
        values[entry.key] = widget.value.trim();
      } else {
        values[entry.key] = null;
      }
    }

    for (const declaration of this.declarations) {
      const yes = this.findWidget(pages, declaration.yes)?.value === true;
      const no = this.findWidget(pages, declaration.no)?.value === true;
      values[`declaration${declaration.number}`] = this.toAnswer(yes, no);
    }
    return values;
  }

  readTexts(pages: Page[]): FieldValues {
    const values: FieldValues = {};
    for (const entry of this.fieldMap) {
      if (entry.kind !== "text") continue;
      const page = pages[entry.page - 1];
      const inside: PageText[] = [];
      for (const text of page?.texts || []) {
        if (this.isIgnored(text)) continue;
        if (this.isInsidePaddedRect(text, entry.rect)) inside.push(text);
      }
      const joined = this.joinTexts(inside);
      values[entry.key] = joined === "" ? null : joined;
    }

    if (this.declarations.length > 0) {
      const page = pages[this.declarations[0].yes.page - 1];
      if (page) {
        const answers = this.readMarks(page);
        for (const declaration of this.declarations) {
          values[`declaration${declaration.number}`] = answers[declaration.number];
        }
      }
    }
    return values;
  }

  private findDeclarations(): Declaration[] {
    const declarations: Declaration[] = [];
    for (const entry of this.fieldMap) {
      const match = entry.key.match(/^declaration(\d+)\.yes$/);
      if (!match) continue;
      const number = Number(match[1]);
      const no = this.fieldMap.find((other) => other.key === `declaration${number}.no`);
      if (no) declarations.push({ number, yes: entry, no });
    }
    return declarations;
  }

  private hasWidgetValues(pages: Page[]): boolean {
    for (const page of pages) {
      for (const widget of page.widgets) {
        if (widget.value === true) return true;
        if (typeof widget.value === "string" && widget.value.trim() !== "") return true;
      }
    }
    return false;
  }

  private findWidget(pages: Page[], entry: FieldEntry): PageWidget | null {
    const page = pages[entry.page - 1];
    if (!page) return null;
    for (const widget of page.widgets) {
      if (this.rectsMatch(widget.rect, entry.rect)) return widget;
    }
    return null;
  }

  private rectsMatch(a: Rect, b: Rect): boolean {
    for (let i = 0; i < 4; i++) {
      if (Math.abs(a[i] - b[i]) > WIDGET_TOLERANCE) return false;
    }
    return true;
  }

  private toAnswer(yes: boolean, no: boolean): string | null {
    if (yes && no) return "ambiguous";
    if (yes) return "yes";
    if (no) return "no";
    return null;
  }

  private isIgnored(text: PageText): boolean {
    const trimmed = text.str.trim();
    return this.staticLabels.includes(trimmed) || MARK_CHARACTERS.includes(trimmed);
  }

  private isInsidePaddedRect(text: PageText, rect: Rect): boolean {
    const insideX = text.x >= rect[0] - TEXT_PAD_X && text.x <= rect[2] + TEXT_PAD_X;
    const insideY = text.y >= rect[1] - TEXT_PAD_Y && text.y <= rect[3] + TEXT_PAD_Y;
    return insideX && insideY;
  }

  // Joins text items left to right, and lines top to bottom with a space.
  private joinTexts(texts: PageText[]): string {
    const sorted = [...texts].sort((a, b) => b.y - a.y || a.x - b.x);
    const lines: PageText[][] = [];
    for (const text of sorted) {
      const lastLine = lines[lines.length - 1];
      if (lastLine && Math.abs(lastLine[0].y - text.y) <= SAME_LINE_TOLERANCE) {
        lastLine.push(text);
      } else {
        lines.push([text]);
      }
    }

    const lineStrings: string[] = [];
    for (const line of lines) {
      lineStrings.push(this.joinLine(line));
    }
    return lineStrings.join(" ").replace(/\s+/g, " ").trim();
  }

  private joinLine(line: PageText[]): string {
    line.sort((a, b) => a.x - b.x);
    let lineString = "";
    for (let i = 0; i < line.length; i++) {
      if (i > 0) {
        const previous = line[i - 1];
        const gap = line[i].x - (previous.x + previous.width);
        if (gap > WORD_GAP) lineString += " ";
      }
      lineString += line[i].str;
    }
    return lineString.trim();
  }

  private readMarks(page: Page): Record<number, string | null> {
    const count = this.declarations.length;
    const rowCentres = this.declarations.map((d) => (d.yes.rect[1] + d.yes.rect[3]) / 2);
    const rowPitch = Math.abs(rowCentres[0] - rowCentres[count - 1]) / (count - 1);
    const yesMarks = new Array(count).fill(false);
    const noMarks = new Array(count).fill(false);
    const ambiguous = new Array(count).fill(false);

    for (const text of page.texts) {
      if (!MARK_CHARACTERS.includes(text.str.trim())) continue;
      const column = this.findColumn(text);
      if (!column) continue;

      // First: the box the mark actually touches, the way a person reads it.
      const touchedRow = this.findTouchedRow(text, column);
      if (touchedRow !== null) {
        if (column === "yes") yesMarks[touchedRow] = true;
        else noMarks[touchedRow] = true;
        continue;
      }

      // Otherwise (touching no box, or two): nearest row centre, and only when clearly nearest.
      const markY = text.y + text.height * MARK_CENTRE_SHARE;
      const distances = rowCentres.map((centre) => Math.abs(centre - markY));
      const nearest = this.indexOfSmallest(distances);
      const nearestDistance = distances[nearest];
      let secondDistance = Infinity;
      for (let i = 0; i < count; i++) {
        if (i !== nearest && distances[i] < secondDistance) secondDistance = distances[i];
      }

      // Ignore marks that are nowhere near the declaration rows.
      if (nearestDistance > rowPitch) continue;

      const closeEnough = nearestDistance <= MAX_ROW_DISTANCE_SHARE * rowPitch;
      const clearlyCloser = secondDistance - nearestDistance >= MIN_ROW_MARGIN;
      if (!closeEnough || !clearlyCloser) {
        ambiguous[nearest] = true;
      } else if (column === "yes") {
        yesMarks[nearest] = true;
      } else {
        noMarks[nearest] = true;
      }
    }

    const answers: Record<number, string | null> = {};
    for (let i = 0; i < count; i++) {
      const number = this.declarations[i].number;
      answers[number] = ambiguous[i] ? "ambiguous" : this.toAnswer(yesMarks[i], noMarks[i]);
    }
    return answers;
  }

  // The row whose box (in the mark's column) the mark's glyph overlaps, when that is exactly one box
  // and the overlap is more than a graze. Null when it touches no box or more than one.
  private findTouchedRow(text: PageText, column: "yes" | "no"): number | null {
    const markBottom = text.y;
    const markTop = text.y + text.height * MARK_TOP_SHARE;
    let touched: number | null = null;
    let touchedCount = 0;

    for (let i = 0; i < this.declarations.length; i++) {
      const rect = this.declarations[i][column].rect;
      const overlap = Math.min(markTop, rect[3]) - Math.max(markBottom, rect[1]);
      if (overlap <= 0) continue;
      touchedCount++;
      if (overlap >= MIN_BOX_OVERLAP) touched = i;
    }
    return touchedCount === 1 ? touched : null;
  }

  private findColumn(text: PageText): "yes" | "no" | null {
    const markX = text.x + text.width / 2;
    const yesRect = this.declarations[0].yes.rect;
    const noRect = this.declarations[0].no.rect;
    if (markX >= yesRect[0] - COLUMN_PAD && markX <= yesRect[2] + COLUMN_PAD) return "yes";
    if (markX >= noRect[0] - COLUMN_PAD && markX <= noRect[2] + COLUMN_PAD) return "no";
    return null;
  }

  private indexOfSmallest(numbers: number[]): number {
    let smallest = 0;
    for (let i = 1; i < numbers.length; i++) {
      if (numbers[i] < numbers[smallest]) smallest = i;
    }
    return smallest;
  }
}
