import { z } from "zod";
import { COMMON_RULES, type DocTypeConfig } from "./types";

// Rounding on printed statements can be off by one dollar.
const BALANCE_TOLERANCE = 1;

const YearSchema = z.object({
  period_end: z.string().nullable(),
  total_current_assets: z.number().nullable(),
  total_assets: z.number().nullable(),
  total_current_liabilities: z.number().nullable(),
  long_term_debt: z.number().nullable(),
  advances_from_shareholders: z.number().nullable(),
  advances_from_related_parties: z.number().nullable(),
  total_liabilities: z.number().nullable(),
  share_capital: z.number().nullable(),
  retained_earnings: z.number().nullable(),
  total_equity: z.number().nullable(),
  revenue: z.number().nullable(),
  net_income: z.number().nullable(),
});

const FinancialStatementsSchema = z.object({
  company_name: z.string().nullable(),
  accountant_firm: z.string().nullable(),
  report_date: z.string().nullable(),
  engagement_type: z.enum(["compilation", "review", "audit"]).nullable(),
  years: z.array(YearSchema),
});

type FinancialStatements = z.infer<typeof FinancialStatementsSchema>;
type Year = z.infer<typeof YearSchema>;

function checkYear(year: Year): string[] {
  const label = year.period_end || "A year";
  const warnings: string[] = [];
  if (!year.period_end) warnings.push("A year has no period end date.");

  const { total_assets, total_liabilities, total_equity } = year;
  if (total_assets === null || total_liabilities === null || total_equity === null) return warnings;

  const liabilitiesAndEquity = total_liabilities + total_equity;
  if (Math.abs(total_assets - liabilitiesAndEquity) > BALANCE_TOLERANCE) {
    warnings.push(`${label}: total assets ${total_assets} is not liabilities plus equity ${liabilitiesAndEquity}.`);
  }
  return warnings;
}

function checkFinancialStatements(data: unknown): string[] {
  const statements = data as FinancialStatements;
  const warnings: string[] = [];
  if (!statements.company_name) warnings.push("No company name found.");
  if (statements.years.length === 0) warnings.push("No years found.");

  let previousEnd: string | null = null;
  for (const year of statements.years) {
    warnings.push(...checkYear(year));
    if (!year.period_end) continue;
    // YYYY-MM-DD strings sort the same way as dates.
    if (previousEnd !== null && year.period_end >= previousEnd) warnings.push("Years are not listed newest first.");
    previousEnd = year.period_end;
  }
  return warnings;
}

export const financialStatementsConfig: DocTypeConfig = {
  type: "financial-statements",
  maxPages: 10,
  skipVisionRetry: true,
  systemPrompt:
    "You read a company's financial statements packet: an accountant's report, a balance sheet, " +
    "an income statement and a statement of retained earnings or deficit. " +
    "Image findings, when given, come from only a few pages and are incomplete: never just copy them. " +
    "Read the page text too and fill every null from it. In particular, revenue and net_income are on the " +
    "income statement page (for example 'Statement of Loss'), for both year columns. " +
    "The statements usually have two year columns (current and prior). Return one entry in years for each column, " +
    "newest year first, each with its own period_end. Never move a figure from one column to the other. " +
    "If the prior column shows only a year, its period_end has the same month and day as the current one. " +
    "A figure in brackets is negative: (74,787) is -74787. A '-' cell is 0. A line that is not on the statement is null. " +
    "Equity may be called 'Shareholders' Deficiency' and be negative; a 'Deficit' is negative retained_earnings. " +
    "Totals are often unlabelled: a printed underlined subtotal line counts as the total of the section above it " +
    "(total assets, total current liabilities, total liabilities, total equity). " +
    "Only copy printed figures. Never add lines up yourself; if no total is printed for a section, use null. " +
    "long_term_debt is the long-term debt or non-current mortgage line, not the total of all non-current liabilities. " +
    "advances_from_shareholders is money owed to shareholders ('Advances from shareholders', 'Due to shareholder'). " +
    "advances_from_related_parties is money owed to related parties or companies. " +
    "Money advanced TO a related party is an asset and does not belong in either field. " +
    "The income statement may be titled 'Statement of loss', 'Statement of loss and deficit' or " +
    "'Income and retained earnings'. revenue is total revenue, or the single revenue line (for example 'Rental revenue'). A net loss is a negative net_income. " +
    "The accountant's report may leave the company name blank: take company_name from the statement page headers or the cover. " +
    "accountant_firm and report_date come from the accountant's report. " +
    COMMON_RULES,
  schema: FinancialStatementsSchema,
  check: checkFinancialStatements,
};
