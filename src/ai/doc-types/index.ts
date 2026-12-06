import { creditBureauConfig } from "./credit-bureau";
import { personalNetWorthConfig } from "./personal-net-worth";
import type { DocTypeConfig } from "./types";

// Doc types are added here one at a time.
export const DOC_TYPES: Record<string, DocTypeConfig> = {
  "credit-bureau": creditBureauConfig,
  "personal-net-worth": personalNetWorthConfig,
};
