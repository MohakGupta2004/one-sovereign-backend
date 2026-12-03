import { expect, test } from "bun:test";
import type { FieldValues } from "../../src/domain/fields";
import { RedFlagChecker } from "../../src/domain/red-flag-checker";

function check(fields: FieldValues) {
  return new RedFlagChecker(fields).check();
}

const SAFE = {
  declaration1: "no", declaration2: "no", declaration3: "no", declaration4: "no",
  declaration5: "no", declaration6: "yes", declaration7: "yes", declaration8: "no",
};

test("all safe answers give no flags", () => {
  expect(check(SAFE)).toEqual({ flags: [], warnings: [] });
});

test("bankruptcy yes", () => {
  expect(check({ ...SAFE, declaration2: "yes" }).flags).toEqual(["Has gone through bankruptcy"]);
});

test("mortgage not up to date with amount owing", () => {
  const result = check({ ...SAFE, declaration7: "no", "owing.mortgage": "4,500" });
  expect(result.flags).toEqual(["Mortgage payments not up to date (amount owing: 4500)"]);
});

test("unanswered and ambiguous give warnings, not flags", () => {
  const result = check({ ...SAFE, declaration5: null, declaration2: "ambiguous" });
  expect(result.flags).toEqual([]);
  expect(result.warnings).toEqual([
    'Declaration "bankruptcy" mark needs a human check',
    'Declaration "guarantor" is unanswered',
  ]);
});
