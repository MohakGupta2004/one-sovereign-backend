import { expect, test } from "bun:test";
import { FIELD_MAP } from "../../src/forms/application-v21/field-map";

test("no duplicate keys", () => {
  const keys = FIELD_MAP.map((entry) => entry.key);
  expect(new Set(keys).size).toBe(keys.length);
});

test("every rect lies within the page", () => {
  for (const entry of FIELD_MAP) {
    const [x1, y1, x2, y2] = entry.rect;
    expect(x1 >= 0 && y1 >= 0 && x2 <= 612 && y2 <= 792 && x1 < x2 && y1 < y2).toBe(true);
  }
});
