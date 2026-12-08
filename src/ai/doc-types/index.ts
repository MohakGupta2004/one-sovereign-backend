import { appraisalConfig } from "./appraisal";
import { bioConfig } from "./bio";
import { creditBureauConfig } from "./credit-bureau";
import { financialStatementsConfig } from "./financial-statements";
import { incorporationConfig } from "./incorporation";
import { personalNetWorthConfig } from "./personal-net-worth";
import { purchaseSaleConfig } from "./purchase-sale";
import type { DocTypeConfig } from "./types";

// Doc types are added here one at a time.
export const DOC_TYPES: Record<string, DocTypeConfig> = {
  appraisal: appraisalConfig,
  bio: bioConfig,
  "credit-bureau": creditBureauConfig,
  "financial-statements": financialStatementsConfig,
  incorporation: incorporationConfig,
  "personal-net-worth": personalNetWorthConfig,
  "purchase-sale": purchaseSaleConfig,
};
