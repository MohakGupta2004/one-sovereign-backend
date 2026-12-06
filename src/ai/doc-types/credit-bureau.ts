import { z } from "zod";
import { COMMON_RULES, type DocTypeConfig } from "./types";

export const creditBureauConfig: DocTypeConfig = {
  type: "credit-bureau",
  maxPages: 5,
  systemPrompt:
    "You read a credit bureau report (Equifax or TransUnion) for one applicant. " +
    "Find the applicant's full name, the bureau name, the report date and the credit score. " +
    "The credit score is the single main score number, not a score range limit. " +
    COMMON_RULES,
  schema: z.object({
    applicant_name: z.string().nullable(),
    bureau: z.string().nullable(),
    report_date: z.string().nullable(),
    credit_score: z.number().nullable(),
  }),
};
