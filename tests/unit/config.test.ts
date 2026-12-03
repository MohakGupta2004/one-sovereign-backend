import { expect, test } from "bun:test";
import { loadConfig } from "../../src/config";

test("defaults apply", () => {
  expect(loadConfig({})).toEqual({ NODE_ENV: "production", PORT: 3000, MAX_FILE_MB: 20, LOG_LEVEL: "info" });
});

test("invalid PORT gives a clear error", () => {
  expect(() => loadConfig({ PORT: "abc" })).toThrow(/PORT/);
});
