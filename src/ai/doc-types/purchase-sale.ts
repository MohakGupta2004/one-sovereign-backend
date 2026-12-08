import { z } from "zod";
import { COMMON_RULES, type DocTypeConfig } from "./types";

const PropertySchema = z.object({
  address: z.string().nullable(),
  unit: z.string().nullable(),
  legal_description: z.string().nullable(),
  pid: z.string().nullable(),
});

const DepositSchema = z.object({
  amount: z.number().nullable(),
  due: z.string().nullable(),
});

const SubjectSchema = z.object({
  description: z.string().nullable(),
  deadline: z.string().nullable(),
  removed_on: z.string().nullable(),
});

const PurchaseSaleSchema = z.object({
  document_kind: z
    .enum(["contract", "offer", "addendum", "subject_removal", "extension", "amendment", "other"])
    .nullable(),
  contract_date: z.string().nullable(),
  acceptance_date: z.string().nullable(),
  buyers: z.array(z.string()),
  sellers: z.array(z.string()),
  properties: z.array(PropertySchema),
  purchase_price: z.number().nullable(),
  deposits: z.array(DepositSchema),
  completion_date: z.string().nullable(),
  completion_terms: z.string().nullable(),
  possession_date: z.string().nullable(),
  adjustment_date: z.string().nullable(),
  subjects: z.array(SubjectSchema),
  is_assignment: z.boolean().nullable(),
  is_presale: z.boolean().nullable(),
});

type PurchaseSale = z.infer<typeof PurchaseSaleSchema>;

function checkPurchaseSale(data: unknown): string[] {
  const document = data as PurchaseSale;
  const warnings: string[] = [];

  const isFullContract = document.document_kind === "contract" || document.document_kind === "offer";
  if (isFullContract) {
    if (document.purchase_price === null) warnings.push("The contract has no purchase price.");

    let hasAddress = false;
    for (const property of document.properties) {
      if (property.address !== null) hasAddress = true;
    }
    if (!hasAddress) warnings.push("The contract has no property address.");

    if (document.completion_date === null && document.completion_terms === null) {
      warnings.push("The contract has no completion date or completion terms.");
    }
  }

  if (document.purchase_price !== null) {
    let depositTotal = 0;
    for (const deposit of document.deposits) {
      depositTotal += deposit.amount || 0;
    }
    if (depositTotal > document.purchase_price) {
      warnings.push(
        `Deposits add up to ${depositTotal}, which is more than the purchase price ${document.purchase_price}.`,
      );
    }
  }

  if (document.completion_date !== null) {
    for (const subject of document.subjects) {
      // YYYY-MM-DD strings sort the same way as dates.
      if (subject.deadline !== null && subject.deadline > document.completion_date) {
        warnings.push(
          `Subject "${subject.description || "unnamed"}" has a deadline ${subject.deadline}, after completion ${document.completion_date}.`,
        );
      }
    }
  }

  return warnings;
}

export const purchaseSaleConfig: DocTypeConfig = {
  type: "purchase-sale",
  maxPages: 16,
  warnWhenCut: true,
  skipVisionRetry: true,
  systemPrompt:
    "You read a British Columbia real estate purchase and sale document: a contract, offer, addendum, " +
    "subject removal or extension. " +
    "The page text of a filled-in form often shows only the blank form. For filled-in values (names, unit, price, " +
    "deposits, dates, checkboxes), trust the Image findings over the page text. Handwritten or typed-in values on " +
    "the image count. " +
    "Boilerplate pages (the \"Information about the Contract\" guide, disclosure statements, disclosure amendments, " +
    "consent and privacy forms) are not contract terms: take nothing from them. " +
    "document_kind says what kind of document this is. " +
    "A subject removal, extension or addendum only changes some fields: return only what this document itself sets; " +
    "leave the rest null or []. " +
    "deposits: one entry per deposit, in order, with its condition in `due` (for example \"180 days after acceptance\"). " +
    "Never add them up. Do not repeat the same deposit. " +
    "completion_date only when an actual date is printed. If completion is only a rule (for example \"See Schedule A\" " +
    "or \"within 10 days after notice\"), put the rule text in completion_terms. " +
    "Buyers can be a person or a company (for example \"1234567 BC Ltd\"). Do not list agents, brokerages, lawyers or " +
    "witnesses as buyers or sellers. " +
    "acceptance_date is the day the seller accepted, written near the signatures (for example 'Seller's acceptance is dated' " +
    "or 'accepted by the Vendor ... this _ day of'); it can differ from contract_date. " +
    "is_assignment and is_presale come from checkboxes or text; null if the document does not say. " +
    "Dates may be written in words or split on blanks, for example \"this 17 day of October 202_0\" is 2020-10-17. " +
    "subjects: the conditions (\"subject to ...\") with their removal deadline; in a subject removal, removed_on is " +
    "the date the subject was removed or waived. " +
    "Return every subject, including extra ones typed in a free box below the numbered ones. " +
    "A printed condition marked 'waived' or left blank instead of a date is not a subject: leave it out. " +
    COMMON_RULES,
  schema: PurchaseSaleSchema,
  check: checkPurchaseSale,
};
