import { expect, test } from "bun:test";
import pino from "pino";
import { createApp } from "../../src/app";
import type { AiClient } from "../../src/ai/openai-client";
import { loadConfig } from "../../src/config";
import { makeSimplePdf } from "../helpers/make-simple-pdf";

const CB_DATA = { applicant_name: "Jane Roe", bureau: "Equifax", report_date: "2024-01-02", credit_score: 742 };
const PNW_DATA = {
  statement_date: "2024-03-01",
  people: [{ name: "Jane Roe", role: "borrower", date_of_birth: null, address: null, employer: null, position: null, annual_income: null }],
  assets: [{ description: "House", percent_owned: 100, value: 500, annual_net_income: null }],
  liabilities: [],
  stated_total_assets: 400,
  stated_total_liabilities: null,
  stated_net_worth: null,
};
// A zip signature plus an entry name is enough for the route to tell the kind.
function fakeZip(entryName: string): Uint8Array {
  return new TextEncoder().encode(`PK\x03\x04${entryName}`);
}
const XLSX_BYTES = fakeZip("xl/workbook.xml");
const DOCX_BYTES = fakeZip("word/document.xml");
const USAGE = { input_tokens: 10, output_tokens: 5 };

type Calls = { text: string[]; file: number };

function makeFakeClient(calls: Calls): AiClient {
  return {
    async parseText(_model, _system, text) {
      calls.text.push(text);
      return { data: CB_DATA, usage: USAGE } as never;
    },
    async parseImages() {
      calls.file++;
      return { data: CB_DATA, usage: USAGE } as never;
    },
    async parseFile() {
      calls.file++;
      return { data: PNW_DATA, usage: USAGE } as never;
    },
  };
}

function makeApp(client?: AiClient, env: Record<string, string> = {}) {
  const logger = pino({ level: "silent" });
  return createApp(loadConfig(env), logger, client);
}

function post(app: ReturnType<typeof makeApp>, path: string, body: Uint8Array | null) {
  return app.request(path, { method: "POST", body: body ? Buffer.from(body) : null });
}

test("text-only pdf: nano only, result stored and listed by case_id", async () => {
  const calls: Calls = { text: [], file: 0 };
  const app = makeApp(makeFakeClient(calls));
  const pdf = await makeSimplePdf(["Equifax credit score 742 SIN 123 456 789"]);

  const response = await post(app, "/api/v1/extract/credit-bureau?case_id=mimi", pdf);
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.document_type).toBe("credit-bureau");
  expect(body.case_id).toBe("mimi");
  expect(body.data).toEqual(CB_DATA);
  expect(body.meta.image_pages).toEqual([]);
  expect(body.meta.models.vision).toBeNull();
  expect(calls.file).toBe(0);
  expect(calls.text[0]).toContain("[page 1]");
  expect(calls.text[0]).toContain("***-***-***");
  expect(calls.text[0]).not.toContain("123 456 789");

  await post(app, "/api/v1/extract/credit-bureau?case_id=other", pdf);
  const listed = await (await app.request("/api/v1/results?case_id=mimi")).json();
  expect(listed.results).toHaveLength(1);
  expect(listed.results[0].case_id).toBe("mimi");
  const all = await (await app.request("/api/v1/results")).json();
  expect(all.results).toHaveLength(2);
});

test("image page goes to vision and findings go to the text call", async () => {
  const calls: Calls = { text: [], file: 0 };
  const app = makeApp(makeFakeClient(calls));
  const pdf = await makeSimplePdf(["page one has enough readable text", "page two has enough readable text"], [2]);

  const response = await post(app, "/api/v1/extract/credit-bureau?case_id=mimi", pdf);
  const body = await response.json();
  expect(body.meta.image_pages).toEqual([2]);
  expect(body.meta.models.vision).toBe("gpt-5-mini");
  expect(calls.file).toBe(1);
  expect(calls.text[0]).toContain("Image findings:");
});

test("page cap: only the first 5 pages are sent", async () => {
  const calls: Calls = { text: [], file: 0 };
  const app = makeApp(makeFakeClient(calls));
  const pdf = await makeSimplePdf([1, 2, 3, 4, 5, 6, 7].map((n) => `page number ${n} has readable text`));
  const body = await (await post(app, "/api/v1/extract/credit-bureau?case_id=x", pdf)).json();
  expect(body.meta.pages_sent).toEqual([1, 2, 3, 4, 5]);
});

test("404 unknown_document_type", async () => {
  const app = makeApp(makeFakeClient({ text: [], file: 0 }));
  const response = await post(app, "/api/v1/extract/nope?case_id=x", await makeSimplePdf(["a"]));
  expect(response.status).toBe(404);
  expect((await response.json()).error.code).toBe("unknown_document_type");
});

test("503 ai_not_configured without a key", async () => {
  const app = makeApp();
  const response = await post(app, "/api/v1/extract/credit-bureau?case_id=x", await makeSimplePdf(["a"]));
  expect(response.status).toBe(503);
  expect((await response.json()).error.code).toBe("ai_not_configured");
});

test("400 missing_case_id, missing_file, invalid_file_type", async () => {
  const app = makeApp(makeFakeClient({ text: [], file: 0 }));
  const pdf = await makeSimplePdf(["a"]);
  const noCase = await post(app, "/api/v1/extract/credit-bureau", pdf);
  expect(noCase.status).toBe(400);
  expect((await noCase.json()).error.code).toBe("missing_case_id");

  const empty = await post(app, "/api/v1/extract/credit-bureau?case_id=x", null);
  expect(empty.status).toBe(400);
  expect((await empty.json()).error.code).toBe("missing_file");

  const png = await post(app, "/api/v1/extract/credit-bureau?case_id=x", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0]));
  expect(png.status).toBe(400);
  expect((await png.json()).error.code).toBe("invalid_file_type");
});

test("422 could_not_parse on corrupt pdf", async () => {
  const app = makeApp(makeFakeClient({ text: [], file: 0 }));
  const response = await post(app, "/api/v1/extract/credit-bureau?case_id=x", new TextEncoder().encode("%PDF-1.7 garbage"));
  expect(response.status).toBe(422);
  expect((await response.json()).error.code).toBe("could_not_parse");
});

test("502 ai_failed when the client throws, and nothing is stored", async () => {
  const failing: AiClient = {
    async parseText() {
      throw new Error("secret document text");
    },
    async parseImages() {
      throw new Error("secret document text");
    },
    async parseFile() {
      throw new Error("secret document text");
    },
  };
  const app = makeApp(failing);
  const response = await post(app, "/api/v1/extract/credit-bureau?case_id=x", await makeSimplePdf(["a"]));
  expect(response.status).toBe(502);
  const text = await response.text();
  expect(text).not.toContain("secret");
  expect(JSON.parse(text).error.code).toBe("ai_failed");
  const listed = await (await app.request("/api/v1/results")).json();
  expect(listed.results).toEqual([]);
});

test("xlsx body is accepted for personal-net-worth: file call, warnings returned and stored", async () => {
  const calls: Calls = { text: [], file: 0 };
  const app = makeApp(makeFakeClient(calls));

  const response = await post(app, "/api/v1/extract/personal-net-worth?case_id=sgaan", XLSX_BYTES);
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(calls.file).toBe(1);
  expect(calls.text).toEqual([]);
  expect(body.meta.input).toBe("xlsx");
  expect(body.meta.pages_sent).toEqual([]);
  expect(body.meta.image_pages).toEqual([]);
  expect(body.warnings).toHaveLength(1);
  expect(body.warnings[0]).toContain("stated total assets");
  expect(body.needs_review).toBe(true);

  const listed = await (await app.request("/api/v1/results?case_id=sgaan")).json();
  expect(listed.results[0].warnings).toEqual(body.warnings);
  expect(listed.results[0].needs_review).toBe(true);
});

test("xlsx body is rejected for credit-bureau", async () => {
  const app = makeApp(makeFakeClient({ text: [], file: 0 }));
  const response = await post(app, "/api/v1/extract/credit-bureau?case_id=x", XLSX_BYTES);
  expect(response.status).toBe(400);
  expect((await response.json()).error.code).toBe("invalid_file_type");
});

test("docx body is accepted for bio", async () => {
  const bioData = { source_kind: "bio", people: [], companies: [] };
  const mimeTypes: string[] = [];
  const client = makeFakeClient({ text: [], file: 0 });
  client.parseFile = async (_model, _bytes, _filename, mimeType) => {
    mimeTypes.push(mimeType);
    return { data: bioData, usage: USAGE } as never;
  };

  const response = await post(makeApp(client), "/api/v1/extract/bio?case_id=x", DOCX_BYTES);
  expect(response.status).toBe(200);
  expect((await response.json()).meta.input).toBe("docx");
  expect(mimeTypes).toEqual(["application/vnd.openxmlformats-officedocument.wordprocessingml.document"]);
});

test("docx body is rejected for credit-bureau", async () => {
  const app = makeApp(makeFakeClient({ text: [], file: 0 }));
  const response = await post(app, "/api/v1/extract/credit-bureau?case_id=x", DOCX_BYTES);
  expect(response.status).toBe(400);
  expect((await response.json()).error.code).toBe("invalid_file_type");
});

test("unknown zip is rejected", async () => {
  const app = makeApp(makeFakeClient({ text: [], file: 0 }));
  const response = await post(app, "/api/v1/extract/bio?case_id=x", fakeZip("other/file.txt"));
  expect(response.status).toBe(400);
  expect((await response.json()).error.code).toBe("invalid_file_type");
});

test("types without a check return empty warnings", async () => {
  const app = makeApp(makeFakeClient({ text: [], file: 0 }));
  const body = await (await post(app, "/api/v1/extract/credit-bureau?case_id=x", await makeSimplePdf(["a"]))).json();
  expect(body.warnings).toEqual([]);
  expect(body.needs_review).toBe(false);
});
