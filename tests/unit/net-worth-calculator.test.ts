import { expect, test } from "bun:test";
import { NetWorthCalculator } from "../../src/domain/net-worth-calculator";

const calculator = new NetWorthCalculator();
import type { ApplicationData } from "../../src/schemas/application";
import { JOHN_DOE_DATA } from "../helpers/fields";

const EMPTY: ApplicationData = {
  applicants: [],
  companies: [],
  properties_owned: [],
  other_assets_total: 0,
  other_liabilities_total: 0,
  declarations_red_flags: [],
};

test("spec example", () => {
  expect(calculator.calculate(JOHN_DOE_DATA)).toEqual({ value: 960000, total_assets: 1578000, total_liabilities: 618000 });
});

test("negative net worth", () => {
  expect(calculator.calculate({ ...EMPTY, other_assets_total: 100, other_liabilities_total: 300 }).value).toBe(-200);
});

test("nothing owned or owed", () => {
  expect(calculator.calculate(EMPTY)).toEqual({ value: 0, total_assets: 0, total_liabilities: 0 });
});
