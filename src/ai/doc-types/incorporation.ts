import { z } from "zod";
import { COMMON_RULES, type DocTypeConfig } from "./types";

const DirectorSchema = z.object({
  name: z.string().nullable(),
  address: z.string().nullable(),
});

const ShareClassSchema = z.object({
  class_name: z.string().nullable(),
  max_shares: z.string().nullable(),
  par_value: z.string().nullable(),
  // "Total issued" printed under this class in the CSR.
  total_issued: z.number().nullable(),
});

const ShareholderSchema = z.object({
  name: z.string().nullable(),
  holder_type: z.enum(["person", "company", "trust"]).nullable(),
  share_class: z.string().nullable(),
  shares: z.number().nullable(),
  certificate_number: z.string().nullable(),
  date_issued: z.string().nullable(),
  date_cancelled: z.string().nullable(),
  transferred_to: z.string().nullable(),
  // false when the certificate is cancelled
  is_current: z.boolean().nullable(),
});

const CompanySchema = z.object({
  name: z.string().nullable(),
  incorporation_number: z.string().nullable(),
  incorporation_date: z.string().nullable(),
  registered_office_address: z.string().nullable(),
  records_office_address: z.string().nullable(),
  directors: z.array(DirectorSchema),
  share_classes: z.array(ShareClassSchema),
  shareholders: z.array(ShareholderSchema),
});

// No percent field on purpose: ownership percent is worked out later from shares / total.
const IncorporationSchema = z.object({
  companies: z.array(CompanySchema),
  document_kinds: z.array(z.string()),
});

type Incorporation = z.infer<typeof IncorporationSchema>;
type Company = z.infer<typeof CompanySchema>;
type ShareClass = z.infer<typeof ShareClassSchema>;
type Shareholder = z.infer<typeof ShareholderSchema>;

function checkCompany(company: Company): string[] {
  const label = company.name || "Unnamed company";
  const warnings: string[] = [];

  if (!company.name) warnings.push("A company has no name.");
  if (!company.incorporation_number) warnings.push(`${label}: no incorporation number.`);
  if (company.directors.length === 0) warnings.push(`${label}: no directors found.`);
  if (company.shareholders.length === 0) warnings.push(`${label}: no Central Securities Register rows found.`);

  const classNames: string[] = [];
  for (const shareClass of company.share_classes) {
    if (shareClass.class_name) classNames.push(shareClass.class_name);
  }

  for (const holder of company.shareholders) {
    const holderLabel = holder.name || "A shareholder";
    if (!holder.name) warnings.push(`${label}: a shareholder has no name.`);
    if (holder.shares === null) warnings.push(`${label}: ${holderLabel} has no share count.`);
    if (holder.share_class !== null && classNames.length > 0 && !classNames.includes(holder.share_class)) {
      warnings.push(`${label}: ${holderLabel} share class "${holder.share_class}" is not in the authorized classes.`);
    }
  }

  const hasRegisterRows = company.shareholders.length > 0;
  for (const shareClass of company.share_classes) {
    if (!hasRegisterRows) break;
    warnings.push(...checkClassTotal(label, shareClass, company.shareholders));
  }

  return warnings;
}

// The CSR prints "Total issued" per class, so each class is compared with its own current holders.
function checkClassTotal(label: string, shareClass: ShareClass, holders: Shareholder[]): string[] {
  if (shareClass.total_issued === null) return [];

  let currentShares = 0;
  for (const holder of holders) {
    if (holder.share_class === shareClass.class_name && holder.is_current) {
      currentShares += holder.shares || 0;
    }
  }
  if (currentShares === shareClass.total_issued) return [];
  return [`${label}: ${shareClass.class_name} current holders add up to ${currentShares} shares, but total issued is ${shareClass.total_issued}.`];
}

function checkIncorporation(data: unknown): string[] {
  const packet = data as Incorporation;
  if (packet.companies.length === 0) return ["No company was found in the documents."];

  const warnings: string[] = [];
  const seenNumbers: string[] = [];
  for (const company of packet.companies) {
    warnings.push(...checkCompany(company));
    const number = company.incorporation_number;
    if (number === null) continue;
    // The same company can come back twice with slightly different names.
    if (seenNumbers.includes(number)) warnings.push(`Incorporation number ${number} appears on more than one company.`);
    seenNumbers.push(number);
  }
  return warnings;
}

export const incorporationConfig: DocTypeConfig = {
  type: "incorporation",
  maxPages: 20,
  allPages: true,
  skipDuplicatePages: true,
  skipVisionRetry: true,
  systemPrompt:
    "You read a British Columbia company incorporation packet. It can hold a Notice of Articles, " +
    "a Certificate of Incorporation, Articles, a Certificate of Good Standing and a Central Securities Register (CSR). " +
    "List each distinct company once and merge repeated pages. " +
    "Return every director and every authorized share class listed on any page, numbered 1, 2, 3 and so on, with none left out. Copy each class name exactly as printed next to its own number; never make up or shift a name from another class. " +
    "The page text and any image findings are different pages of the same packet: combine them, and never drop an item that either one has. " +
    "Company names come from the documents, never from file names. " +
    "From the CSR, return every row as a shareholder. " +
    "If 'Date Cancelled' is filled, set is_current to false and put the new holder in transferred_to; otherwise is_current is true. " +
    "holder_type is 'trust' when the holder is a trust (for example 'Smith Family Trust'), 'company' when it is a company or other legal entity " +
    "(Ltd, Inc, Corp, LP, Holdings or similar), otherwise 'person'. " +
    "For each share class, total_issued is the 'Total issued' number the CSR prints for that class; use null if none is printed. " +
    "document_kinds lists the kinds of documents you saw, for example 'Notice of Articles' or 'Central Securities Register'. " +
    "A shareholder's share_class must be the full class_name copied from that company's share_classes list (for example 'Class \"A\" Voting Common Shares', not just 'A'). " +
    "Copy numbers as printed. " +
    COMMON_RULES,
  schema: IncorporationSchema,
  check: checkIncorporation,
};
