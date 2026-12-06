// Hides SIN-like numbers (9 digits) before text leaves the server.
export function maskSin(text: string): string {
  return text.replace(/\b\d{3}[ -]?\d{3}[ -]?\d{3}\b/g, "***-***-***");
}
