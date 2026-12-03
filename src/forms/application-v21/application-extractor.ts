import { ApplicationBuilder } from "../../domain/application-builder";
import type { FieldValues } from "../../domain/fields";
import { NetWorthCalculator } from "../../domain/net-worth-calculator";
import { FieldReader } from "../../pdf/field-reader";
import { PdfLoader } from "../../pdf/pdf-loader";
import type { ApplicationData, NetWorth } from "../../schemas/application";
import { FIELD_MAP, STATIC_LABELS } from "./field-map";
import { LayoutChecker, V21_ANCHORS } from "./layout-checker";

export type ExtractResult =
  | { ok: true; data: ApplicationData; net_worth: NetWorth; warnings: string[] }
  | { ok: false; status: 422; code: "net_worth_incomplete"; missing_inputs: string[]; data: ApplicationData; warnings: string[] }
  | { ok: false; status: 422; code: "no_applicant_found" }
  | { ok: false; status: 422; code: "could_not_parse" };

// Freedom Capital Application Form V2.1: PDF bytes → data, net worth and warnings.
export class ApplicationExtractor {
  private loader = new PdfLoader();
  private layoutChecker = new LayoutChecker(V21_ANCHORS);
  private fieldReader = new FieldReader(FIELD_MAP, STATIC_LABELS);
  private netWorthCalculator = new NetWorthCalculator();

  async extract(bytes: Uint8Array): Promise<ExtractResult> {
    let fields: FieldValues;
    try {
      const pages = await this.loader.load(bytes);
      this.layoutChecker.check(pages);
      fields = this.fieldReader.read(pages);
    } catch (error) {
      // TODO(ai-fallback): when the deterministic parser fails, send the PDF to OpenAI
      // with ApplicationDataSchema (zod) as the structured-output schema, then continue
      // with the same buildApplication → calculateNetWorth steps below.
      // Not built yet: needs client approval of the provider and data residency.
      return { ok: false, status: 422, code: "could_not_parse" };
    }

    return this.resultFromFields(fields);
  }

  resultFromFields(fields: FieldValues): ExtractResult {
    const { data, warnings, missingInputs } = new ApplicationBuilder(fields).build();

    if (data.applicants.length === 0) {
      return { ok: false, status: 422, code: "no_applicant_found" };
    }
    if (missingInputs.length > 0) {
      return { ok: false, status: 422, code: "net_worth_incomplete", missing_inputs: missingInputs, data, warnings };
    }
    return { ok: true, data, net_worth: this.netWorthCalculator.calculate(data), warnings };
  }
}
