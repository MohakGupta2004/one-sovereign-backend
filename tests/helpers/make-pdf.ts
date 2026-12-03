import { PDFDocument, StandardFonts } from "pdf-lib";
import { V21_ANCHORS } from "../../src/forms/application-v21/layout-checker";
import { FIELD_MAP } from "../../src/forms/application-v21/field-map";

export type Answer = "yes" | "no";

export type SyntheticApplication = {
  values: Record<string, string>;
  declarations: Record<number, Answer>;
};

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const FONT_SIZE = 9;

// John Doe, matching the spec's example.
export const JOHN_DOE: SyntheticApplication = {
  values: {
    "applicant1.name": "John Doe",
    "applicant1.dob": "1980-05-14",
    "applicant1.employer": "ABC Ltd",
    "applicant1.income": "95,000",
    "company1.name": "1234567 BC Ltd",
    "company1.value": "$250,000",
    "property1.address": "456 Oak Ave",
    "property1.city": "Surrey",
    "property1.province": "BC",
    "property1.value": "$1,200,000.00",
    "property1.mortgage1": "600,000",
    savings1: "20,000",
    rrsp1: "50,000",
    "vehicle1.value": "58,000",
    personal_loan1: "10,000",
    credit_card1: "8,000",
  },
  declarations: { 1: "no", 2: "yes", 3: "no", 4: "no", 5: "no", 6: "yes", 7: "yes", 8: "no" },
};

function findEntry(key: string) {
  const entry = FIELD_MAP.find((e) => e.key === key);
  if (!entry) throw new Error(`No field map entry for ${key}`);
  return entry;
}

function rowCentreY(number: number): number {
  const rect = findEntry(`declaration${number}.yes`).rect;
  return (rect[1] + rect[3]) / 2;
}

// Builds a 4-page PDF with the V2.1 anchor labels and the given values.
// "fillable" stores values in form fields; "flattened" draws them as text.
export async function makeApplicationPdf(
  application: SyntheticApplication,
  mode: "fillable" | "flattened",
  markOffsetY: Record<number, number> = {},
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = [];
  for (let i = 0; i < 4; i++) pages.push(doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]));

  for (const anchor of V21_ANCHORS) {
    pages[anchor.page - 1].drawText(anchor.text, { x: anchor.x, y: anchor.y, size: 10, font });
  }

  const form = doc.getForm();
  for (const key of Object.keys(application.values)) {
    const entry = findEntry(key);
    const page = pages[entry.page - 1];
    const [x1, y1, x2, y2] = entry.rect;
    if (mode === "fillable") {
      const field = form.createTextField(key);
      field.setText(application.values[key]);
      field.addToPage(page, { x: x1, y: y1, width: x2 - x1, height: y2 - y1, font });
    } else {
      page.drawText(application.values[key], { x: x1 + 2, y: y1 + 3, size: FONT_SIZE, font });
    }
  }

  for (const numberText of Object.keys(application.declarations)) {
    const number = Number(numberText);
    const answer = application.declarations[number];
    const entry = findEntry(`declaration${number}.${answer}`);
    const page = pages[entry.page - 1];
    const [x1, y1, x2, y2] = entry.rect;
    if (mode === "fillable") {
      const box = form.createCheckBox(`declaration${number}.${answer}`);
      box.addToPage(page, { x: x1, y: y1, width: x2 - x1, height: y2 - y1 });
      box.check();
    } else {
      const offset = markOffsetY[number] || 0;
      const baseline = rowCentreY(number) - FONT_SIZE * 0.35 + offset;
      page.drawText("X", { x: (x1 + x2) / 2 - 3, y: baseline, size: FONT_SIZE, font });
    }
  }

  return doc.save();
}
