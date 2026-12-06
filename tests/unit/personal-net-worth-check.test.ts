import { expect, test } from "bun:test";
import { personalNetWorthConfig } from "../../src/ai/doc-types/personal-net-worth";

const PERSON = { name: "Jane Roe", role: "borrower", date_of_birth: null, address: null, employer: null, position: null, annual_income: null };

function makeData(overrides: Record<string, unknown> = {}) {
  return {
    statement_date: null,
    people: [PERSON],
    assets: [
      { description: "House", percent_owned: 100, value: 500000, annual_net_income: null },
      { description: "Cash", percent_owned: 100, value: 20000, annual_net_income: null },
    ],
    liabilities: [{ description: "Mortgage", loan_amount: 300000, monthly_payment: 2000 }],
    stated_total_assets: 520000,
    stated_total_liabilities: 300000,
    stated_net_worth: 220000,
    ...overrides,
  };
}

const check = personalNetWorthConfig.check!;

test("totals match: no warnings", () => {
  expect(check(makeData())).toEqual([]);
});

test("totals within $1 are fine", () => {
  expect(check(makeData({ stated_total_assets: 520001 }))).toEqual([]);
});

test("totals differ: one warning each", () => {
  const warnings = check(makeData({ stated_total_assets: 600000, stated_total_liabilities: 100, stated_net_worth: 1 }));
  expect(warnings).toHaveLength(3);
  expect(warnings[0]).toContain("total assets");
  expect(warnings[1]).toContain("total liabilities");
  expect(warnings[2]).toContain("net worth");
});

test("net worth differs from assets minus liabilities", () => {
  const warnings = check(makeData({ stated_net_worth: 999 }));
  expect(warnings).toHaveLength(1);
  expect(warnings[0]).toContain("net worth");
});

test("totals missing: one warning that rows could not be checked", () => {
  const data = makeData({ stated_total_assets: null, stated_total_liabilities: null, stated_net_worth: null });
  const warnings = check(data);
  expect(warnings).toHaveLength(1);
  expect(warnings[0]).toContain("No totals");
});

test("no people and no assets: warns that nothing was found", () => {
  const warnings = check(makeData({ people: [], assets: [], liabilities: [] }));
  expect(warnings.join(" ")).toContain("No people");
  expect(warnings.join(" ")).toContain("No asset rows");
});

test("an asset row equal to the stated total gives a warning", () => {
  const assets = [
    { description: "House", percent_owned: 100, value: 500000, annual_net_income: null },
    { description: "Total", percent_owned: null, value: 520000, annual_net_income: null },
  ];
  const warnings = check(makeData({ assets, stated_total_assets: 520000 }));
  expect(warnings.some((warning) => warning.includes("looks like a total row"))).toBe(true);
});

test("a liability row with total in its description gives a warning", () => {
  const liabilities = [{ description: "Total liabilities", loan_amount: 1, monthly_payment: null }];
  const warnings = check(makeData({ liabilities, stated_total_liabilities: 1 }));
  expect(warnings.some((warning) => warning.includes("Liability row"))).toBe(true);
});
