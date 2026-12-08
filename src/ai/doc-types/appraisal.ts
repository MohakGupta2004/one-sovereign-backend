import { z } from "zod";
import { COMMON_RULES, type DocTypeConfig } from "./types";

const ValueSchema = z.object({
  label: z.string().nullable(),
  kind: z.enum(["as_is", "as_complete", "land", "other"]).nullable(),
  amount: z.number().nullable(),
  is_hypothetical: z.boolean().nullable(),
});

const LotSchema = z.object({
  lot_name: z.string().nullable(),
  lot_size: z.number().nullable(),
  value: z.number().nullable(),
});

const AppraisalSchema = z.object({
  appraiser_firm: z.string().nullable(),
  appraiser_name: z.string().nullable(),
  effective_date: z.string().nullable(),
  report_date: z.string().nullable(),
  report_kind: z.enum(["form", "narrative"]).nullable(),
  address: z.string().nullable(),
  legal_description: z.string().nullable(),
  pid: z.string().nullable(),
  values: z.array(ValueSchema),
  lot_size: z.number().nullable(),
  lot_size_unit: z.string().nullable(),
  lot_size_text: z.string().nullable(),
  square_footage: z.number().nullable(),
  bedrooms: z.number().nullable(),
  bathrooms: z.number().nullable(),
  year_built: z.number().nullable(),
  zoning: z.string().nullable(),
  property_type: z.string().nullable(),
  lots: z.array(LotSchema),
});

// photo_pages is added by the extractor, not by the AI.
type Appraisal = z.infer<typeof AppraisalSchema> & { photo_pages: number[] };

function checkAppraisal(data: unknown): string[] {
  const appraisal = data as Appraisal;
  const warnings: string[] = [];

  if (!appraisal.address && !appraisal.pid) warnings.push("No address and no PID found.");

  if (appraisal.values.length === 0) warnings.push("No values found.");

  let hasMarketValue = false;
  for (const value of appraisal.values) {
    if (value.kind === "as_is" || value.kind === "as_complete") hasMarketValue = true;
  }
  if (!hasMarketValue) warnings.push("No as-is and no as-complete value found.");

  if (!appraisal.zoning) warnings.push("No zoning found.");
  if (appraisal.photo_pages.length === 0) warnings.push("No photo pages found.");

  return warnings;
}

export const appraisalConfig: DocTypeConfig = {
  type: "appraisal",
  maxPages: 15,
  visionOnlyWithoutText: true,
  separatePhotoPages: true,
  skipVisionRetry: true,
  systemPrompt:
    "You read a British Columbia real estate appraisal report: a residential form or a narrative report. " +
    "report_kind is 'form' only for a boxed fill-in appraisal form (usually titled 'Residential Appraisal Report'); " +
    "a written report with a table of contents, a transmittal letter and titled sections is 'narrative', " +
    "even when it is called a 'Property Appraisal Report'. " +
    "values: one entry for each different value conclusion for the subject property, with its label as printed. " +
    "kind: 'as_is' is the market value in the current state; 'as_complete' is the value once built or subdivided " +
    "(also called 'gross sell out' or end value); 'land' is the value of the land alone, as on a cost approach form; " +
    "'other' is anything else. A value of the whole property labelled 'land value as is' is 'as_is'. " +
    "The market value on a residential form is 'as_is', unless the report says it assumes construction is complete: " +
    "then it is 'as_complete'. is_hypothetical is true when the value depends on a hypothetical condition or an " +
    "extraordinary assumption such as completion. Keep different values separate. List the same value only once. " +
    "Tax assessments, sale prices, list prices and single approach estimates that repeat the final value are not values. " +
    "Take the address from the subject or property section, not from the cover letter: letters can hold text left over " +
    "from another report. Copy the address as the document prints it. " +
    "Comparable sales and rentals are other properties: never take an address, price, lot size, area, zoning or " +
    "room count from them. Use only the subject property. " +
    "lot_size is the land area of the subject ('Site Size', 'Lot Size', 'Site Area') as a number, lot_size_unit its " +
    "unit, lot_size_text the printed words. If both acres and square feet are printed, use square feet. " +
    "Only for a strata unit whose lot size field is printed as not applicable: lot_size is null and lot_size_text " +
    "copies the printed words. " +
    "square_footage is the livable floor area of a building or unit. A site or land area is never square_footage: " +
    "for vacant land or a proposed subdivision square_footage is null. " +
    "bathrooms counts all bathrooms of the subject. " +
    "lots: only when the report prints a size or value for each of several lots, one entry per lot; otherwise []. " +
    "An entry with both lot_size and value null is not allowed: use [] instead. " +
    "Never add lots up. " +
    COMMON_RULES,
  schema: AppraisalSchema,
  check: checkAppraisal,
};
