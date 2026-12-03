// Values read from the form, keyed by our own field-map keys.
// Text boxes give a string (or null when blank). Declarations give
// "yes", "no", "ambiguous" or null (unanswered).
export type FieldValues = Record<string, string | boolean | null>;

export function getText(fields: FieldValues, key: string): string | null {
  const value = fields[key];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed === "") return null;
  return trimmed;
}

export function roundCents(amount: number): number {
  return Math.round(amount * 100) / 100;
}
