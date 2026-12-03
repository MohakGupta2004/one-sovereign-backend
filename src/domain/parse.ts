import { format, isValid, parse } from "date-fns";

export type Parsed<T> = { value: T | null; unreadable: boolean };

const MONEY_PATTERN = /^\$?\s*-?[\d,]+(\.\d+)?$/;
const DATE_FORMATS = ["yyyy-MM-dd", "MMMM d, yyyy", "MMM d, yyyy", "d MMMM yyyy", "do MMMM yyyy", "d MMM yyyy", "do MMM yyyy"];
// Day and month can swap, so a slash date only counts when both readings agree.
const SLASH_FORMATS = ["d/M/yyyy", "M/d/yyyy"];

const BLANK = { value: null, unreadable: false };
const UNREADABLE = { value: null, unreadable: true };

export function parseMoney(text: string | null): Parsed<number> {
  if (!text?.trim()) return BLANK;
  if (!MONEY_PATTERN.test(text.trim())) return UNREADABLE;
  return { value: Number(text.replace(/[$,\s]/g, "")), unreadable: false };
}

function readDate(text: string, dateFormat: string): string | null {
  const date = parse(text, dateFormat, new Date(0));
  return isValid(date) ? format(date, "yyyy-MM-dd") : null;
}

export function parseDate(text: string | null): Parsed<string> {
  if (!text?.trim()) return BLANK;
  const trimmed = text.trim();

  for (const dateFormat of DATE_FORMATS) {
    const date = readDate(trimmed, dateFormat);
    if (date) return { value: date, unreadable: false };
  }

  const readings = new Set<string>();
  for (const dateFormat of SLASH_FORMATS) {
    const date = readDate(trimmed, dateFormat);
    if (date) readings.add(date);
  }
  if (readings.size === 1) return { value: [...readings][0], unreadable: false };
  return UNREADABLE;
}
