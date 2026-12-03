import { expect, test } from "bun:test";
import { ApplicationBuilder } from "../../src/domain/application-builder";
import type { FieldValues } from "../../src/domain/fields";

const NAME = { "applicant1.name": "Jane Roe" };

function build(fields: FieldValues) {
  return new ApplicationBuilder({ ...NAME, ...fields }).build();
}

test("assets total", () => {
  const result = build({ savings1: "20,000", rrsp1: "50,000", "vehicle1.value": "58,000" });
  expect(result.data.other_assets_total).toBe(128000);
  expect(result.missingInputs).toEqual([]);
});

test("no liabilities written", () => {
  expect(build({}).data.other_liabilities_total).toBe(0);
});

test("unreadable savings is a missing input", () => {
  expect(build({ savings1: "approx 20k" }).missingInputs).toEqual(["other_assets.savings[0]"]);
});

test("vehicle loan payment warns and adds no liability", () => {
  const result = build({ "vehicle1.loan_payment": "450" });
  expect(result.data.other_liabilities_total).toBe(0);
  expect(result.warnings).toContain("Vehicle 1 has a loan payment but its balance is not on the form");
});

test("joint application", () => {
  const result = build({ "applicant2.name": "Sam Roe" });
  expect(result.data.applicants.map((a) => a.role)).toEqual(["primary", "co_applicant"]);
});

test("single applicant, unreadable DOB and income", () => {
  const result = build({ "applicant1.dob": "03/04/1980", "applicant1.income": "lots" });
  expect(result.data.applicants).toEqual([
    { full_name: "Jane Roe", role: "primary", date_of_birth: null, employer: null, gross_annual_income: null },
  ]);
  expect(result.warnings).toContain("Primary applicant's date of birth could not be read");
  expect(result.warnings).toContain("Primary applicant's gross income could not be read");
});

test("empty rows are skipped", () => {
  const result = build({ "company1.name": "Acme", "company1.value": "10", "property2.address": "1 Main St", "property2.value": "500" });
  expect(result.data.companies).toHaveLength(1);
  expect(result.data.properties_owned).toEqual([{ address: "1 Main St", value: 500, mortgages: [] }]);
});

test("several mortgages in column order", () => {
  const result = build({ "property1.address": "1 Main St", "property1.value": "900", "property1.mortgage1": "300", "property1.mortgage3": "100" });
  expect(result.data.properties_owned[0].mortgages).toEqual([
    { balance: 300, lender: null },
    { balance: 100, lender: null },
  ]);
});

test("property without value is a missing input", () => {
  const result = build({ "property1.address": "1 Main St", "property1.value": "900", "property2.address": "2 Main St" });
  expect(result.missingInputs).toEqual(["properties_owned[1].value"]);
});

test("unreadable mortgage is a missing input", () => {
  const result = build({ "property1.address": "1 Main St", "property1.value": "900", "property1.mortgage1": "tbd" });
  expect(result.missingInputs).toEqual(["properties_owned[0].mortgages[0].balance"]);
});

test("company without value is a missing input", () => {
  expect(build({ "company1.name": "Acme" }).missingInputs).toEqual(["companies[0].value"]);
});

test("free-text box warns", () => {
  const result = build({ "companies.details": "Two more companies" });
  expect(result.data.companies).toEqual([]);
  expect(result.warnings).toContain("Extra companies are listed in free text and were not parsed");
});
