import { expect, test } from "bun:test";
import { loadConfig } from "../../src/config";

test("defaults apply", () => {
  expect(loadConfig({})).toEqual({ NODE_ENV: "production", PORT: 3000, MAX_FILE_MB: 20, LOG_LEVEL: "info", CORS_ORIGIN: ["http://localhost:3001"],
    TEXT_MODEL: "gpt-5-nano",
    VISION_MODEL: "gpt-5-mini",
    VISION_DETAIL: "high",
  });
});

test("invalid PORT gives a clear error", () => {
  expect(() => loadConfig({ PORT: "abc" })).toThrow(/PORT/);
});

test("CORS_ORIGIN accepts a comma-separated list", () => {
  expect(loadConfig({ CORS_ORIGIN: "http://localhost:3001, https://app.example.com" }).CORS_ORIGIN).toEqual([
    "http://localhost:3001",
    "https://app.example.com",
  ]);
});
