import { expect, test } from "bun:test";
import { AiExtractor } from "../../src/ai/ai-extractor";
import type { DocTypeConfig } from "../../src/ai/doc-types/types";
import type { AiClient } from "../../src/ai/openai-client";
import { loadConfig } from "../../src/config";
import { z } from "zod";
import { makeSimplePdf } from "../helpers/make-simple-pdf";

const USAGE = { input_tokens: 1, output_tokens: 1 };

const fakeClient: AiClient = {
  async parseText() {
    return { data: {}, usage: USAGE } as never;
  },
  async parseImages() {
    return { data: {}, usage: USAGE } as never;
  },
  async parseFile() {
    return { data: {}, usage: USAGE } as never;
  },
};

function makeExtractor(overrides: Partial<DocTypeConfig>) {
  const docType: DocTypeConfig = {
    type: "test",
    maxPages: 2,
    systemPrompt: "x",
    schema: z.object({}),
    ...overrides,
  };
  return new AiExtractor(fakeClient, loadConfig({}), docType);
}

const TEXTS = ["first page text here for test", "second page text here for test", "third page text here for test"];

test("default: only the first maxPages are sent", async () => {
  const pdf = await makeSimplePdf(TEXTS);
  const output = await makeExtractor({}).extract(pdf);
  expect(output.meta.pages_sent).toEqual([1, 2]);
  expect(output.meta.skipped_pages).toEqual([]);
});

test("allPages sends pages beyond maxPages", async () => {
  const pdf = await makeSimplePdf(TEXTS);
  const output = await makeExtractor({ allPages: true }).extract(pdf);
  expect(output.meta.pages_sent).toEqual([1, 2, 3]);
});

test("skipDuplicatePages skips pages with the same text and lists them", async () => {
  const pdf = await makeSimplePdf([TEXTS[0], TEXTS[1], TEXTS[0]]);
  const output = await makeExtractor({ allPages: true, skipDuplicatePages: true }).extract(pdf);
  expect(output.meta.pages_sent).toEqual([1, 2]);
  expect(output.meta.skipped_pages).toEqual([3]);
});

test("pages with empty text are never skipped", async () => {
  const pdf = await makeSimplePdf(["", "", ""]);
  const output = await makeExtractor({ allPages: true, skipDuplicatePages: true }).extract(pdf);
  expect(output.meta.pages_sent).toEqual([1, 2, 3]);
  expect(output.meta.skipped_pages).toEqual([]);
});

test("repeats are removed before the 20-page cap, and cut pages are reported", async () => {
  const texts: string[] = [];
  for (let i = 1; i <= 22; i++) texts.push(`unique page number ${i} text`);
  // Page 23 repeats page 1: it must be skipped, not counted toward the cap.
  texts.push(texts[0]);
  const pdf = await makeSimplePdf(texts);
  const output = await makeExtractor({ allPages: true, skipDuplicatePages: true }).extract(pdf);
  expect(output.meta.skipped_pages).toEqual([23]);
  expect(output.meta.pages_sent).toHaveLength(20);
  expect(output.meta.dropped_pages).toEqual([21, 22]);
  expect(output.needs_review).toBe(true);
  expect(output.warnings[0]).toContain("21, 22");
});

test("no dropped pages: no warning", async () => {
  const pdf = await makeSimplePdf(TEXTS);
  const output = await makeExtractor({ allPages: true }).extract(pdf);
  expect(output.meta.dropped_pages).toEqual([]);
  expect(output.warnings).toEqual([]);
});

test("warnWhenCut reports pages cut by maxPages and warns", async () => {
  const pdf = await makeSimplePdf(TEXTS);
  const output = await makeExtractor({ warnWhenCut: true }).extract(pdf);
  expect(output.meta.pages_sent).toEqual([1, 2]);
  expect(output.meta.dropped_pages).toEqual([3]);
  expect(output.warnings).toHaveLength(1);
  expect(output.warnings[0]).toContain("2-page");
  expect(output.needs_review).toBe(true);
});

test("without warnWhenCut, pages cut by maxPages are not reported", async () => {
  const pdf = await makeSimplePdf(TEXTS);
  const output = await makeExtractor({}).extract(pdf);
  expect(output.meta.dropped_pages).toEqual([]);
  expect(output.warnings).toEqual([]);
});
