import { expect, test } from "bun:test";
import { financialStatementsConfig } from "../../src/ai/doc-types/financial-statements";

function makeYear(overrides: Record<string, unknown> = {}) {
  return { period_end: "2022-04-30", total_assets: 1000, total_liabilities: 600, total_equity: 400, ...overrides };
}

function check(years: unknown[]) {
  return financialStatementsConfig.check!({ company_name: "1234567 B.C. LTD.", years });
}

test("balanced sheet: no warnings", () => {
  expect(check([makeYear(), makeYear({ period_end: "2021-04-30" })])).toEqual([]);
});

test("unbalanced sheet: warning", () => {
  const warnings = check([makeYear({ total_equity: 500 })]);
  expect(warnings).toHaveLength(1);
  expect(warnings[0]).toContain("not liabilities plus equity");
});

test("negative equity that balances: no warnings", () => {
  const year = makeYear({ total_assets: 761750, total_liabilities: 836537, total_equity: -74787 });
  expect(check([year])).toEqual([]);
});

test("years in the wrong order: warning", () => {
  const warnings = check([makeYear({ period_end: "2021-04-30" }), makeYear()]);
  expect(warnings).toEqual(["Years are not listed newest first."]);
});
