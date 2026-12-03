import { expect, test } from "bun:test";
import { parseDate, parseMoney } from "../../src/domain/parse";

test("money is cleaned to a number", () => {
  expect(parseMoney("$1,200,000.00")).toEqual({ value: 1200000, unreadable: false });
  expect(parseMoney("$ 95,000")).toEqual({ value: 95000, unreadable: false });
});

test("blank money is null and not unreadable", () => {
  expect(parseMoney("")).toEqual({ value: null, unreadable: false });
  expect(parseMoney(null)).toEqual({ value: null, unreadable: false });
});

test("non-numeric money is unreadable", () => {
  expect(parseMoney("approx 20k")).toEqual({ value: null, unreadable: true });
});

test("supported date formats", () => {
  for (const text of ["1980-05-14", "14/05/1980", "05/14/1980", "May 14, 1980", "14 May 1980", "14th May 1980"]) {
    expect(parseDate(text)).toEqual({ value: "1980-05-14", unreadable: false });
  }
});

test("ambiguous or unknown dates are unreadable", () => {
  expect(parseDate("03/04/1980")).toEqual({ value: null, unreadable: true });
  expect(parseDate("sometime 1980")).toEqual({ value: null, unreadable: true });
  expect(parseDate("")).toEqual({ value: null, unreadable: false });
});
