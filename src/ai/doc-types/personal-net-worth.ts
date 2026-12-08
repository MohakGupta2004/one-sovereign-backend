import { z } from "zod";
import { COMMON_RULES, type DocTypeConfig } from "./types";

const PersonSchema = z.object({
  name: z.string().nullable(),
  role: z.enum(["borrower", "spouse", "other"]).nullable(),
  date_of_birth: z.string().nullable(),
  address: z.string().nullable(),
  employer: z.string().nullable(),
  position: z.string().nullable(),
  annual_income: z.number().nullable(),
});

const AssetSchema = z.object({
  description: z.string().nullable(),
  percent_owned: z.number().nullable(),
  value: z.number().nullable(),
  annual_net_income: z.number().nullable(),
});

const LiabilitySchema = z.object({
  description: z.string().nullable(),
  loan_amount: z.number().nullable(),
  monthly_payment: z.number().nullable(),
});

// No SIN field on purpose: it must never come back or be stored.
const PersonalNetWorthSchema = z.object({
  statement_date: z.string().nullable(),
  people: z.array(PersonSchema),
  assets: z.array(AssetSchema),
  liabilities: z.array(LiabilitySchema),
  stated_total_assets: z.number().nullable(),
  stated_total_liabilities: z.number().nullable(),
  stated_net_worth: z.number().nullable(),
});

type PersonalNetWorth = z.infer<typeof PersonalNetWorthSchema>;

const TOTAL_TOLERANCE = 1;

// A Total line returned as a row either says "total" or equals the stated total.
// With only one row, equal to the total is normal (one mortgage), so equality needs 2+ rows.
function looksLikeTotalRow(
  description: string | null,
  amount: number | null,
  statedTotal: number | null,
  rowCount: number,
): boolean {
  if (description !== null && description.toLowerCase().includes("total")) return true;
  if (rowCount < 2) return false;
  return amount !== null && statedTotal !== null && amount === statedTotal;
}

function checkPersonalNetWorth(data: unknown): string[] {
  const statement = data as PersonalNetWorth;
  const warnings: string[] = [];

  // Nothing usable came out: the file is probably not a net worth statement or could not be read.
  if (statement.people.length === 0) warnings.push("No people were found on the statement.");
  if (statement.assets.length === 0) warnings.push("No asset rows were found on the statement.");

  const noTotals =
    statement.stated_total_assets === null &&
    statement.stated_total_liabilities === null &&
    statement.stated_net_worth === null;
  if (noTotals) warnings.push("No totals are printed on the statement, so the rows could not be checked.");

  let assetSum = 0;
  for (const asset of statement.assets) {
    assetSum += asset.value || 0;
    if (looksLikeTotalRow(asset.description, asset.value, statement.stated_total_assets, statement.assets.length)) {
      warnings.push(`Asset row "${asset.description}" looks like a total row, not a real asset.`);
    }
  }
  if (statement.stated_total_assets !== null && Math.abs(assetSum - statement.stated_total_assets) > TOTAL_TOLERANCE) {
    warnings.push(`Asset values add up to ${assetSum}, but the stated total assets is ${statement.stated_total_assets}.`);
  }

  let liabilitySum = 0;
  for (const liability of statement.liabilities) {
    liabilitySum += liability.loan_amount || 0;
    if (looksLikeTotalRow(liability.description, liability.loan_amount, statement.stated_total_liabilities, statement.liabilities.length)) {
      warnings.push(`Liability row "${liability.description}" looks like a total row, not a real liability.`);
    }
  }
  if (
    statement.stated_total_liabilities !== null &&
    Math.abs(liabilitySum - statement.stated_total_liabilities) > TOTAL_TOLERANCE
  ) {
    warnings.push(
      `Liability amounts add up to ${liabilitySum}, but the stated total liabilities is ${statement.stated_total_liabilities}.`,
    );
  }

  const assets = statement.stated_total_assets;
  const liabilities = statement.stated_total_liabilities;
  const netWorth = statement.stated_net_worth;
  if (assets !== null && liabilities !== null && netWorth !== null) {
    const expected = assets - liabilities;
    if (Math.abs(expected - netWorth) > TOTAL_TOLERANCE) {
      warnings.push(`Stated net worth is ${netWorth}, but stated assets minus stated liabilities is ${expected}.`);
    }
  }

  return warnings;
}

export const personalNetWorthConfig: DocTypeConfig = {
  type: "personal-net-worth",
  maxPages: 3,
  acceptsOfficeFiles: true,
  systemPrompt:
    "You read a Personal Net Worth Statement. Assets are on the left and liabilities are on the right. " +
    "The page text may mix the left and right columns together, so read each table separately: " +
    "one text line can hold an asset row followed by a liability row, and both must be returned. " +
    "The top block has the main person on the left and a 'Spouse Name' block on the right: " +
    "return both people, the main person with role borrower and the spouse with role spouse. " +
    "Words like 'Name:', 'Spouse Name:' and 'Employer:' are labels, never values. " +
    "Each person's date of birth, employer and income belong to that person's own side. " +
    "Return every asset row and every liability row, one item per row. " +
    "Copy each row exactly. Keep the '% owned' and 'Annual Net Income' columns separate from 'Value'. " +
    "percent_owned is a number from 0 to 100 (100.00% is 100, not 1); use null when the % owned cell is empty. " +
    "Never return a Total, Sub-total or Net Worth row as an asset or liability row; put printed totals only in the stated_* fields. " +
    "Copy the totals as printed and never calculate them; use null if a total is not printed. " +
    "statement_date is only a date printed in the DATE field; if that field is empty return JSON null (not the text 'null'), never today's date. " +
    "Ignore SIN numbers. " +
    COMMON_RULES,
  schema: PersonalNetWorthSchema,
  check: checkPersonalNetWorth,
};
