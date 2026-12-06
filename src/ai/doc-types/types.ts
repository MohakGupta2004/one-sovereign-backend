import type { z } from "zod";

export type DocTypeConfig = {
  type: string;
  maxPages: number;
  systemPrompt: string;
  schema: z.ZodObject;
};

// Shared rules every document prompt starts with.
export const COMMON_RULES =
  "Extract only what is written in the document. Copy numbers exactly. " +
  "Give dates as YYYY-MM-DD. Give money as plain numbers without symbols or commas. " +
  "If a value is not in the document, return null. Never guess.";
