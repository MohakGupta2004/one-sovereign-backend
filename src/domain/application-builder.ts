import type { Applicant, ApplicationData, Company, Property } from "../schemas/application";
import { getText, roundCents, type FieldValues } from "./fields";
import { parseDate, parseMoney } from "./parse";
import { RedFlagChecker } from "./red-flag-checker";

export type BuildResult = { data: ApplicationData; warnings: string[]; missingInputs: string[] };

type ItemField = { key: string; path: string };

const APPLICANT_LABELS = ["Primary applicant", "Co-applicant"];
const PROPERTY_COUNT = 4;
const MORTGAGE_COUNT = 3;
const COMPANY_COUNT = 3;
const VEHICLE_COUNT = 2;
const CREDIT_CARD_COUNT = 3;

const FREE_TEXT_WARNINGS: Record<string, string> = {
  "income.details": "Other sources of income are listed in free text and were not parsed",
  "companies.details": "Extra companies are listed in free text and were not parsed",
  "vehicles.details": "Extra vehicles are listed in free text and were not parsed",
  "liabilities.details": "Extra liabilities are listed in free text and were not parsed",
};

function numberedItems(keyPrefix: string, pathPrefix: string, count: number, keySuffix = ""): ItemField[] {
  const items: ItemField[] = [];
  for (let i = 1; i <= count; i++) {
    items.push({ key: `${keyPrefix}${i}${keySuffix}`, path: `${pathPrefix}[${i - 1}]` });
  }
  return items;
}

const OTHER_ASSET_ITEMS: ItemField[] = [
  ...numberedItems("savings", "other_assets.savings", 3),
  ...numberedItems("rrsp", "other_assets.rrsp", 3),
  ...numberedItems("stocks", "other_assets.stocks", 3),
  { key: "receivables", path: "other_assets.accounts_receivable" },
  { key: "other_assets", path: "other_assets.other" },
  ...numberedItems("vehicle", "other_assets.vehicles", VEHICLE_COUNT, ".value"),
];

const OTHER_LIABILITY_ITEMS: ItemField[] = [
  ...numberedItems("personal_loan", "other_liabilities.personal_loans", 3),
  ...numberedItems("credit_card", "other_liabilities.credit_cards", CREDIT_CARD_COUNT),
];

// Builds the output `data` from the form's field values. Collects warnings for a person to check,
// and missing inputs (paths) that stop net worth from being calculated.
export class ApplicationBuilder {
  private fields: FieldValues;
  private warnings: string[] = [];
  private missingInputs: string[] = [];

  constructor(fields: FieldValues) {
    this.fields = fields;
  }

  build(): BuildResult {
    this.warnings = [];
    this.missingInputs = [];

    const applicants = this.buildApplicants();
    const properties = this.buildProperties();
    const companies = this.buildCompanies();
    const otherAssetsTotal = this.sumItems(OTHER_ASSET_ITEMS);
    const otherLiabilitiesTotal = this.sumItems(OTHER_LIABILITY_ITEMS);
    this.addFormLimitWarnings();

    const redFlags = new RedFlagChecker(this.fields).check();
    this.warnings.push(...redFlags.warnings);

    const data: ApplicationData = {
      applicants,
      companies,
      properties_owned: properties,
      other_assets_total: otherAssetsTotal,
      other_liabilities_total: otherLiabilitiesTotal,
      declarations_red_flags: redFlags.flags,
    };
    return { data, warnings: this.warnings, missingInputs: this.missingInputs };
  }

  private text(key: string): string | null {
    return getText(this.fields, key);
  }

  private buildApplicants(): Applicant[] {
    const applicants: Applicant[] = [];
    for (let n = 1; n <= 2; n++) {
      const name = this.text(`applicant${n}.name`);
      if (!name) continue;
      const label = APPLICANT_LABELS[n - 1];

      const dob = parseDate(this.text(`applicant${n}.dob`));
      if (dob.unreadable) this.warnings.push(`${label}'s date of birth could not be read`);

      const income = parseMoney(this.text(`applicant${n}.income`));
      if (income.unreadable) this.warnings.push(`${label}'s gross income could not be read`);

      applicants.push({
        full_name: name,
        role: n === 1 ? "primary" : "co_applicant",
        date_of_birth: dob.value,
        employer: this.text(`applicant${n}.employer`),
        gross_annual_income: income.value,
      });
    }
    return applicants;
  }

  private buildCompanies(): Company[] {
    const companies: Company[] = [];
    for (let n = 1; n <= COMPANY_COUNT; n++) {
      const name = this.text(`company${n}.name`);
      if (!name) continue;

      const value = parseMoney(this.text(`company${n}.value`));
      if (value.value === null) this.missingInputs.push(`companies[${companies.length}].value`);
      companies.push({ name, value: value.value });
    }
    return companies;
  }

  private buildProperties(): Property[] {
    const properties: Property[] = [];
    for (let n = 1; n <= PROPERTY_COUNT; n++) {
      const address = this.joinAddress(n);
      const valueText = this.text(`property${n}.value`);
      if (!address && !valueText) continue;

      const index = properties.length;
      const value = parseMoney(valueText);
      if (value.value === null) this.missingInputs.push(`properties_owned[${index}].value`);

      properties.push({ address, value: value.value, mortgages: this.buildMortgages(n, index) });
    }
    return properties;
  }

  private buildMortgages(propertyNumber: number, propertyIndex: number): Property["mortgages"] {
    const mortgages: Property["mortgages"] = [];
    for (let k = 1; k <= MORTGAGE_COUNT; k++) {
      const amountText = this.text(`property${propertyNumber}.mortgage${k}`);
      if (!amountText) continue;

      const amount = parseMoney(amountText);
      if (amount.unreadable) {
        this.missingInputs.push(`properties_owned[${propertyIndex}].mortgages[${mortgages.length}].balance`);
      }
      // An unreadable amount counts as 0, so the partial data still has numbers.
      mortgages.push({ balance: amount.value || 0, lender: null });
    }
    return mortgages;
  }

  private joinAddress(propertyNumber: number): string | null {
    const parts: string[] = [];
    for (const part of ["address", "city", "province", "postcode"]) {
      const text = this.text(`property${propertyNumber}.${part}`);
      if (text) parts.push(text);
    }
    if (parts.length === 0) return null;
    return parts.join(", ");
  }

  // Blank counts as 0. Unreadable counts as 0 and is a missing input.
  private sumItems(items: ItemField[]): number {
    let total = 0;
    for (const item of items) {
      const parsed = parseMoney(this.text(item.key));
      if (parsed.unreadable) {
        this.missingInputs.push(item.path);
        continue;
      }
      total += parsed.value || 0;
    }
    return roundCents(total);
  }

  private addFormLimitWarnings(): void {
    for (const key of Object.keys(FREE_TEXT_WARNINGS)) {
      if (this.text(key)) this.warnings.push(FREE_TEXT_WARNINGS[key]);
    }

    for (let n = 1; n <= VEHICLE_COUNT; n++) {
      if (this.text(`vehicle${n}.loan_payment`)) {
        this.warnings.push(`Vehicle ${n} has a loan payment but its balance is not on the form`);
      }
    }

    // The fillable form shares one name across the credit card cells, so one typed value can repeat.
    const cardValues: string[] = [];
    for (let n = 1; n <= CREDIT_CARD_COUNT; n++) {
      const text = this.text(`credit_card${n}`);
      if (text) cardValues.push(text);
    }
    if (cardValues.length > 1 && new Set(cardValues).size === 1) {
      this.warnings.push("Several credit card balances hold the same value; check they were not copied by the form");
    }
  }
}
