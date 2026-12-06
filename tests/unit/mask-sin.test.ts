import { expect, test } from "bun:test";
import { maskSin } from "../../src/ai/mask-sin";

test("masks SIN with spaces, dashes and no separator", () => {
  expect(maskSin("SIN 123 456 789")).toBe("SIN ***-***-***");
  expect(maskSin("123-456-789")).toBe("***-***-***");
  expect(maskSin("123456789")).toBe("***-***-***");
});

test("keeps other numbers", () => {
  expect(maskSin("Score 742, phone 1234567890")).toBe("Score 742, phone 1234567890");
});
