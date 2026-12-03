import { expect, test } from "bun:test";
import { ApplicationDataSchema } from "../../src/schemas/application";
import { JOHN_DOE_DATA } from "../helpers/fields";

test("John Doe example parses", () => {
  expect(ApplicationDataSchema.safeParse(JOHN_DOE_DATA).success).toBe(true);
});

test("extra key is rejected", () => {
  expect(ApplicationDataSchema.safeParse({ ...JOHN_DOE_DATA, sin: "123" }).success).toBe(false);
});

test("string amount is rejected", () => {
  expect(ApplicationDataSchema.safeParse({ ...JOHN_DOE_DATA, other_assets_total: "128000" }).success).toBe(false);
});
