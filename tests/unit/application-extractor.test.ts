import { expect, test } from "bun:test";
import { ApplicationExtractor } from "../../src/forms/application-v21/application-extractor";

const extractor = new ApplicationExtractor();
import { JOHN_DOE_DATA, toFields } from "../helpers/fields";
import { JOHN_DOE, makeApplicationPdf } from "../helpers/make-pdf";

test("John Doe fields give the spec output", () => {
  expect(extractor.resultFromFields(toFields())).toEqual({
    ok: true,
    data: JOHN_DOE_DATA,
    net_worth: { value: 960000, total_assets: 1578000, total_liabilities: 618000 },
    warnings: [],
  });
});

test("John Doe PDF gives the spec output", async () => {
  const result = await extractor.extract(await makeApplicationPdf(JOHN_DOE, "flattened"));
  expect(result.ok && result.data).toEqual(JOHN_DOE_DATA);
});

test("missing property value gives net_worth_incomplete with partial data", () => {
  const fields = toFields();
  fields["property1.value"] = null;
  const result = extractor.resultFromFields(fields);
  expect(result.ok).toBe(false);
  if (result.ok || result.code !== "net_worth_incomplete") throw new Error("wrong result");
  expect(result.missing_inputs).toEqual(["properties_owned[0].value"]);
  expect(result.data.properties_owned[0].value).toBe(null);
});

test("no names gives no_applicant_found", () => {
  const fields = toFields();
  fields["applicant1.name"] = null;
  expect(extractor.resultFromFields(fields)).toEqual({ ok: false, status: 422, code: "no_applicant_found" });
});

test("a ParseError gives could_not_parse", async () => {
  const bytes = new TextEncoder().encode("%PDF-1.7 broken");
  expect(await extractor.extract(bytes)).toEqual({ ok: false, status: 422, code: "could_not_parse" });
});
