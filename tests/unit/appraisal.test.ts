import { expect, test } from "bun:test";
import { AiExtractor } from "../../src/ai/ai-extractor";
import { appraisalConfig } from "../../src/ai/doc-types/appraisal";
import type { AiClient } from "../../src/ai/openai-client";
import { loadConfig } from "../../src/config";
import { photoPages, type InspectedPage } from "../../src/pdf/pdf-inspector";
import { makeSimplePdf } from "../helpers/make-simple-pdf";

const USAGE = { input_tokens: 1, output_tokens: 1 };

const GOOD = {
  address: "1 Main St",
  pid: null,
  values: [{ label: "Market value", kind: "as_is", amount: 100, is_hypothetical: false }],
  zoning: "R1",
};

const fakeClient: AiClient = {
  async parseText() {
    return { data: GOOD, usage: USAGE } as never;
  },
  async parseImages() {
    return { data: GOOD, usage: USAGE } as never;
  },
  async parseFile() {
    return { data: GOOD, usage: USAGE } as never;
  },
};

function page(number: number, text: string, hasImage = true): InspectedPage {
  return { number, text, hasImage, needsVision: hasImage };
}

function check(data: object): string[] {
  return appraisalConfig.check!({ ...GOOD, photo_pages: [2], ...data });
}

test("photoPages: captioned pages and their continuation, until a map", () => {
  const pages = [
    page(1, "APPRAISAL OF 1 Main St"),
    page(2, "INTERIOR PHOTOS"),
    page(3, "Borrower: File No.:"),
    page(4, "FLOORPLAN"),
    page(5, "Borrower: File No.:"),
    page(6, "View of the subject"),
    page(7, `photographs attached ${"x".repeat(600)}`),
    page(8, "photo list without an image", false),
  ];
  expect(photoPages(pages)).toEqual([2, 3, 6]);
});

test("appraisal: only unreadable pages go to vision, photo pages are not sent", async () => {
  const pdf = await makeSimplePdf(["readable page text with an image", "x", "INTERIOR PHOTOS"], [1, 3]);
  const output = await new AiExtractor(fakeClient, loadConfig({}), appraisalConfig).extract(pdf);
  expect(output.meta.pages_sent).toEqual([1, 2]);
  expect(output.meta.image_pages).toEqual([2]);
  expect((output.data as { photo_pages: number[] }).photo_pages).toEqual([3]);
  // The check ran after photo_pages was added.
  expect(output.warnings).toEqual([]);
});

test("check: a complete appraisal has no warnings", () => {
  expect(check({})).toEqual([]);
});

test("check: no address and no PID", () => {
  expect(check({ address: null })).toHaveLength(1);
  expect(check({ address: null, pid: "000-000-000" })).toEqual([]);
});

test("check: no values warns about values and market value", () => {
  expect(check({ values: [] })).toHaveLength(2);
});

test("check: land value only", () => {
  expect(check({ values: [{ label: "Land", kind: "land", amount: 1, is_hypothetical: false }] })).toHaveLength(1);
});

test("check: no zoning and no photo pages", () => {
  expect(check({ zoning: null, photo_pages: [] })).toHaveLength(2);
});
