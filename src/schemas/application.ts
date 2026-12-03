import { z } from "zod";

const ApplicantSchema = z.strictObject({
  full_name: z.string(),
  role: z.enum(["primary", "co_applicant"]),
  date_of_birth: z.string().nullable(),
  employer: z.string().nullable(),
  gross_annual_income: z.number().nullable(),
});

const CompanySchema = z.strictObject({
  name: z.string(),
  value: z.number().nullable(),
});

const MortgageSchema = z.strictObject({
  balance: z.number(),
  lender: z.string().nullable(),
});

const PropertySchema = z.strictObject({
  address: z.string().nullable(),
  value: z.number().nullable(),
  mortgages: z.array(MortgageSchema),
});

export const ApplicationDataSchema = z.strictObject({
  applicants: z.array(ApplicantSchema),
  companies: z.array(CompanySchema),
  properties_owned: z.array(PropertySchema),
  other_assets_total: z.number(),
  other_liabilities_total: z.number(),
  declarations_red_flags: z.array(z.string()),
});

export const NetWorthSchema = z.strictObject({
  value: z.number(),
  total_assets: z.number(),
  total_liabilities: z.number(),
});

export const SuccessResponseSchema = z.strictObject({
  document_type: z.literal("application"),
  data: ApplicationDataSchema,
  net_worth: NetWorthSchema,
  warnings: z.array(z.string()),
});

export type Applicant = z.infer<typeof ApplicantSchema>;
export type Company = z.infer<typeof CompanySchema>;
export type Property = z.infer<typeof PropertySchema>;
export type ApplicationData = z.infer<typeof ApplicationDataSchema>;
export type NetWorth = z.infer<typeof NetWorthSchema>;
