import { expect, test } from "bun:test";
import { purchaseSaleConfig } from "../../src/ai/doc-types/purchase-sale";

function makeContract(overrides: Record<string, unknown> = {}) {
  return {
    document_kind: "contract",
    contract_date: "2020-10-17",
    acceptance_date: "2020-10-18",
    buyers: ["Jane Doe"],
    sellers: ["John Smith"],
    properties: [
      {
        address: "123 Main St, Vancouver, BC",
        unit: "4",
        legal_description: "Lot 1 Block 2 Plan 12345",
        pid: "000-000-001",
      },
    ],
    purchase_price: 1000000,
    deposits: [
      { amount: 50000, due: "on acceptance" },
      { amount: 100000, due: "180 days after acceptance" },
    ],
    completion_date: "2020-12-01",
    completion_terms: null,
    possession_date: "2020-12-01",
    adjustment_date: "2020-12-01",
    subjects: [{ description: "subject to financing", deadline: "2020-11-01", removed_on: null }],
    is_assignment: false,
    is_presale: false,
    ...overrides,
  };
}

function check(overrides: Record<string, unknown> = {}) {
  return purchaseSaleConfig.check!(makeContract(overrides));
}

test("clean contract: no warnings", () => {
  expect(check()).toEqual([]);
});

test("contract with no purchase price: warning", () => {
  const warnings = check({ purchase_price: null });
  expect(warnings).toHaveLength(1);
  expect(warnings[0]).toContain("no purchase price");
});

test("contract with no property address: warning", () => {
  const warnings = check({
    properties: [{ address: null, unit: null, legal_description: null, pid: null }],
  });
  expect(warnings).toHaveLength(1);
  expect(warnings[0]).toContain("no property address");
});

test("contract with no completion date or terms: warning", () => {
  const warnings = check({ completion_date: null, completion_terms: null });
  expect(warnings).toHaveLength(1);
  expect(warnings[0]).toContain("no completion date or completion terms");
});

test("deposits above the purchase price: warning", () => {
  const warnings = check({ purchase_price: 100000 });
  expect(warnings).toHaveLength(1);
  expect(warnings[0]).toContain("more than the purchase price");
});

test("subject deadline after completion: warning", () => {
  const warnings = check({
    subjects: [{ description: "subject to financing", deadline: "2020-12-15", removed_on: null }],
  });
  expect(warnings).toHaveLength(1);
  expect(warnings[0]).toContain("after completion");
});

test("extension with no price: no warnings", () => {
  const warnings = check({
    document_kind: "extension",
    purchase_price: null,
    properties: [],
    deposits: [],
    completion_date: null,
    completion_terms: null,
    subjects: [],
  });
  expect(warnings).toEqual([]);
});
