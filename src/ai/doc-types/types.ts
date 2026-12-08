import type { z } from "zod";

export type DocTypeConfig = {
  type: string;
  maxPages: number;
  // Send every page (up to MAX_ALL_PAGES) instead of only the first maxPages.
  allPages?: boolean;
  // Drop a page whose text is exactly the same as an earlier kept page.
  skipDuplicatePages?: boolean;
  systemPrompt: string;
  schema: z.ZodObject;
  // Also accept .docx and .xlsx files (PNW template, Word bios).
  acceptsOfficeFiles?: boolean;
  // Never resend every page to vision when the check has warnings (saves cost).
  skipVisionRetry?: boolean;
  // Report the pages cut by maxPages in meta.dropped_pages and add a warning.
  warnWhenCut?: boolean;
  // Send a page to vision only when its text is unreadable; images on it are ignored.
  visionOnlyWithoutText?: boolean;
  // Find photo pages in code, never send them to the AI, and add their numbers as data.photo_pages.
  separatePhotoPages?: boolean;
  // Data-quality check on the extracted data. Returns warnings for a person to review.
  check?: (data: unknown) => string[];
};

// Shared rules every document prompt starts with.
export const COMMON_RULES =
  "Extract only what is written in the document. Copy numbers exactly. " +
  "Give dates as YYYY-MM-DD. Give money as plain numbers without symbols or commas. " +
  "If a value is not in the document, return null. Never guess.";
