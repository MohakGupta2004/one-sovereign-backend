import type { FieldValues } from "../../src/domain/fields";
import type { ApplicationData } from "../../src/schemas/application";
import { JOHN_DOE, type SyntheticApplication } from "./make-pdf";

// FieldValues as the readers would return them for a synthetic application.
export function toFields(application: SyntheticApplication = JOHN_DOE): FieldValues {
  const fields: FieldValues = { ...application.values };
  for (let n = 1; n <= 8; n++) {
    fields[`declaration${n}`] = application.declarations[n] || null;
  }
  return fields;
}

export const JOHN_DOE_DATA: ApplicationData = {
  applicants: [
    { full_name: "John Doe", role: "primary", date_of_birth: "1980-05-14", employer: "ABC Ltd", gross_annual_income: 95000 },
  ],
  companies: [{ name: "1234567 BC Ltd", value: 250000 }],
  properties_owned: [{ address: "456 Oak Ave, Surrey, BC", value: 1200000, mortgages: [{ balance: 600000, lender: null }] }],
  other_assets_total: 128000,
  other_liabilities_total: 18000,
  declarations_red_flags: ["Has gone through bankruptcy"],
};
