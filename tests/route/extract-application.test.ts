import { expect, test } from "bun:test";
import { PDFDocument } from "pdf-lib";
import pino from "pino";
import { createApp } from "../../src/app";
import { loadConfig } from "../../src/config";
import { JOHN_DOE_DATA } from "../helpers/fields";
import { JOHN_DOE, makeApplicationPdf } from "../helpers/make-pdf";

const URL = "/api/v1/extract/application";

function makeApp(logs: string[] = []) {
  const logger = pino({ level: "info" }, { write: (line: string) => logs.push(line) });
  return createApp(loadConfig({}), logger);
}

function post(app: ReturnType<typeof makeApp>, bytes: Uint8Array | null) {
  const body = bytes ? Buffer.from(bytes) : null;
  return app.request(URL, { method: "POST", body, headers: { "Content-Type": "application/pdf" } });
}

test("200 on fillable and flattened John Doe with identical data", async () => {
  const app = makeApp();
  const fillable = await post(app, await makeApplicationPdf(JOHN_DOE, "fillable"));
  const flattened = await post(app, await makeApplicationPdf(JOHN_DOE, "flattened"));
  expect(fillable.status).toBe(200);
  expect(flattened.status).toBe(200);
  const fillableBody = await fillable.json();
  const flattenedBody = await flattened.json();
  expect(fillableBody).toEqual({
    document_type: "application",
    data: JOHN_DOE_DATA,
    net_worth: { value: 960000, total_assets: 1578000, total_liabilities: 618000 },
    warnings: [],
  });
  expect(flattenedBody.data).toEqual(fillableBody.data);
});

test("422 net_worth_incomplete body shape", async () => {
  const values = { ...JOHN_DOE.values };
  delete values["property1.value"];
  const response = await post(makeApp(), await makeApplicationPdf({ ...JOHN_DOE, values }, "flattened"));
  expect(response.status).toBe(422);
  const body = await response.json();
  expect(body.error).toEqual({
    code: "net_worth_incomplete",
    message: "Net worth needs values that are missing or unreadable.",
    missing_inputs: ["properties_owned[0].value"],
  });
  expect(body.data.applicants[0].full_name).toBe("John Doe");
  expect(body.warnings).toEqual([]);
  expect(body.net_worth).toBeUndefined();
});

test("422 no_applicant_found on a blank form", async () => {
  const response = await post(makeApp(), await makeApplicationPdf({ values: {}, declarations: {} }, "flattened"));
  expect(response.status).toBe(422);
  expect((await response.json()).error.code).toBe("no_applicant_found");
});

test("422 could_not_parse on a plain PDF and on corrupt PDF bytes", async () => {
  const plain = await PDFDocument.create();
  plain.addPage();
  const app = makeApp();
  for (const body of [await plain.save(), new TextEncoder().encode("%PDF-1.7 garbage")]) {
    const response = await post(app, body);
    expect(response.status).toBe(422);
    const json = await response.json();
    expect(json.error.code).toBe("could_not_parse");
    expect(json.data).toBeUndefined();
    expect(JSON.stringify(json)).not.toMatch(/\bAI\b|fallback/i);
  }
});

test("400 missing_file", async () => {
  const response = await post(makeApp(), null);
  expect(response.status).toBe(400);
  expect((await response.json()).error.code).toBe("missing_file");
});

test("400 invalid_file_type for PNG bytes and multipart", async () => {
  const app = makeApp();
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const pngResponse = await post(app, png);
  expect(pngResponse.status).toBe(400);
  expect((await pngResponse.json()).error.code).toBe("invalid_file_type");

  const form = new FormData();
  form.append("file", new Blob([Buffer.from(await makeApplicationPdf(JOHN_DOE, "flattened"))]), "app.pdf");
  const multipart = await app.request(URL, { method: "POST", body: form });
  expect(multipart.status).toBe(400);
  expect((await multipart.json()).error.code).toBe("invalid_file_type");
});

test("413 file_too_large", async () => {
  const big = new Uint8Array(25 * 1024 * 1024);
  big.set(new TextEncoder().encode("%PDF-"));
  const response = await post(makeApp(), big);
  expect(response.status).toBe(413);
  expect((await response.json()).error.code).toBe("file_too_large");
});

test("health", async () => {
  const response = await makeApp().request("/api/v1/health");
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
});

test("log line holds no borrower values, and repeat requests are identical", async () => {
  const logs: string[] = [];
  const app = makeApp(logs);
  const pdf = await makeApplicationPdf(JOHN_DOE, "flattened");
  const first = await (await post(app, pdf)).text();
  const second = await (await post(app, pdf)).text();
  expect(first).toBe(second);

  expect(logs).toHaveLength(2);
  const line = JSON.parse(logs[0]);
  expect(line.req).toEqual({ method: "POST", path: "/api/v1/extract/application" });
  expect(line.res).toEqual({ status: 200 });
  for (const secret of ["John", "Doe", "1980", "Oak", "Surrey", "1200000", "600000", "95000"]) {
    expect(logs[0]).not.toContain(secret);
  }
});

test("500 internal_error does not echo the error", async () => {
  const app = makeApp();
  app.get("/boom", () => {
    throw new Error("secret detail");
  });
  const response = await app.request("/boom");
  expect(response.status).toBe(500);
  const text = await response.text();
  expect(text).not.toContain("secret detail");
  expect(JSON.parse(text).error.code).toBe("internal_error");
});
